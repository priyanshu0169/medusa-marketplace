import { ProductGridSkeleton } from "@/components/shop/product-card"

export default function Loading() {
  return (
    <div className="space-y-6">
      <div className="skeleton h-9 w-40" />
      <ProductGridSkeleton count={5} />
    </div>
  )
}
