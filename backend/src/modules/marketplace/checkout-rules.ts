/**
 * Which payment methods a cart may use, decided on the server (never only in the storefront):
 * - invoice: only in the Business channel, for a verified business customer (Medusa's system provider, nothing is
 *   charged at checkout);
 * - cod: cash on delivery, in either channel, when the cart's region offers it (nothing is charged at checkout);
 * - paypal: only when the backend can verify the payment with PayPal's API and the region offers it.
 * A cart in a channel without a marketplace code gets no method at all.
 */
export type PaymentMethod = "invoice" | "paypal" | "cod"

export function allowedPaymentMethods({
  channel,
  paypalAvailable,
  codAvailable,
  verifiedBusiness,
}: {
  channel: string | null | undefined
  paypalAvailable: boolean
  codAvailable: boolean
  verifiedBusiness: boolean
}): PaymentMethod[] {
  if (!channel) return []
  const methods: PaymentMethod[] = []
  if (paypalAvailable) methods.push("paypal")
  if (codAvailable) methods.push("cod")
  if (channel === "business" && verifiedBusiness) methods.push("invoice")
  return methods
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  invoice: "Pay by invoice",
  paypal: "PayPal",
  cod: "Cash on delivery",
}
