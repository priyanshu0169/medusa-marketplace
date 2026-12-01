import { z } from "zod"

export const RegisterVendorBody = z.object({
  name: z.string().trim().min(2).max(120),
  contact_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().max(40).optional().nullable(),
  description: z.string().trim().max(1000).optional().nullable(),
})
export type RegisterVendorBody = z.infer<typeof RegisterVendorBody>

// Attribute values by key; the category's definitions decide the types (number fields accept numeric text from CSV).
const AttributeValues = z.record(z.string().max(40), z.union([z.string().max(200), z.number(), z.boolean(), z.null()]))
const Handle = z.string().trim().max(120).regex(/^[a-z0-9-]*$/, "Use the category handle, e.g. laptops")
const Slug = z.string().trim().max(120).regex(/^[a-z0-9-]*$/, "Use the brand slug, e.g. asus")
// Selling price in rupees, tax-inclusive (D2: the vendor sets the price; no markup).
const Price = z.coerce.number().positive().max(10000000)

export const VendorProductBody = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional().nullable(),
  vendor_sku: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[A-Za-z0-9._-]+$/, "SKU may only contain letters, digits, dot, dash and underscore"),
  price: Price,
  stock: z.coerce.number().int().min(0).max(1000000),
  consumer: z.coerce.boolean().optional().default(false),
  category_handle: Handle.optional().nullable(),
  brand_slug: Slug.optional().nullable(),
  attributes: AttributeValues.optional().nullable(),
})
export type VendorProductBody = z.infer<typeof VendorProductBody>

export const CreateVendorProductsBody = z.object({
  products: z.array(VendorProductBody).min(1).max(200),
})
export type CreateVendorProductsBody = z.infer<typeof CreateVendorProductsBody>

export const UpdateVendorProductBody = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
  price: Price.optional(),
  stock: z.coerce.number().int().min(0).max(1000000).optional(),
  category_handle: Handle.optional().nullable(),
  brand_slug: Slug.optional().nullable(),
  attributes: AttributeValues.optional().nullable(),
})
export type UpdateVendorProductBody = z.infer<typeof UpdateVendorProductBody>

export const VendorDecisionBody = z
  .object({
    decision: z.enum(["accept", "reject"]),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((b) => b.decision === "accept" || (b.reason?.length ?? 0) >= 3, {
    message: "Give a reason (at least 3 characters) when rejecting",
    path: ["reason"],
  })
export type VendorDecisionBody = z.infer<typeof VendorDecisionBody>
