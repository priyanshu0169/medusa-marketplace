import { z } from "zod"

export const UpdateVendorBody = z.object({
  status: z.enum(["active", "onboarding", "suspended"]).optional(),
  simulation_mode: z.enum(["accept", "reject", "timeout", "unavailable"]).optional(),
})
export type UpdateVendorBody = z.infer<typeof UpdateVendorBody>

export const ReviewVendorBody = z
  .object({
    decision: z.enum(["approve", "reject"]),
    note: z.string().trim().max(500).optional(),
  })
  .refine((b) => b.decision === "approve" || (b.note?.length ?? 0) >= 3, {
    message: "Give a reason (at least 3 characters) when rejecting",
    path: ["note"],
  })
export type ReviewVendorBody = z.infer<typeof ReviewVendorBody>

export const ReviewBusinessVerificationBody = z
  .object({
    decision: z.enum(["approve", "reject"]),
    note: z.string().trim().max(500).optional(),
  })
  .refine((b) => b.decision === "approve" || (b.note?.length ?? 0) >= 3, {
    message: "Give a reason (at least 3 characters) when rejecting",
    path: ["note"],
  })
export type ReviewBusinessVerificationBody = z.infer<typeof ReviewBusinessVerificationBody>

export const ReviewStatusBody = z.object({ status: z.enum(["published", "hidden"]) })
export type ReviewStatusBody = z.infer<typeof ReviewStatusBody>
