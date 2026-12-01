import { z } from "zod"
import { ATTRIBUTE_TYPES } from "../../../modules/catalog-ext/rules/attributes"
import { ADMIN_DECISIONS } from "../../../modules/catalog-ext/rules/moderation"

const Slug = z.string().trim().min(1).max(120).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lower-case letters, digits and single dashes")

export const CreateBrandBody = z.object({
  name: z.string().trim().min(1).max(120),
  slug: Slug,
  description: z.string().trim().max(1000).optional().nullable(),
  is_active: z.boolean().optional().default(true),
})
export type CreateBrandBody = z.infer<typeof CreateBrandBody>

export const UpdateBrandBody = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  slug: Slug.optional(),
  description: z.string().trim().max(1000).optional().nullable(),
  is_active: z.boolean().optional(),
})
export type UpdateBrandBody = z.infer<typeof UpdateBrandBody>

export const CreateAttributeDefinitionBody = z.object({
  category_id: z.string().min(1),
  key: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1).max(80),
  type: z.enum(ATTRIBUTE_TYPES),
  unit: z.string().trim().max(20).optional().nullable(),
  options: z.array(z.string().trim().min(1).max(80)).max(100).optional().nullable(),
  is_required: z.boolean().optional().default(false),
  is_filterable: z.boolean().optional().default(false),
  sort: z.number().int().min(0).max(1000).optional().default(0),
})
export type CreateAttributeDefinitionBody = z.infer<typeof CreateAttributeDefinitionBody>

/** The key, type and category of a definition can't change once products may carry values for it. */
export const UpdateAttributeDefinitionBody = z.object({
  label: z.string().trim().min(1).max(80).optional(),
  unit: z.string().trim().max(20).optional().nullable(),
  options: z.array(z.string().trim().min(1).max(80)).max(100).optional().nullable(),
  is_required: z.boolean().optional(),
  is_filterable: z.boolean().optional(),
  sort: z.number().int().min(0).max(1000).optional(),
})
export type UpdateAttributeDefinitionBody = z.infer<typeof UpdateAttributeDefinitionBody>

export const CategoryMetaBody = z.object({
  hsn_code: z.string().trim().regex(/^\d{4,8}$/, "HSN codes have 4 to 8 digits").optional().nullable(),
  gst_rate_bps: z.union([z.literal(0), z.literal(500), z.literal(1200), z.literal(1800), z.literal(2800)]).optional(),
  is_featured: z.boolean().optional(),
})
export type CategoryMetaBody = z.infer<typeof CategoryMetaBody>

export const ModerationDecisionBody = z.object({
  decision: z.enum(ADMIN_DECISIONS),
  reason: z.string().trim().max(500).optional(),
})
export type ModerationDecisionBody = z.infer<typeof ModerationDecisionBody>
