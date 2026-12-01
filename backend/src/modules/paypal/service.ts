import crypto from "crypto"
import {
  AbstractPaymentProvider,
  BigNumber,
  MedusaError,
  PaymentActions,
  PaymentSessionStatus,
} from "@medusajs/framework/utils"
import type {
  AuthorizePaymentInput,
  AuthorizePaymentOutput,
  CancelPaymentInput,
  CancelPaymentOutput,
  CapturePaymentInput,
  CapturePaymentOutput,
  DeletePaymentInput,
  DeletePaymentOutput,
  GetPaymentStatusInput,
  GetPaymentStatusOutput,
  InitiatePaymentInput,
  InitiatePaymentOutput,
  ProviderWebhookPayload,
  RefundPaymentInput,
  RefundPaymentOutput,
  RetrievePaymentInput,
  RetrievePaymentOutput,
  UpdatePaymentInput,
  UpdatePaymentOutput,
  WebhookActionResult,
} from "@medusajs/framework/types"

export type PayPalOptions = {
  clientId?: string
  /** Required to accept payments: every capture is verified against PayPal's API, and refunds are sent to PayPal. */
  clientSecret?: string
  apiBase?: string
}

export const PAYPAL_SANDBOX_API = "https://api-m.sandbox.paypal.com"

/**
 * Session data: the PayPal order id the storefront reports, plus the cart id the checkout route adds on the
 * server. Nothing else from the browser is used; status, amount and payer come from PayPal's API.
 */
type SessionData = {
  paypal_order_id?: string
  expected_cart_id?: string
  expected_amount?: string
  expected_currency?: string
}

const toMoney = (v: unknown) => new BigNumber(v as any).numeric.toFixed(2)

/**
 * PayPal checkout (sandbox only) as a Medusa payment provider: provider id `pp_paypal_paypal`.
 *
 * Same flow as PayPal's client-side "capture" integration: the storefront renders PayPal's buttons,
 * the buyer approves in PayPal's popup and the storefront captures. At cart completion Medusa calls
 * authorizePayment, which reads the order from PayPal's API and accepts it only when the order and its
 * capture are COMPLETED for exactly the session amount and currency, and the order's custom_id is this
 * cart. Without a client secret nothing can be verified, so no PayPal payment is accepted.
 */
export default class PayPalSandboxProvider extends AbstractPaymentProvider<PayPalOptions> {
  static identifier = "paypal"

  static validateOptions(options: Record<string, unknown>) {
    const apiBase = String(options.apiBase ?? PAYPAL_SANDBOX_API)
    // A PoC must never be able to move real money.
    if (!apiBase.includes("sandbox")) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, `PayPal provider is sandbox-only; refusing apiBase ${apiBase}`)
    }
  }

  constructor(cradle: Record<string, unknown>, options: PayPalOptions) {
    super(cradle, options)
  }

  private get apiBase() {
    return this.config.apiBase ?? PAYPAL_SANDBOX_API
  }

  private async paypalFetch<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    const { clientId, clientSecret } = this.config
    const auth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64")
    const tokenRes = await fetch(`${this.apiBase}/v1/oauth2/token`, {
      method: "POST",
      headers: { authorization: `Basic ${auth}`, "content-type": "application/x-www-form-urlencoded" },
      body: "grant_type=client_credentials",
    })
    if (!tokenRes.ok) throw new Error(`PayPal auth failed (${tokenRes.status})`)
    const { access_token } = (await tokenRes.json()) as { access_token: string }
    const res = await fetch(`${this.apiBase}${path}`, {
      method: init.method ?? "GET",
      headers: { authorization: `Bearer ${access_token}`, "content-type": "application/json" },
      body: init.body ? JSON.stringify(init.body) : undefined,
    })
    if (!res.ok) throw new Error(`PayPal ${path} failed (${res.status})`)
    return (await res.json()) as T
  }

  /** Reads the PayPal order from PayPal's API: the only source for status, amount, currency and cart binding. */
  private async loadCapture(paypalOrderId: string) {
    const order = await this.paypalFetch<any>(`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`)
    const unit = order.purchase_units?.[0]
    const capture = unit?.payments?.captures?.[0]
    return {
      status: order.status as string | undefined,
      captureStatus: capture?.status as string | undefined,
      amount: capture?.amount?.value as string | undefined,
      currency: capture?.amount?.currency_code as string | undefined,
      customId: (unit?.custom_id ?? capture?.custom_id) as string | undefined,
      captureId: capture?.id as string | undefined,
      payerEmail: order.payer?.email_address as string | undefined,
    }
  }

  async initiatePayment({ amount, currency_code, data }: InitiatePaymentInput): Promise<InitiatePaymentOutput> {
    // Remember what the buyer must pay; authorizePayment compares the PayPal capture against it.
    return {
      id: String(data?.paypal_order_id ?? crypto.randomUUID()),
      data: { ...(data ?? {}), expected_amount: toMoney(amount), expected_currency: currency_code.toUpperCase() },
    }
  }

  async authorizePayment({ data = {} }: AuthorizePaymentInput): Promise<AuthorizePaymentOutput> {
    const d = data as SessionData & Record<string, unknown>
    if (!this.config.clientSecret) {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "PayPal payments can't be verified on this server, so PayPal is not available")
    }
    if (!d.paypal_order_id) {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "No PayPal payment was made for this cart")
    }
    if (!d.expected_cart_id) {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "This PayPal payment isn't linked to a cart")
    }
    const capture = await this.loadCapture(d.paypal_order_id)
    if (capture.status !== "COMPLETED" || capture.captureStatus !== "COMPLETED") {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, `PayPal payment is not completed (status: ${capture.status ?? "unknown"})`)
    }
    if (toMoney(capture.amount ?? 0) !== d.expected_amount || String(capture.currency).toUpperCase() !== d.expected_currency) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        `PayPal paid ${capture.amount} ${capture.currency} but the order total is ${d.expected_amount} ${d.expected_currency}`
      )
    }
    if (capture.customId !== d.expected_cart_id) {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "This PayPal payment was made for a different cart")
    }
    return {
      // Captured in PayPal already, so Medusa records the payment as captured straight away.
      status: PaymentSessionStatus.CAPTURED,
      data: {
        ...d,
        paypal_capture_id: capture.captureId,
        payer_email: capture.payerEmail,
        verified_with_paypal: true,
        environment: "sandbox",
      },
    }
  }

  async capturePayment({ data = {} }: CapturePaymentInput): Promise<CapturePaymentOutput> {
    return { data }
  }

  async refundPayment({ amount, data = {} }: RefundPaymentInput): Promise<RefundPaymentOutput> {
    const captureId = data.paypal_capture_id as string | undefined
    if (!this.config.clientSecret || !captureId) {
      // Only payments recorded before verification was required can lack API access: record the refund in Medusa only.
      return { data: { ...data, last_refund: { amount: toMoney(amount), sent_to_paypal: false } } }
    }
    const refund = await this.paypalFetch<{ id: string; status: string }>(`/v2/payments/captures/${captureId}/refund`, {
      method: "POST",
      body: { amount: { value: toMoney(amount), currency_code: String(data.expected_currency ?? "USD") } },
    })
    return { data: { ...data, last_refund: { id: refund.id, status: refund.status, amount: toMoney(amount), sent_to_paypal: true } } }
  }

  /**
   * Medusa cancels the payment when the order can't be created after the buyer already paid
   * (e.g. an item went out of stock). The PayPal capture is then refunded in full.
   */
  async cancelPayment({ data = {} }: CancelPaymentInput): Promise<CancelPaymentOutput> {
    if (!data.paypal_capture_id || data.last_refund) return { data }
    const { data: refunded } = await this.refundPayment({ amount: String(data.expected_amount ?? "0"), data })
    return { data: { ...refunded, cancelled: true } }
  }

  async deletePayment({ data = {} }: DeletePaymentInput): Promise<DeletePaymentOutput> {
    return { data }
  }

  async getPaymentStatus({ data = {} }: GetPaymentStatusInput): Promise<GetPaymentStatusOutput> {
    return { status: data.verified_with_paypal === true ? PaymentSessionStatus.CAPTURED : PaymentSessionStatus.PENDING, data }
  }

  async retrievePayment({ data = {} }: RetrievePaymentInput): Promise<RetrievePaymentOutput> {
    return data
  }

  async updatePayment({ data = {}, amount, currency_code }: UpdatePaymentInput): Promise<UpdatePaymentOutput> {
    return { data: { ...data, expected_amount: toMoney(amount), expected_currency: currency_code.toUpperCase() } }
  }

  async getWebhookActionAndData(_: ProviderWebhookPayload["payload"]): Promise<WebhookActionResult> {
    return { action: PaymentActions.NOT_SUPPORTED }
  }
}
