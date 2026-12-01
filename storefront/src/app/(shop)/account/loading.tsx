export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading your account">
      <div className="skeleton h-9 w-48" />
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="skeleton size-10 rounded-xl" />
          <div className="flex-1 space-y-2"><div className="skeleton h-4 w-1/3" /><div className="skeleton h-3 w-1/2" /></div>
          <div className="skeleton h-6 w-24" />
        </div>
      ))}
    </div>
  )
}
