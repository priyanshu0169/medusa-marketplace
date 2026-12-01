import { z } from "zod"

// After the buyer approved and captured the order in PayPal's popup, only its id is taken from the browser.
// Status, amount, currency and payer are read from PayPal's API by the provider; any other field the
// storefront still sends is stripped here.
const PayPalPayment = z.object({
  method: z.literal("paypal"),
  paypal_order_id: z.string().min(3).max(64),
})
const InvoicePayment = z.object({ method: z.literal("invoice") })
// Cash on delivery: nothing but the choice comes from the browser.
const CodPayment = z.object({ method: z.literal("cod") })

export const CheckoutBody = z.object({
  cart_id: z.string().min(1),
  // Omitted = invoice (Medusa's system provider), which the API tests use.
  payment: z.discriminatedUnion("method", [PayPalPayment, InvoicePayment, CodPayment]).optional(),
})
export type CheckoutBody = z.infer<typeof CheckoutBody>

export const BusinessVerificationBody = z.object({
  legal_name: z.string().trim().min(2).max(200),
  gstin: z.string().trim().min(1).max(20),
  // ISO 3166-2:IN subdivision code without "IN-", e.g. "MH"
  state: z.string().trim().min(2).max(3),
})
export type BusinessVerificationBody = z.infer<typeof BusinessVerificationBody>

const ReviewText = {
  title: z.string().trim().max(120).optional().nullable(),
  body: z.string().trim().max(2000).optional().nullable(),
}
export const CreateReviewBody = z.object({ rating: z.number().int().min(1).max(5), ...ReviewText })
export type CreateReviewBody = z.infer<typeof CreateReviewBody>
export const UpdateReviewBody = z.object({ rating: z.number().int().min(1).max(5).optional(), ...ReviewText })
export type UpdateReviewBody = z.infer<typeof UpdateReviewBody>

export const WishlistBody = z.object({ product_id: z.string().trim().min(1).max(64) })
export type WishlistBody = z.infer<typeof WishlistBody>
