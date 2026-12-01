import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { DEMO_BUYERS, DEMO_VENDOR_LOGINS, seedMarketplace } from "../../src/scripts/seed-marketplace"

// Booting the test app runs every migration on a fresh database; on slow disks that alone exceeds 3 minutes.
jest.setTimeout(600 * 1000)

/**
 * demo-mode spec, "Seeded demo passwords": the README passwords may only exist in a local database. The seed
 * decides from DATABASE_URL, so pointing it at a hosted-looking URL while the test database stays connected
 * exercises the real seed with the non-local policy.
 */
medusaIntegrationTestRunner({
  env: {},
  testSuite: ({ api, getContainer }) => {
    it("seeding a non-local database gives demo logins generated passwords, printed once; the README ones fail", async () => {
      const container = getContainer()
      const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
      const warnings: string[] = []
      const spy = jest.spyOn(logger, "warn").mockImplementation((message: unknown) => {
        warnings.push(String(message))
        return logger as any
      })
      const saved = process.env.DATABASE_URL
      process.env.DATABASE_URL = "postgresql://demo:demo@ep-demo-123.ap-southeast-1.aws.neon.tech/nexamart?sslmode=require"
      try {
        expect(await seedMarketplace(container)).toBeTruthy()
      } finally {
        if (saved === undefined) delete process.env.DATABASE_URL
        else process.env.DATABASE_URL = saved
        spy.mockRestore()
      }

      const printout = warnings.filter((w) => w.includes("generated passwords"))
      expect(printout).toHaveLength(1)
      const generated = (email: string) => {
        const line = printout[0].split("\n").find((l) => l.includes(email))
        expect(line).toBeDefined()
        return line!.trim().split(/\s+/)[1]
      }

      const buyer = DEMO_BUYERS[0]
      const signIn = (actor: string, email: string, password: string) =>
        api.post(`/auth/${actor}/emailpass`, { email, password }).then((r) => r.status, (e) => e.response.status)

      expect(await signIn("customer", buyer.email, buyer.password)).toBe(401)
      const buyerPassword = generated(buyer.email)
      expect(buyerPassword.length).toBeGreaterThanOrEqual(20)
      expect(await signIn("customer", buyer.email, buyerPassword)).toBe(200)

      const cedar = DEMO_VENDOR_LOGINS.cedar
      expect(await signIn("vendor", cedar.email, cedar.password)).toBe(401)
      expect(await signIn("vendor", cedar.email, generated(cedar.email))).toBe(200)
    })
  },
})
