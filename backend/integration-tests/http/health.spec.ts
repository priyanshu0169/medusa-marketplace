import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
// Booting the test app runs every migration on a fresh database; on slow disks that alone exceeds 3 minutes.
jest.setTimeout(600 * 1000)

medusaIntegrationTestRunner({
  env: {},
  testSuite: ({ api }) => {
    describe("Ping", () => {
      it("ping the server health endpoint", async () => {
        const response = await api.get('/health')
        expect(response.status).toEqual(200)
      })
    })
  },
})