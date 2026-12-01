import { ProductGridSkeleton } from "@/components/shop/product-card"

/** Shown instantly while a shop page loads on the server. */
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-48 rounded-3xl sm:h-72" />
      <div className="skeleton h-7 w-48" />
      <ProductGridSkeleton count={10} />
    </div>
  )
}
