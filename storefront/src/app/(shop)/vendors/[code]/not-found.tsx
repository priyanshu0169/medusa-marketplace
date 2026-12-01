import { Store } from "lucide-react"
import { ButtonLink } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/primitives"

export default function VendorNotFound() {
  return (
    <EmptyState icon={<Store />} title="Seller not found" action={<ButtonLink href="/search">Browse all products</ButtonLink>}>
      This seller doesn&apos;t exist or isn&apos;t selling on NexaMart right now.
    </EmptyState>
  )
}
