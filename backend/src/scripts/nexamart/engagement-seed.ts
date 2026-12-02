import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { updateProductsWorkflow } from "@medusajs/medusa/core-flows"
import { GALLERY_VIEWS } from "../../modules/catalog-ext/images/generate"
import { authorName, resolveEngagement } from "../../modules/engagement/helpers"
import { ensureGeneratedImage } from "../../workflows/marketplace/product-images"
import { generateCustomers, generateProducts, SeedSize } from "./generate"
import { isCatalogPhoto } from "./photos"
import { createRng, DEFAULT_SEED } from "./rng"

/**
 * Phase 2 additions to the NexaMart seed, deterministic and idempotent like the rest of it:
 * - gallery: each seeded product gets its detail and lifestyle views after the main image (repairs older seeds);
 * - reviews: demo reviews from seeded customers on approved products, keyed by `metadata.seed_key`.
 */

type Counter = (kind: string, what: "created" | "existing" | "repaired", n?: number) => void

export async function seedGallery(container: MedusaContainer, size: SeedSize, count: Counter) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const products = generateProducts(size)
  const { data } = await query.graph({
    entity: "product",
    fields: ["id", "handle", "title", "thumbnail", "images.url", "categories.name"],
    filters: { handle: products.map((p) => p.handle) },
  })
  const byHandle = new Map((data as any[]).map((p) => [p.handle, p]))
  const updates: Array<{ id: string; images: Array<{ url: string }> }> = []
  for (const gp of products) {
    const p = byHandle.get(gp.handle)
    if (!p?.thumbnail) continue
    // Products with catalog photography keep it; generated views are only for products without photos.
    if (isCatalogPhoto(p.thumbnail)) continue
    if ((p.images ?? []).length >= 1 + GALLERY_VIEWS.length) {
      count("gallery_images", "existing", GALLERY_VIEWS.length)
      continue
    }
    const urls: string[] = [p.thumbnail]
    for (const view of GALLERY_VIEWS) {
      const { url, created } = await ensureGeneratedImage(container, {
        key: `${gp.seed_key}:${view}`,
        colourKey: gp.seed_key,
        view,
        title: p.title,
        category: p.categories?.[0]?.name ?? "NexaMart",
      })
      urls.push(url)
      count("gallery_images", created ? "created" : "repaired")
    }
    updates.push({ id: p.id, images: urls.map((url) => ({ url })) })
  }
  for (let i = 0; i < updates.length; i += 25) {
    await updateProductsWorkflow(container).run({ input: { products: updates.slice(i, i + 25) } as any })
  }
}

const TITLES: Record<number, string[]> = {
  5: ["Excellent product", "Worth every rupee", "Highly recommended", "Superb quality", "Exactly as described"],
  4: ["Good value for money", "Very good", "Nice product, small issues", "Happy with the purchase"],
  3: ["Decent", "Average, does the job", "Okay for the price"],
  2: ["Not as expected", "Below average"],
  1: ["Disappointed", "Poor quality"],
}
const BODIES: Record<number, string[]> = {
  5: ["Quality is much better than I expected.", "Using it daily for a few weeks now, no complaints.", "Packaging was neat and the product matches the photos.", "Bought one for my parents as well."],
  4: ["Good quality overall, delivery took a day longer.", "Does what it says. Would buy again at this price.", "Nice finish; instructions could be clearer."],
  3: ["It is fine, nothing special.", "Average build quality but works.", "Okay for occasional use."],
  2: ["Size or finish was not what the listing suggested.", "Works, but quality feels cheap."],
  1: ["Stopped working properly within a week.", "Not as shown in the pictures."],
}
const RATINGS = [5, 5, 5, 5, 5, 5, 5, 5, 5, 4, 4, 4, 4, 4, 4, 3, 3, 3, 2, 1]

export async function seedReviews(container: MedusaContainer, size: SeedSize, count: Counter) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const knex = container.resolve(ContainerRegistrationKeys.PG_CONNECTION) as any
  const engagement = resolveEngagement(container)
  const rng = createRng(DEFAULT_SEED).fork("reviews")
  const products = generateProducts(size).filter((p) => p.moderation === "approved" && p.vendor_code)
  const customers = generateCustomers(size)
  const { data: productRows } = await query.graph({
    entity: "product",
    fields: ["id", "handle", "vendor.id"],
    filters: { handle: products.map((p) => p.handle) },
  })
  const productByHandle = new Map((productRows as any[]).map((p) => [p.handle, p]))
  const found = await container.resolve(Modules.CUSTOMER).listCustomers({ email: customers.map((c) => c.email) }, { take: 10000 })
  const customerByEmail = new Map(found.map((c) => [c.email, c]))
  const existing = new Set<string>(
    (await knex.raw(`select metadata->>'seed_key' as k from review where metadata->>'seed_key' is not null`)).rows.map((r: any) => r.k)
  )

  const toCreate: any[] = []
  for (const gp of products) {
    const product = productByHandle.get(gp.handle)
    if (!product) continue
    // About one product in five has no reviews; the rest have 1 to 8, from distinct customers.
    const n = rng.chance(0.2) ? 0 : rng.int(1, 8)
    const reviewers = rng.shuffle(customers).slice(0, n)
    reviewers.forEach((c, i) => {
      const seed_key = `nx:review:${gp.seed_key}:${i + 1}`
      const rating = rng.pick(RATINGS)
      const title = rng.pick(TITLES[rating])
      const body = `${rng.pick(BODIES[rating])} Delivered to ${c.address.city}.`
      const customer = customerByEmail.get(c.email)
      if (existing.has(seed_key)) return count("reviews", "existing")
      if (!customer) return
      toCreate.push({
        product_id: product.id,
        customer_id: customer.id,
        vendor_id: product.vendor?.id ?? null,
        rating,
        title,
        body,
        status: "published",
        verified_purchase: false,
        author_name: authorName(c.first_name, c.last_name),
        metadata: { demo: true, seed_key },
      })
    })
  }
  for (let i = 0; i < toCreate.length; i += 200) {
    await engagement.createReviews(toCreate.slice(i, i + 200))
  }
  count("reviews", "created", toCreate.length)
}
