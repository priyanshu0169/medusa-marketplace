import { BadgeCheck, Info, MessageSquareText } from "lucide-react"
import Link from "next/link"
import { Pagination, RatingStars } from "@/components/ui/primitives"
import { ReviewPage, ReviewSort } from "@/lib/catalog"
import { cn } from "@/lib/cn"
import { ReviewForm } from "./review-form"

const SORTS: Array<{ value: ReviewSort; label: string }> = [
  { value: "newest", label: "Newest" },
  { value: "highest", label: "Highest rated" },
  { value: "lowest", label: "Lowest rated" },
]

/** Reviews on the product page: summary with distribution, the shopper's own review or form, and the list. */
export function Reviews({ handle, data, sort, signedIn, href }: { handle: string; data: ReviewPage; sort: ReviewSort; signedIn: boolean; href: (sort: ReviewSort, page: number) => string }) {
  const { summary } = data
  return (
    <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-32" data-testid="reviews">
      <h2 id="reviews-title" className="text-xl font-semibold sm:text-2xl">Ratings &amp; reviews</h2>
      <div className="mt-5 grid gap-8 lg:grid-cols-[320px_1fr]">
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="review-summary">
            {summary.count ? (
              <>
                <div className="flex items-end gap-3">
                  <span className="text-4xl font-bold">{(summary.average ?? 0).toFixed(1)}</span>
                  <div className="pb-1">
                    <RatingStars value={summary.average ?? 0} size={18} />
                    <p className="text-sm text-slate-500">{summary.count} {summary.count === 1 ? "review" : "reviews"}</p>
                  </div>
                </div>
                <ul className="mt-4 space-y-1.5">
                  {(["5", "4", "3", "2", "1"] as const).map((star) => {
                    const n = summary.distribution[star] ?? 0
                    const pct = summary.count ? Math.round((n / summary.count) * 100) : 0
                    return (
                      <li key={star} className="flex items-center gap-2 text-sm">
                        <span className="w-8 text-slate-600">{star}★</span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <span className="block h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                        </span>
                        <span className="w-10 text-right text-xs text-slate-500">{pct}%</span>
                      </li>
                    )
                  })}
                </ul>
                {(summary.demo_count ?? 0) > 0 && (
                  <p className="mt-4 flex items-start gap-1.5 border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500" data-testid="demo-review-note">
                    <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    {summary.demo_count === summary.count
                      ? "These ratings come from demo reviews seeded for this portfolio project, not from real shoppers."
                      : `${summary.demo_count} of these reviews are demo data seeded for this portfolio project.`}
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-slate-600">No reviews yet. Be the first to share what you think.</p>
            )}
          </div>
          <ReviewForm handle={handle} mine={data.mine} signedIn={signedIn} />
        </div>
        <div>
          {data.reviews.length > 0 ? (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-slate-500">Sort:</span>
                {SORTS.map((s) => (
                  <Link key={s.value} href={href(s.value, 1)} scroll={false} className={cn("rounded-full px-3 py-1", s.value === sort ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200")}>
                    {s.label}
                  </Link>
                ))}
              </div>
              <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
                {data.reviews.map((r) => (
                  <li key={r.id} className="p-5" data-testid="review">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <RatingStars value={r.rating} />
                      {r.title && <strong className="text-sm text-slate-900">{r.title}</strong>}
                    </div>
                    {r.body && <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">{r.body}</p>}
                    <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">{r.author_name}</span>
                      <time dateTime={r.created_at}>{new Date(r.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</time>
                      {r.demo && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-500" title="Sample review seeded for this portfolio demo, not written by a real shopper" data-testid="demo-review-tag">
                          Demo review
                        </span>
                      )}
                      {r.verified_purchase && !r.demo && (
                        <span className="inline-flex items-center gap-1 text-emerald-700"><BadgeCheck className="size-3.5" aria-hidden /> Verified purchase</span>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="mt-4">
                <Pagination page={data.page} pages={data.pages} href={(n) => href(sort, n)} />
              </div>
            </>
          ) : (
            <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              <MessageSquareText className="size-8 text-slate-300" aria-hidden />
              No reviews to show yet.
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
