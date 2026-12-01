export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading your cart">
      <div className="skeleton h-9 w-56" />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_400px]">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex gap-4">
              <div className="skeleton size-24 rounded-xl" />
              <div className="flex-1 space-y-2"><div className="skeleton h-4 w-2/3" /><div className="skeleton h-3 w-1/3" /><div className="skeleton h-8 w-40" /></div>
            </div>
          ))}
        </div>
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="skeleton h-5 w-1/2" /><div className="skeleton h-4" /><div className="skeleton h-4" /><div className="skeleton h-12" />
        </div>
      </div>
    </div>
  )
}
