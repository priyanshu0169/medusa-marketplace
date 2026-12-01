import { ListingSkeleton } from "@/components/shop/listing"

export default function Loading() {
  return (
    <div className="space-y-6">
      <div className="skeleton h-4 w-48" />
      <div className="skeleton h-48 rounded-3xl" />
      <ListingSkeleton />
    </div>
  )
}
