import { ListingSkeleton } from "@/components/shop/listing"

export default function Loading() {
  return (
    <div className="space-y-5">
      <div className="skeleton h-4 w-40" />
      <ListingSkeleton />
    </div>
  )
}
