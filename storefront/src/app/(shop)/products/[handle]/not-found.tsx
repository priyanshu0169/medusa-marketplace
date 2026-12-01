import { SearchX } from "lucide-react"
import { ButtonLink } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/primitives"

/**
 * Same page for an unknown handle, another channel's product and a product nobody can sell,
 * so it doesn't reveal what other channels carry.
 */
export default function ProductNotFound() {
  return (
    <div data-testid="product-not-found">
      <EmptyState icon={<SearchX />} title="We couldn't find that product" action={<ButtonLink href="/search">Browse all products</ButtonLink>}>
        It may have been removed, or it isn&apos;t available in this store.
      </EmptyState>
    </div>
  )
}
