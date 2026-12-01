/** Shown instantly while a product page loads on the server. */
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-4 w-64" />
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="skeleton aspect-square rounded-2xl" />
        <div className="space-y-4">
          <div className="skeleton h-4 w-24" />
          <div className="skeleton h-9 w-4/5" />
          <div className="skeleton h-4 w-40" />
          <div className="skeleton h-10 w-48" />
          <div className="flex gap-2"><div className="skeleton h-10 w-20" /><div className="skeleton h-10 w-20" /><div className="skeleton h-10 w-20" /></div>
          <div className="skeleton h-12 w-full" />
          <div className="skeleton h-28 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  )
}
