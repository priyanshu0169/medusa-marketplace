import { ReactNode } from "react"
import { AccountShell } from "@/components/shop/account-nav"
import { displayName, getContext } from "@/lib/medusa"

export default async function AccountLayout({ children }: { children: ReactNode }) {
  const { customer } = await getContext()
  // Signed-out visitors are redirected to sign in by each page (with its own returnTo).
  if (!customer) return children
  return <AccountShell name={displayName(customer)}>{children}</AccountShell>
}
