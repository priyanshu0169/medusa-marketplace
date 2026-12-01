import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { resolveEngagement, wishlistCards } from "../../../../modules/engagement/helpers"
import { requestChannelIds } from "../catalog-helpers"
import { WishlistBody } from "../validators"

/** The signed-in customer's saved products, newest first; products no longer visible are marked unavailable. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  res.json({ items: await wishlistCards(req.scope, req.auth_context.actor_id, requestChannelIds(req)[0]) })
}

/** Save a product. Saving it again keeps one entry. */
export async function POST(req: AuthenticatedMedusaRequest<WishlistBody>, res: MedusaResponse) {
  const customerId = req.auth_context.actor_id
  const { product_id } = req.validatedBody
  const { data } = await req.scope.resolve(ContainerRegistrationKeys.QUERY).graph({ entity: "product", fields: ["id"], filters: { id: product_id } })
  if (!data.length) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Product ${product_id} not found`)
  const engagement = resolveEngagement(req.scope)
  if (!(await engagement.listWishlistItems({ customer_id: customerId, product_id })).length) {
    try {
      await engagement.createWishlistItems({ customer_id: customerId, product_id })
    } catch (e) {
      if (!/unique|duplicate/i.test((e as Error).message)) throw e
    }
  }
  res.status(201).json({ items: await wishlistCards(req.scope, customerId, requestChannelIds(req)[0]) })
}

/** Remove a saved product (`?product_id=`). Removing one that isn't saved is not an error. */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const customerId = req.auth_context.actor_id
  const productId = String(req.query.product_id ?? "")
  if (!productId) throw new MedusaError(MedusaError.Types.INVALID_DATA, "product_id is required")
  const engagement = resolveEngagement(req.scope)
  const items = await engagement.listWishlistItems({ customer_id: customerId, product_id: productId })
  if (items.length) await engagement.deleteWishlistItems(items.map((i) => i.id))
  res.json({ items: await wishlistCards(req.scope, customerId, requestChannelIds(req)[0]) })
}
