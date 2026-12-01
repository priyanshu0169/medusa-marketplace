import { Browser, expect, Page, test } from "@playwright/test"
import path from "path"

/*
 * Walks through the core marketplace demo (demo/DEMO-SCRIPT.md) plus the vendor portal and
 * vendor onboarding, against the running storefront + Medusa admin, and saves
 * screenshots to ../demo/screenshots.
 * Prerequisites: postgres, backend and storefront running and seeded with the
 * legacy fixture (npm run seed:legacy; see README).
 *
 * Environment (all optional): STOREFRONT_URL (default http://localhost:8000),
 * ADMIN_URL (default http://localhost:9100), DEMO_SHOTS_DIR (screenshot folder),
 * DEMO_SKIP_PAYPAL=1 when the backend has no PayPal secret (the PayPal buttons
 * then don't render and only that screenshot is skipped).
 */

const ADMIN_URL = process.env.ADMIN_URL ?? "http://localhost:9100"
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@marketplace.example"
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "demo-admin-1"
const BUYER = { email: "purchasing@northside-clinic.example", password: "demo-buyer-1" }
const CEDAR = { email: "orders@cedar-wellness.example", password: "demo-vendor-1" }
const STOREFRONT_URL = process.env.STOREFRONT_URL ?? "http://localhost:8000"
const SHOTS = process.env.DEMO_SHOTS_DIR ?? path.join(__dirname, "..", "demo", "screenshots")
// Phase 2: "/" is the homepage; the full product grid (all legacy products on one page) is the search listing.
const CATALOG = "/search?limit=48"
const SAMPLE_CSV = path.join(__dirname, "..", "storefront", "public", "sample-vendor-catalog.csv")

const shot = (page: Page, name: string) => page.screenshot({ path: path.join(SHOTS, name), fullPage: true, caret: "initial", animations: "disabled" })

async function signIn(page: Page, login: { email: string; password: string }) {
  await page.goto("/login")
  await page.locator("input[name=email]").fill(login.email)
  await page.locator("input[name=password]").fill(login.password)
  await page.getByRole("button", { name: "Sign in" }).click()
  // Wait for the *server-rendered* header, which only shows a name once the session cookie is set.
  await expect(page.locator("[data-testid=buyer-name]")).toBeVisible({ timeout: 120_000 })
  await page.waitForLoadState("networkidle")
}

async function chooseChannel(page: Page, label: "Business (B2B)" | "Consumer (B2C)") {
  await page.getByRole("button", { name: label }).click()
  await expect(page.getByTestId("active-channel")).toHaveText(label, { timeout: 120_000 })
  // Switching returns to the homepage; the full product grid is /search.
  await page.goto(CATALOG)
  await page.waitForLoadState("networkidle")
}

/** Opens the product from its catalog card and adds `quantity` on the product page (cards add one at a time). */
async function addToCart(page: Page, title: string, quantity = 1, vendorName?: string) {
  await page.goto(CATALOG)
  await page.waitForLoadState("networkidle")
  let card = page.locator("[data-testid=product-card]", { hasText: title })
  if (vendorName) card = card.filter({ hasText: vendorName })
  await Promise.all([page.waitForURL(/\/products\//), card.locator("h3 a").click()])
  const qty = page.locator(".pdp-buy input[name=quantity]")
  await qty.fill(String(quantity))
  await expect(qty).toHaveValue(String(quantity))
  // Add to cart is a server action that returns the new count; no page reload.
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/products/")),
    page.locator(".pdp-buy").getByRole("button", { name: "Add to cart" }).click(),
  ])
  await expect(page.locator(".pdp-buy").getByRole("button", { name: "Add to cart" })).toBeEnabled({ timeout: 60_000 })
  await expect(page.getByTestId("toast").filter({ hasText: "Added to cart" }).first()).toBeVisible()
}

/**
 * Two-step checkout: shipping address, then payment. The test pays by invoice (PayPal needs a
 * sandbox buyer login in PayPal's popup); with `paypalShot` it first checks that PayPal's buttons load.
 */
async function placeOrder(page: Page, paypalShot?: string) {
  await page.goto("/cart")
  await expect(page.getByRole("button", { name: "Continue to payment" })).toBeVisible()
  await Promise.all([page.waitForURL(/step=payment/), page.getByRole("button", { name: "Continue to payment" }).click()])
  await expect(page.getByTestId("ship-to")).toBeVisible()
  if (paypalShot && process.env.DEMO_SKIP_PAYPAL !== "1") {
    await expect(page.locator("[data-testid=paypal-buttons] iframe").first()).toBeVisible({ timeout: 60_000 })
    await page.waitForTimeout(1500) // let PayPal finish drawing its buttons
    await shot(page, paypalShot)
  }
  await page.getByRole("radio", { name: /Pay by invoice/ }).check()
  await Promise.all([
    page.waitForURL(/\/orders\/order_/, { timeout: 120_000 }),
    page.getByRole("button", { name: "Place order" }).click(),
  ])
  await expect(page.getByTestId("parent-order")).toBeVisible()
  return page.url().split("/orders/")[1].split("?")[0]
}

async function setVendorMode(admin: Page, code: string, simulation_mode: string) {
  const { vendors } = await (await admin.request.get(`${ADMIN_URL}/admin/marketplace/vendors`)).json()
  const vendor = vendors.find((v: { code: string }) => v.code === code)
  const res = await admin.request.post(`${ADMIN_URL}/admin/marketplace/vendors/${vendor.id}`, { data: { simulation_mode } })
  expect(res.ok()).toBeTruthy()
}

async function vendorPortal(browser: Browser, login: { email: string; password: string }) {
  const page = await (await browser.newContext({ viewport: { width: 1360, height: 900 }, baseURL: STOREFRONT_URL })).newPage()
  await page.goto("/vendor")
  await page.locator("input[name=email]").fill(login.email)
  await page.locator("input[name=password]").fill(login.password)
  await Promise.all([page.waitForURL(/\/vendor\/orders/, { timeout: 120_000 }), page.getByRole("button", { name: "Log in" }).click()])
  return page
}

test("reviewer demo: routing, vendor portal decisions and vendor onboarding", async ({ page, browser }) => {
  // --- admin session (Medusa admin dashboard) ---
  const admin = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage()
  await admin.goto(`${ADMIN_URL}/app/login`)
  await admin.locator("input[name=email]").waitFor({ timeout: 600_000 }) // first visit compiles the admin UI
  await admin.locator("input[name=email]").fill(ADMIN_EMAIL)
  await admin.locator("input[name=password]").fill(ADMIN_PASSWORD)
  await admin.getByRole("button", { name: "Continue" }).click()
  await admin.waitForURL(/\/app\/(orders|products|$)/, { timeout: 120_000 })
  for (const code of ["apex", "brightline"]) await setVendorMode(admin, code, "accept")

  // 1. storefront: unified catalog from three vendors
  await signIn(page, BUYER)
  await expect(page.locator("[data-testid=buyer-name]")).toHaveText("Morgan Lee")
  await chooseChannel(page, "Business (B2B)")
  expect(await page.locator("[data-testid=product-card]").count()).toBeGreaterThanOrEqual(9)
  await shot(page, "01-unified-catalog.png")

  // 2. one product from each vendor in a single cart
  await addToCart(page, "Nitrile Exam Gloves", 1)
  await addToCart(page, "Adjustable Rolling Stool", 1)
  await addToCart(page, "Insulated Water Bottle", 1)
  await page.goto("/cart")
  // Streamed content sits in the DOM (hidden) before it replaces the loading skeleton.
  await expect(page.locator("[data-testid=cart-line]").first()).toBeVisible()
  await expect(page.locator("[data-testid=cart-line]")).toHaveCount(3)
  await expect(page.locator("[data-testid=cart-total]")).toHaveText("$139.70") // 13.20 + 110 + 16.50
  // The shopper sees products only: no vendor groups and no fee allocation
  await expect(page.locator("main")).not.toContainText(/Apex|Brightline|Cedar|Vendor entitlements|Marketplace gross fee/)
  await shot(page, "02-mixed-vendor-cart.png")

  // 3–4. simulated checkout → API vendors accept at once, the portal vendor (Cedar) decides later
  const orderId = await placeOrder(page, "02b-checkout-paypal.png")
  await expect(page.locator("[data-testid=suborder]")).toHaveCount(3)
  await expect(page.locator("[data-testid=suborder-status]")).toHaveText(["Confirmed", "Confirmed", "Waiting for seller"])
  await shot(page, "03-order-confirmation-awaiting-vendor.png")

  // 4b. Cedar logs into the vendor portal and accepts against its stock
  const cedar = await vendorPortal(browser, CEDAR)
  const inbox = cedar.locator("[data-testid=vendor-suborder]").first()
  await expect(inbox).toContainText("Insulated Water Bottle")
  await shot(cedar, "04-vendor-portal-inbox.png")
  await Promise.all([cedar.waitForURL(/done=accepted/), inbox.getByRole("button", { name: "Accept order" }).click()])
  await shot(cedar, "05-vendor-portal-accepted.png")

  await page.goto(`/orders/${orderId}`)
  await expect(page.getByTestId("parent-order")).toBeVisible()
  await expect(page.locator("[data-testid=suborder-status]")).toHaveText(Array(3).fill("Confirmed"))
  const ids = await page.locator("[data-testid=external-id]").allTextContents()
  expect(ids.map((i) => i.split("-")[0]).sort()).toEqual(["VA", "VB", "VP"])
  await shot(page, "06-order-confirmation-all-accepted.png")

  // 5. admin: parent order + suborders routed to the matching adapters
  await admin.goto(`${ADMIN_URL}/app/marketplace`)
  await expect(admin.getByRole("heading", { name: "Vendor registry" })).toBeVisible({ timeout: 120_000 })
  await admin.waitForLoadState("networkidle")
  await shot(admin, "07-admin-marketplace.png")

  // 6. controlled failures: Brightline times out after receiving; Cedar is short on mats
  await setVendorMode(admin, "brightline", "timeout")
  await addToCart(page, "Nitrile Exam Gloves", 1)
  await addToCart(page, "Adjustable Rolling Stool", 1)
  await addToCart(page, "Non-Slip Exercise Mat", 6)
  const failedOrderId = await placeOrder(page)
  await expect(page.locator("[data-testid=suborder-status]")).toHaveText(["Confirmed", "Awaiting seller confirmation", "Waiting for seller"])
  await shot(page, "08-partial-failure-confirmation.png")

  await cedar.goto("/vendor/orders")
  const short = cedar.locator("[data-testid=vendor-suborder]", { hasText: "Non-Slip Exercise Mat" })
  await expect(short.getByRole("button", { name: "Accept order" })).toBeDisabled()
  await expect(short).toContainText("Not enough stock to accept")
  await shot(cedar, "09-vendor-portal-short-stock.png")
  await short.getByLabel("Reason for rejecting").fill("Only 5 mats in stock")
  await Promise.all([cedar.waitForURL(/done=rejected/), short.getByRole("button", { name: "Reject order" }).click()])

  // 7. safe retry from admin: reconciles via idempotency-key lookup, no duplicate at vendor
  await admin.goto(`${ADMIN_URL}/app/orders/${failedOrderId}`)
  const retryButton = admin.getByRole("button", { name: "Retry safely" })
  await admin.getByRole("heading", { name: "Vendor suborders" }).scrollIntoViewIfNeeded()
  await shot(admin, "10-admin-needs-review-before-retry.png")
  await retryButton.click()
  await expect(admin.getByText(/Retry complete: suborder is accepted/)).toBeVisible({ timeout: 60_000 })
  await admin.getByRole("heading", { name: "Vendor suborders" }).scrollIntoViewIfNeeded()
  await shot(admin, "11-admin-after-safe-retry.png")
  const { orders: vendorSide } = await (await admin.request.get(`${ADMIN_URL}/admin/marketplace/mock-vendor-orders`)).json()
  const keys = vendorSide.map((o: { idempotency_key: string }) => o.idempotency_key)
  expect(keys.filter((k: string) => k === `${failedOrderId}:brightline`)).toHaveLength(1)
  expect(new Set(keys).size).toBe(keys.length)
  await setVendorMode(admin, "brightline", "accept")

  // 8. vendor onboarding: register, upload a CSV catalog, admin approves, products go live
  const stamp = Date.now().toString().slice(-6)
  const company = `Dovetail Supply ${stamp}`
  const onboarding = await (await browser.newContext({ viewport: { width: 1360, height: 900 }, baseURL: STOREFRONT_URL })).newPage()
  await onboarding.goto("/vendor/register")
  await onboarding.locator("input[name=name]").fill(company)
  await onboarding.locator("input[name=contact_name]").fill("Jordan Fry")
  await onboarding.locator("input[name=email]").fill(`sales+${stamp}@dovetail-supply.example`)
  await onboarding.locator("input[name=password]").fill("dovetail-pass-1")
  await onboarding.locator("textarea[name=description]").fill("Furniture and decor for treatment rooms. Synthetic demo vendor.")
  await shot(onboarding, "12-vendor-registration.png")
  await Promise.all([
    onboarding.waitForURL(/\/vendor\/products\/upload/, { timeout: 120_000 }),
    onboarding.getByRole("button", { name: "Create vendor account" }).click(),
  ])
  await onboarding.locator("[data-testid=csv-input]").setInputFiles(SAMPLE_CSV)
  await expect(onboarding.getByRole("button", { name: "Upload 3 products" })).toBeEnabled()
  await shot(onboarding, "13-vendor-csv-preview.png")
  await Promise.all([
    onboarding.waitForURL(/uploaded=3/, { timeout: 120_000 }),
    onboarding.getByRole("button", { name: "Upload 3 products" }).click(),
  ])
  await expect(onboarding.locator("[data-testid=vendor-products]")).toContainText("Waiting for review")
  await shot(onboarding, "14-vendor-products-pending-review.png")

  await page.goto(CATALOG)
  // scoped to this run's vendor: earlier demo runs may have approved vendors with the same products
  await expect(page.locator("[data-testid=product-card]", { hasText: company })).toHaveCount(0)

  await admin.goto(`${ADMIN_URL}/app/marketplace`)
  const application = admin.locator("div.flex.flex-col.gap-3", { hasText: company })
  await expect(application).toBeVisible({ timeout: 60_000 })
  await application.scrollIntoViewIfNeeded()
  await shot(admin, "15-admin-vendor-applications.png")
  await application.getByRole("button", { name: "Approve vendor" }).click()
  await expect(admin.getByText(/Vendor approved; 3 product\(s\) published/)).toBeVisible({ timeout: 60_000 })

  await page.goto(CATALOG)
  await expect(page.locator("[data-testid=product-card]", { hasText: company })).toHaveCount(3)
  await onboarding.goto("/vendor/products")
  await expect(onboarding.locator("[data-testid=vendor-products]")).toContainText("Approved · listed")
  await shot(onboarding, "16-vendor-approved-products-live.png")

  // 8b. a buyer orders the new vendor's product; it lands in that vendor's portal inbox
  await addToCart(page, "Bamboo Treatment Room Shelf", 1, company)
  await placeOrder(page)
  await expect(page.locator("[data-testid=suborder]", { hasText: company })).toContainText("Waiting for seller")
  await onboarding.goto("/vendor/orders")
  const newVendorOrder = onboarding.locator("[data-testid=vendor-suborder]").first()
  await expect(newVendorOrder).toContainText("Bamboo Treatment Room Shelf")
  await Promise.all([onboarding.waitForURL(/done=accepted/), newVendorOrder.getByRole("button", { name: "Accept order" }).click()])

  // 9. buyer order history + B2B/B2C channel switch
  await page.goto("/orders")
  await expect(page.getByTestId("order-history")).toBeVisible()
  await shot(page, "17-buyer-order-history.png")
  await page.goto(CATALOG)
  await chooseChannel(page, "Consumer (B2C)")
  expect(await page.locator("[data-testid=product-card]").count()).toBeGreaterThanOrEqual(4) // consumer assortment
  await expect(page.locator("[data-testid=product-card]", { hasText: "LED Exam Light" })).toHaveCount(0) // business-only
  await shot(page, "18-consumer-channel.png")
  await chooseChannel(page, "Business (B2B)")

  // 10. a new shopper: adding to cart while signed out asks them to sign in, they create an
  // account, come back to the catalog signed in, and check out
  const shopper = await (await browser.newContext({ viewport: { width: 1360, height: 900 }, baseURL: STOREFRONT_URL })).newPage()
  await shopper.goto(CATALOG)
  const gloves = shopper.locator("[data-testid=product-card]", { hasText: "Nitrile Exam Gloves" })
  await Promise.all([shopper.waitForURL(/\/login\?/), gloves.getByRole("button", { name: "Add to cart" }).click()])
  await expect(shopper.getByText("Sign in or create an account to add items to your cart.")).toBeVisible()
  await shopper.getByRole("link", { name: "Create an account" }).click()
  await shopper.locator("input[name=first_name]").fill("Riley")
  await shopper.locator("input[name=last_name]").fill("Chen")
  await shopper.locator("input[name=email]").fill(`riley.chen+${stamp}@example.com`)
  await shopper.locator("input[name=password]").fill("shopper-pass-1")
  await shot(shopper, "19-buyer-registration.png")
  await shopper.getByRole("button", { name: "Create account" }).click()
  await expect(shopper.locator("[data-testid=buyer-name]")).toHaveText("Riley Chen", { timeout: 120_000 })

  // The Business channel is for verified businesses (D4): Riley applies with a GSTIN and the admin approves.
  await shopper.goto("/account/business")
  await shopper.locator("input[name=legal_name]").fill("Chen Physio Studio")
  await shopper.locator("input[name=gstin]").fill("27AAPFU0939F1ZV")
  await shopper.locator("select[name=state]").selectOption("MH")
  await Promise.all([
    shopper.waitForURL(/notice=business-applied/, { timeout: 120_000 }),
    shopper.getByRole("button", { name: "Apply for verification" }).click(),
  ])
  await expect(shopper.getByTestId("business-status")).toContainText("Under review")
  await shot(shopper, "19a-business-verification-applied.png")
  await admin.goto(`${ADMIN_URL}/app/marketplace-approvals`)
  const verification = admin.locator("table").nth(1).locator("tbody tr", { hasText: "Chen Physio Studio" }).first()
  await expect(verification).toBeVisible({ timeout: 120_000 })
  await verification.scrollIntoViewIfNeeded()
  await shot(admin, "19b-admin-business-verification.png")
  await verification.getByRole("button", { name: "Approve" }).click()
  await expect(admin.getByText("Business verified").first()).toBeVisible({ timeout: 60_000 })

  await addToCart(shopper, "Nitrile Exam Gloves", 2)
  await shopper.goto("/cart")
  await expect(shopper.locator("input[name=first_name]")).toBeVisible()
  await expect(shopper.locator("input[name=first_name]")).toHaveValue("Riley") // prefilled from the account
  await shot(shopper, "20-buyer-checkout.png")
  await placeOrder(shopper)
  await shopper.goto("/orders")
  await expect(shopper.locator("main")).toContainText("$26.40")

  // 11. product detail page: open a multi-variant product from its card, pick a size, add it.
  // Not checked out, so the seeded Medium stock (6) isn't used up by repeated demo runs.
  await shopper.goto(CATALOG)
  const vinyl = shopper.locator("[data-testid=product-card]", { hasText: "Vinyl Exam Gloves" })
  await expect(vinyl).toContainText("From $9.90")
  await Promise.all([shopper.waitForURL(/\/products\/vinyl-exam-gloves-box-of-100/), vinyl.getByTestId("choose-options").click()])
  await expect(shopper.getByTestId("product-title")).toHaveText("Vinyl Exam Gloves, Box of 100")
  await shopper.getByRole("radio", { name: "Medium", exact: true }).click()
  await expect(shopper.getByTestId("product-price")).toHaveText("$9.90")
  await expect(shopper.getByTestId("product-stock")).toHaveText(/Only \d+ left/)
  await shopper.locator(".pdp-buy input[name=quantity]").fill("2")
  await shot(shopper, "21-product-detail-page.png")
  await Promise.all([
    shopper.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/products/")),
    shopper.locator(".pdp-buy").getByRole("button", { name: "Add to cart" }).click(),
  ])
  await expect(shopper.getByTestId("toast").filter({ hasText: "Added to cart" }).last()).toBeVisible({ timeout: 120_000 })
  await shopper.goto("/cart")
  const mediumLine = shopper.locator("[data-testid=cart-line]", { hasText: "Medium" })
  await expect(mediumLine).toBeVisible()
  await expect(mediumLine).toContainText("$19.80")
  await shopper.getByTestId("account-menu-button").click()
  await shopper.getByRole("button", { name: "Sign out" }).click()
  await expect(shopper.getByRole("link", { name: "Sign in" }).first()).toBeVisible({ timeout: 120_000 })
})
