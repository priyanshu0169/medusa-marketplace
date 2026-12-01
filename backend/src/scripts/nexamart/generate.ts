/**
 * Deterministic NexaMart dataset, framework-free: the same seed and size always produce the same records, so the
 * seed can upsert by `seed_key` and a rerun creates nothing new. Unit-tested in __tests__/nexamart-generate.
 */
import { gstinCheckChar, GST_STATE_CODES } from "../../modules/marketplace/gstin"
import { ModerationStatus } from "../../modules/catalog-ext/rules/moderation"
import { CATEGORY_TREE, CategoryNode, leafCategories, rootOf, SEED_BRANDS } from "./data/catalog"
import { BUSINESS_SUFFIXES, FIRST_NAMES, LAST_NAMES, STATES, STREETS } from "./data/geo"
import { SEED_VENDORS, SeedVendor } from "./data/vendors"
import { createRng, DEFAULT_SEED, Rng } from "./rng"

export type SeedSize = "small" | "full"

export const SIZES: Record<SeedSize, { products: number; customers: number; applicants: number }> = {
  small: { products: 60, customers: 40, applicants: 6 },
  full: { products: 264, customers: 500, applicants: 30 },
}

export type GeneratedVariant = { title: string; vendor_sku: string; price: number; stock: number; options: Record<string, string> }

export type GeneratedProduct = {
  seed_key: string
  handle: string
  vendor_code: string
  category_handle: string
  brand_slug: string
  title: string
  description: string
  consumer: boolean
  moderation: ModerationStatus
  option: { title: string; values: string[] }
  variants: GeneratedVariant[]
  attributes: Record<string, string | number | boolean>
}

export type GeneratedCustomer = {
  seed_key: string
  email: string
  first_name: string
  last_name: string
  phone: string
  company_name: string | null
  address: { address_1: string; city: string; province: string; postal_code: string; country_code: "in"; phone: string }
  application: null | { legal_name: string; gstin: string; state: string; status: "pending" | "approved" | "rejected"; note: string | null }
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")

/** Rounds to a typical Indian retail price ending in 9 (₹1,299, ₹649, ₹99). */
export function retailPrice(raw: number): number {
  if (raw < 100) return Math.max(9, Math.round(raw / 10) * 10 - 1)
  if (raw < 1000) return Math.round(raw / 50) * 50 - 1
  return Math.round(raw / 100) * 100 - 1
}

/** Stock profile: about 10% sold out, 10% low (1–5), the rest 10–200. */
function stockFor(r: Rng): number {
  const x = r.next()
  if (x < 0.1) return 0
  if (x < 0.2) return r.int(1, 5)
  return r.int(10, 200)
}

/** Moderation spread for active vendors' products, so every state is represented; others follow the vendor. */
function moderationFor(vendor: SeedVendor, index: number): ModerationStatus {
  if (vendor.status === "onboarding") return "pending"
  if (vendor.status !== "active") return "draft"
  const slot = index % 25
  return slot === 3 ? "pending" : slot === 8 ? "rejected" : slot === 13 ? "changes_requested" : slot === 18 ? "draft" : slot === 21 ? "pending" : "approved"
}

export function generateProducts(size: SeedSize, seed = DEFAULT_SEED): GeneratedProduct[] {
  const rng = createRng(seed).fork("products")
  const leaves = leafCategories()
  const roots = rootOf()
  const total = SIZES[size].products
  const perLeaf = (i: number) => Math.floor(total / leaves.length) + (i < total % leaves.length ? 1 : 0)
  const out: GeneratedProduct[] = []
  const vendorCounters = new Map<string, number>()

  leaves.forEach((leaf, leafIndex) => {
    const t = leaf.template!
    const sellers = SEED_VENDORS.filter((v) => v.roots.includes(roots.get(leaf.handle)!))
    const leafRng = rng.fork(leaf.handle)
    for (let n = 0; n < perLeaf(leafIndex); n++) {
      const vendor = sellers[n % sellers.length]
      const brand = leaf.brands![n % leaf.brands!.length]
      const brandName = SEED_BRANDS.find((b) => b.slug === brand)!.name
      const model = t.models[n % t.models.length]
      const edition = n >= t.models.length ? ` ${["II", "III", "IV", "V"][Math.floor(n / t.models.length) - 1] ?? n}` : ""
      const title = `${brandName} ${model}${edition}`
      const seed_key = `nx:product:${leaf.handle}:${n + 1}`
      const base = retailPrice(t.price[0] + leafRng.next() * (t.price[1] - t.price[0]))
      const axis = t.variants ?? { title: "Pack", values: ["Standard"], step: 0 }
      const skuBase = `${leaf.handle.slice(0, 6).toUpperCase()}-${String(n + 1).padStart(3, "0")}`
      const variants = axis.values.map((value, vi) => ({
        title: value,
        vendor_sku: axis.values.length > 1 ? `${skuBase}-${slug(value).toUpperCase()}` : skuBase,
        price: retailPrice(base + vi * axis.step),
        stock: stockFor(leafRng),
        options: { [axis.title]: value },
      }))
      const index = vendorCounters.get(vendor.code) ?? 0
      vendorCounters.set(vendor.code, index + 1)
      out.push({
        seed_key,
        handle: `${slug(title)}-${leaf.handle}-${n + 1}`,
        vendor_code: vendor.code,
        category_handle: leaf.handle,
        brand_slug: brand,
        title,
        description: `${t.description} Sold by ${vendor.name}. Synthetic demo product.`,
        consumer: !t.businessOnly,
        moderation: moderationFor(vendor, index),
        option: { title: axis.title, values: axis.values },
        variants,
        attributes: t.values(leafRng),
      })
    }
  })
  return out
}

/** A GSTIN that passes validation: state code, PAN-shaped body, entity 1, Z and the computed check character. */
export function generateGstin(r: Rng, stateIso: string, lastName: string): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ"
  const pan = [r.pick([...letters]), r.pick([...letters]), r.pick([...letters]), "F", (lastName[0] ?? "A").toUpperCase().replace(/[^A-Z]/, "A")].join("")
  const digits = String(r.int(1000, 9999))
  const first14 = `${GST_STATE_CODES[stateIso]}${pan}${digits}${r.pick([...letters])}1Z`
  return first14 + gstinCheckChar(first14)
}

export function generateCustomers(size: SeedSize, seed = DEFAULT_SEED): GeneratedCustomer[] {
  const rng = createRng(seed).fork("customers")
  const { customers, applicants } = SIZES[size]
  const out: GeneratedCustomer[] = []
  for (let i = 0; i < customers; i++) {
    const first = rng.pick(FIRST_NAMES)
    const last = rng.pick(LAST_NAMES)
    const state = rng.pick(STATES)
    const city = rng.pick(state.cities)
    const phone = `+91 ${rng.pick(["9", "8", "7"])}${String(rng.int(100000000, 999999999))}`
    const isApplicant = i < applicants
    const company = isApplicant ? `${last.replace(/[^A-Za-z ]/g, "")} ${rng.pick(BUSINESS_SUFFIXES)}` : null
    const emailLocal = `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, "")
    // Applicants: 40% approved, 40% pending, 20% rejected.
    const status = !isApplicant ? null : i % 5 < 2 ? "approved" : i % 5 < 4 ? "pending" : "rejected"
    out.push({
      seed_key: `nx:customer:${i + 1}`,
      email: isApplicant ? `purchase.${i + 1}@${slug(company!)}.example.in` : `${emailLocal}.${i + 1}@example.in`,
      first_name: first,
      last_name: last,
      phone,
      company_name: company,
      address: {
        address_1: `${rng.int(1, 250)}, ${rng.pick(STREETS)}`,
        city: city.name,
        province: state.code,
        postal_code: `${city.pin}${String(rng.int(1, 99)).padStart(2, "0")}`,
        country_code: "in",
        phone,
      },
      application:
        isApplicant && status
          ? {
              legal_name: company!,
              gstin: generateGstin(rng, state.code, last),
              state: state.code,
              status,
              note: status === "rejected" ? "GSTIN name doesn't match the legal name" : null,
            }
          : null,
    })
  }
  return out
}

/** Category nodes in creation order (parents before children). */
export function categoriesInOrder(): Array<{ node: CategoryNode; parent: string | null; rank: number }> {
  const out: Array<{ node: CategoryNode; parent: string | null; rank: number }> = []
  const visit = (nodes: CategoryNode[], parent: string | null) =>
    nodes.forEach((node, rank) => {
      out.push({ node, parent, rank })
      if (node.children) visit(node.children, node.handle)
    })
  visit(CATEGORY_TREE, null)
  return out
}
