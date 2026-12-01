import { SearchX } from "lucide-react"
import { ButtonLink } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/primitives"

/** Same page for unknown ids and other customers' orders, so it reveals nothing about either. */
export default function OrderNotFound() {
  return (
    <div data-testid="order-not-found">
      <EmptyState icon={<SearchX />} title="We couldn't find that order" action={<ButtonLink href="/orders">My orders</ButtonLink>}>
        Check the link, or find the order in your order history.
      </EmptyState>
    </div>
  )
}
