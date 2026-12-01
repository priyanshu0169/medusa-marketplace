import { MedusaContainer } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"

/** Bearer headers for a fresh admin user (Medusa user module + emailpass identity). */
export async function createAdminHeaders(container: MedusaContainer, api: any, label = "admin") {
  const email = `${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@marketplace.example`
  const password = "test-admin-pass-1"
  const user = await container.resolve(Modules.USER).createUsers({ email })
  const auth = container.resolve(Modules.AUTH)
  const { authIdentity } = await auth.register("emailpass", { body: { email, password } } as any)
  await auth.updateAuthIdentities({ id: authIdentity!.id, app_metadata: { user_id: user.id } })
  const { data } = await api.post("/auth/user/emailpass", { email, password })
  return { headers: { authorization: `Bearer ${data.token}` }, userId: user.id }
}

/** Resolves with the error response of a request that must fail. */
export const failed = (p: Promise<any>) =>
  p.then(
    () => {
      throw new Error("expected the request to fail")
    },
    (e) => e.response
  )
