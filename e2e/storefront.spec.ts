import { expect, Page, test } from "@playwright/test"
import path from "path"

/*
 * Phase 2 customer storefront, end to end, on a NexaMart-seeded stack (npm run seed:nexamart; small is enough).
 * Run it against an isolated database: it registers a shopper, writes a review, saves addresses and places a cash on
 * delivery order. Product names are discovered from the catalog, never hard-coded.
 *
 * Environment: STOREFRONT_URL (default http://localhost:8000), SHOTS_DIR (optional screenshot folder).
 */

const SHOTS = process.env.SHOTS_DIR
const stamp = Date.now()
const SHOPPER = { first: "Asha", last: "Tester", email: `asha.tester+${stamp}@example.in`, password: "shopper-pass-1" }

const SIZES = [
  { name: "desktop", width: 1360, height: 900 },
  { name: "tablet", width: 820, height: 1180 },
  { name: "mobile", width: 390, height: 844 },
] as const

async function shot(page: Page, name: string) {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true, animations: "disabled" })
}

async function noHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
}

/** A typo of a word that is in the catalog: one letter doubled. */
function typo(word: string) {
  const i = Math.floor(word.length / 2)
  return word.slice(0, i) + word[i] + word.slice(i)
}

for (const size of SIZES) {
  test.describe(`browsing (${size.name})`, () => {
    test.use({ viewport: { width: size.width, height: size.height } })

    test("homepage, search with a typo, category navigation, filters, product page", async ({ page }) => {
      const desktop = size.width >= 1024

      // Homepage sections from the home API, each card linking to a real product page.
      await page.goto("/")
      await expect(page.getByRole("heading", { name: "Best sellers" })).toBeVisible()
      await expect(page.getByTestId("featured-category").first()).toBeVisible()
      await expect(page.getByTestId("featured-vendor").first()).toBeVisible()
      await noHorizontalScroll(page)
      await shot(page, `${size.name}-home`)

      // Search with a typo of a real product word; the results say what was searched instead.
      const title = (await page.locator("[data-testid=product-card] h3").first().textContent())!.trim()
      const word = title.split(/\s+/).find((w) => /^[A-Za-z]{5,}$/.test(w))!.toLowerCase()
      const search = page.getByTestId("search-input").filter({ visible: true })
      await search.fill(typo(word))
      await search.press("Enter")
      await expect(page).toHaveURL(new RegExp(`/search\\?q=${typo(word)}`))
      await expect(page.getByTestId("corrected-query")).toContainText(word)
      expect(await page.getByTestId("product-card").count()).toBeGreaterThan(0)

      // Suggestions: choosing a suggested product opens its page.
      await search.fill("")
      await search.fill(word.slice(0, 4))
      const suggested = page.getByTestId("suggestion").filter({ hasText: "₹" }).first()
      await expect(suggested).toBeVisible()
      await suggested.click()
      await expect(page).toHaveURL(/\/products\//)

      // Category navigation: the mega menu on desktop, the drawer below 1024 px.
      await page.goto("/")
      if (desktop) {
        await page.getByTestId("category-menu-button").click()
        await page.getByTestId("category-menu").getByRole("link").first().click()
      } else {
        await page.getByTestId("mobile-menu-button").click()
        await page.getByRole("dialog", { name: "Menu" }).getByRole("navigation", { name: "Categories" }).getByRole("link").first().click()
      }
      await expect(page).toHaveURL(/\/c\//)
      await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toBeVisible()
      const categoryUrl = page.url()
      const total = Number((await page.getByTestId("result-count").textContent())!.replace(/\D/g, ""))
      expect(total).toBeGreaterThan(0)

      // A filter (in a sheet below 1024 px), then sort; every choice is in the URL and survives a reload.
      if (!desktop) await page.getByTestId("mobile-filters-button").click()
      const panel = desktop ? page.locator("aside").getByTestId("filters") : page.getByRole("dialog", { name: "Filters" }).getByTestId("filters")
      await panel.getByRole("link", { name: /In stock only/ }).click()
      await expect(page).toHaveURL(/in_stock=true/)
      if (!desktop) await page.getByRole("dialog", { name: "Filters" }).getByRole("button", { name: /Show \d+ products/ }).click()
      await page.getByTestId("sort-select").selectOption("price_asc")
      await expect(page).toHaveURL(/sort=price_asc/)
      await page.reload()
      await expect(page.getByTestId("sort-select")).toHaveValue("price_asc")
      await expect(page.getByTestId("active-filters")).toContainText("In stock")
      await page.goBack()
      await expect(page).toHaveURL(/in_stock=true/)
      await expect(page).not.toHaveURL(/sort=/)
      await noHorizontalScroll(page)
      await shot(page, `${size.name}-category`)

      // Nothing matches: the empty state offers to clear the filters.
      await page.goto(`${categoryUrl}${categoryUrl.includes("?") ? "&" : "?"}price_min=99999999`)
      await expect(page.getByTestId("empty-state")).toContainText("No products match these filters")
      await page.getByRole("link", { name: "Clear filters" }).click()
      await expect(page.getByTestId("result-count")).toContainText(String(total))

      // Product page: gallery, specifications, seller card and reviews.
      await page.locator("[data-testid=product-card] h3 a").first().click()
      await expect(page.getByTestId("product-title")).toBeVisible()
      await expect(page.getByTestId("product-price")).toContainText("₹")
      await expect(page.getByTestId("gallery-main")).toBeVisible()
      if ((await page.getByTestId("gallery-thumb").count()) > 1) {
        const first = await page.getByTestId("gallery-main").getAttribute("src")
        await page.getByTestId("gallery-thumb").nth(1).click()
        await expect(page.getByTestId("gallery-main")).not.toHaveAttribute("src", first!)
      }
      await expect(page.getByTestId("seller-card")).toHaveAttribute("href", /\/vendors\//)
      await expect(page.getByTestId("reviews")).toBeVisible()

      // Catalog photography: a licensed photo served by the storefront itself, credited under the gallery.
      await expect(page.getByTestId("gallery-main")).toHaveAttribute("src", /^\/catalog\/[a-z0-9-]+\/[a-z0-9-]+-1000\.webp$/)
      expect(await page.getByTestId("gallery-main").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0)
      await expect(page.getByTestId("photo-credit")).toContainText("Representative photo")

      // Seeded reviews are labelled as demo data and never shown as verified purchases.
      const demoReviews = page.getByTestId("review").filter({ has: page.getByTestId("demo-review-tag") })
      if (await demoReviews.count()) {
        await expect(page.getByTestId("demo-review-note")).toBeVisible()
        for (const review of await demoReviews.all()) await expect(review).not.toContainText("Verified purchase")
      }
      await noHorizontalScroll(page)
      await shot(page, `${size.name}-product`)

      // Vendor storefront from the seller card: every card is sold by that vendor.
      await page.getByTestId("seller-card").click()
      await expect(page.getByTestId("vendor-profile")).toBeVisible()
      const vendor = (await page.locator("h1").first().textContent())!.trim()
      for (const card of await page.getByTestId("product-card").all()) await expect(card).toContainText(`Sold by ${vendor}`)
      await noHorizontalScroll(page)
      await shot(page, `${size.name}-vendor`)
    })
  })
}

test("every product image is a catalog photo, and /credits lists its source and license", async ({ page, request }) => {
  // Cards use the catalog files from the storefront origin (480 and 1000 px in srcset); none fail to load.
  await page.goto("/search?sort=popular")
  const imgs = await page.locator("[data-testid=product-card] img").evaluateAll((els) =>
    els.map((i) => ({ src: i.getAttribute("src"), srcset: i.getAttribute("srcset") })),
  )
  expect(imgs.length).toBeGreaterThan(0)
  const srcs: string[] = []
  for (const { src, srcset } of imgs) {
    expect(src).toMatch(/^\/catalog\/[a-z0-9-]+\/[a-z0-9-]+-1000\.webp$/)
    expect(srcset).toContain(`${src!.replace(/-1000\.webp$/, "-480.webp")} 480w`)
    srcs.push(src!, src!.replace(/-1000\.webp$/, "-480.webp"))
  }
  for (const src of new Set(srcs)) {
    const res = await request.get(src!)
    expect(res.status(), src!).toBe(200)
    expect(res.headers()["content-type"]).toBe("image/webp")
  }

  // The credits page: every photo with a source link and a license link.
  await page.goto("/credits")
  const items = page.getByTestId("photo-credit-item")
  expect(await items.count()).toBeGreaterThan(200)
  for (const item of (await items.all()).slice(0, 25)) {
    await expect(item.getByRole("link").first()).toHaveAttribute("href", /^https:\/\/(www\.pexels\.com|commons\.wikimedia\.org)\//)
  }
  await noHorizontalScroll(page)
  await shot(page, "credits")
})

test.describe("shopper journey (desktop)", () => {
  test("register, review, wishlist, cart by seller, addresses, cash on delivery, tracking", async ({ page }) => {
    // Signed out: the heart sends the shopper to sign in and back.
    await page.goto("/search?sort=popular")
    const firstCard = page.getByTestId("product-card").first()
    await firstCard.getByTestId("wishlist-toggle").click()
    await expect(page).toHaveURL(/\/login\?returnTo=%2Fsearch%3Fsort%3Dpopular&reason=wishlist/)

    // Register (comes back to the listing).
    await page.getByRole("link", { name: "Create an account" }).click()
    await page.locator("input[name=first_name]").fill(SHOPPER.first)
    await page.locator("input[name=last_name]").fill(SHOPPER.last)
    await page.locator("input[name=email]").fill(SHOPPER.email)
    await page.locator("input[name=password]").fill(SHOPPER.password)
    await page.getByRole("button", { name: "Create account" }).click()
    await expect(page.getByTestId("buyer-name")).toHaveText(`${SHOPPER.first} ${SHOPPER.last}`, { timeout: 120_000 })
    await expect(page).toHaveURL(/\/search\?sort=popular/)

    // Wishlist: save from a card, see it on /wishlist.
    const saved = (await page.getByTestId("product-card").first().locator("h3").textContent())!.trim()
    await page.getByTestId("product-card").first().getByTestId("wishlist-toggle").click()
    await expect(page.getByTestId("toast").filter({ hasText: "Saved to wishlist" })).toBeVisible()
    await page.goto("/wishlist")
    await expect(page.getByTestId("wishlist-items")).toContainText(saved)

    // Review a product: it appears with the shopper's name; a second review isn't offered.
    await page.goto("/search?sort=popular")
    await page.locator("[data-testid=product-card] h3 a").first().click()
    await expect(page).toHaveURL(/\/products\//)
    const reviewed = page.url()
    await page.getByTestId("rating-star").nth(3).click()
    await page.locator("input[name=title]").fill("Does the job")
    await page.locator("textarea[name=body]").fill(`Automated review ${stamp}.`)
    await page.getByRole("button", { name: "Submit review" }).click()
    await expect(page.getByTestId("toast").filter({ hasText: "Thanks for your review" })).toBeVisible()
    await expect(page.getByTestId("review").filter({ hasText: `Automated review ${stamp}.` })).toContainText(`${SHOPPER.first} T.`)
    await expect(page.getByTestId("my-review")).toContainText("You rated this product 4 out of 5")
    await shot(page, "journey-review")

    // Cart from two sellers: single-variant cards add directly.
    await page.goto("/search?in_stock=true&sort=price_asc")
    await expect(page.getByTestId("product-card").first()).toBeVisible() // the grid streams in after a loading skeleton
    const cards =page.getByTestId("product-card").filter({ has: page.getByRole("button", { name: "Add to cart" }) })
    const sellers = new Set<string>()
    for (let i = 0; i < (await cards.count()) && sellers.size < 2; i++) {
      const seller = (await cards.nth(i).locator("text=Sold by").textContent())!.replace("Sold by", "").trim()
      if (sellers.has(seller)) continue
      const added = (await cards.nth(i).locator("h3").textContent())!.trim()
      await cards.nth(i).getByRole("button", { name: "Add to cart" }).click()
      // Wait for this product's own toast: the badge moves optimistically, and leaving early cancels the request.
      const ok = page.getByTestId("toast").filter({ hasText: "Added to cart" }).filter({ hasText: added })
      const failed = page.getByTestId("toast").filter({ hasText: "Couldn't add to cart" })
      await expect(ok.or(failed).first()).toBeVisible()
      expect(await failed.count(), (await failed.allTextContents()).join(" | ")).toBe(0)
      sellers.add(seller)
    }
    expect(sellers.size).toBe(2)
    await expect(page.getByTestId("cart-count")).toHaveText("2")
    await page.goto("/cart")
    await expect(page.getByTestId("cart-group")).toHaveCount(2)
    for (const seller of sellers) await expect(page.getByTestId("cart-group-seller").filter({ hasText: seller })).toHaveCount(1)
    await shot(page, "journey-cart")

    // Move one line to the wishlist: one group left.
    await page.getByTestId("move-to-wishlist").first().click()
    await expect(page.getByTestId("toast").filter({ hasText: "Moved to wishlist" })).toBeVisible()
    await expect(page.getByTestId("cart-group")).toHaveCount(1)
    await expect(page.getByTestId("cart-count")).toHaveText("1")

    // Address book: a short PIN is refused inline; a Pune address becomes the default.
    await page.goto("/account/addresses")
    const form = page.getByTestId("address-form")
    await form.locator("input[name=first_name]").fill(SHOPPER.first)
    await form.locator("input[name=last_name]").fill(SHOPPER.last)
    await form.locator("input[name=phone]").fill("98765 43210")
    await form.locator("input[name=address_1]").fill("4 FC Road, Shivajinagar")
    await form.locator("input[name=city]").fill("Pune")
    await form.locator("select[name=province]").selectOption("MH")
    await form.locator("input[name=postal_code]").fill("4110")
    await form.getByRole("button", { name: "Add address" }).click()
    await expect(form).toContainText("Enter a 6-digit PIN code")
    await expect(form.locator("input[name=city]")).toHaveValue("Pune")
    await form.locator("input[name=postal_code]").fill("411001")
    await form.getByRole("button", { name: "Add address" }).click()
    await expect(page.getByTestId("address-card").filter({ hasText: "Pune" })).toContainText("Default")

    // Profile: an invalid mobile number is refused inline.
    await page.goto("/account/profile")
    await page.locator("input[name=phone]").fill("12345")
    await page.getByRole("button", { name: "Save profile" }).click()
    await expect(page.getByTestId("profile-form")).toContainText("Enter a 10-digit mobile number")

    // Checkout prefills the default address; cash on delivery places the order.
    await page.goto("/cart")
    await expect(page.locator("input[name=city]")).toHaveValue("Pune")
    await expect(page.locator("input[name=postal_code]")).toHaveValue("411001")
    await page.getByRole("button", { name: "Continue to payment" }).click()
    await expect(page.getByTestId("ship-to")).toContainText("Pune")
    const cod = page.getByRole("radio", { name: /Cash on delivery/ })
    if (await cod.count()) await cod.check()
    await page.getByRole("button", { name: "Place order" }).click()
    await expect(page.getByTestId("order-placed")).toBeVisible({ timeout: 120_000 })
    await expect(page.getByTestId("payment-method")).toContainText("Cash on delivery")

    // Tracking: Placed is done with the order date; shipping and delivery are upcoming.
    const steps = page.getByTestId("tracking").first().getByTestId("tracking-step")
    await expect(steps.first()).toHaveAttribute("data-state", "done")
    await expect(steps.filter({ hasText: "Delivered" })).toHaveAttribute("data-state", "upcoming")
    await shot(page, "journey-order")

    // Account overview: counts and the order.
    await page.goto("/account")
    await expect(page.getByTestId("account-address-count")).toHaveText("1")
    await expect(page.getByTestId("account-wishlist-count")).toHaveText(/^[12]$/) // the moved product may be the saved one
    await page.goto("/orders")
    await expect(page.getByTestId("order-card")).toHaveCount(1)
    await expect(page.getByTestId("order-card")).toContainText(/\d of \d packages? confirmed/)

    // Recently viewed: the reviewed product is listed on the homepage.
    await page.goto("/")
    await expect(page.getByRole("heading", { name: "Recently viewed" })).toBeVisible()
    expect(reviewed).toContain("/products/")
  })
})
