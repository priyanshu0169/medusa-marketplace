"use client"

import { Loader2, PenLine, Star, Trash2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { FormEvent, useState, useTransition } from "react"
import { deleteReviewAction, saveReviewAction } from "@/app/shop-actions"
import { Button } from "@/components/ui/button"
import { Field, inputClass } from "@/components/ui/primitives"
import { cn } from "@/lib/cn"
import { toast } from "@/lib/ui-store"

type Mine = { rating: number; title: string | null; body: string | null; status: "published" | "hidden" } | null

const WORDS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"]

/** Write, edit or delete the shopper's review. One review per shopper and product. */
export function ReviewForm({ handle, mine, signedIn }: { handle: string; mine: Mine; signedIn: boolean }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [rating, setRating] = useState(mine?.rating ?? 0)
  const [hover, setHover] = useState(0)
  const [title, setTitle] = useState(mine?.title ?? "")
  const [body, setBody] = useState(mine?.body ?? "")
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  if (!signedIn) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-sm">
        <p className="font-medium text-slate-900">Share your thoughts</p>
        <p className="mt-1 text-slate-600">Sign in to rate and review this product.</p>
        <Button variant="secondary" className="mt-3" onClick={() => router.push(`/login?returnTo=${encodeURIComponent(`/products/${handle}#reviews`)}&reason=review`)}>
          <PenLine aria-hidden /> Write a review
        </Button>
      </div>
    )
  }

  if (mine && !editing) {
    return (
      <div className="rounded-2xl border border-brand-200 bg-brand-50 p-5 text-sm" data-testid="my-review">
        <p className="font-medium text-slate-900">You rated this product {mine.rating} out of 5.</p>
        {mine.status === "hidden" && <p className="mt-1 text-amber-800">Your review is hidden by our moderators and isn&apos;t shown to other shoppers.</p>}
        <div className="mt-3 flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setEditing(true)}><PenLine aria-hidden /> Edit review</Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => {
              if (!window.confirm("Delete your review?")) return
              start(async () => {
                const r = await deleteReviewAction(handle)
                if (r.ok) {
                  toast.success("Review deleted")
                  setRating(0); setTitle(""); setBody("")
                  router.refresh()
                } else toast.error("Couldn't delete the review", r.error)
              })
            }}
          >
            <Trash2 aria-hidden /> Delete
          </Button>
        </div>
      </div>
    )
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!rating) return setError("Choose a star rating")
    setError(null)
    start(async () => {
      const r = await saveReviewAction(handle, { rating, title, body }, Boolean(mine))
      if (r.ok) {
        toast.success(mine ? "Review updated" : "Thanks for your review", "It's now visible on this page.")
        setEditing(false)
        router.refresh()
      } else if (r.signIn) {
        router.push(`/login?returnTo=${encodeURIComponent(`/products/${handle}#reviews`)}`)
      } else {
        setError(r.error)
        toast.error("Couldn't save your review", r.error)
      }
    })
  }

  const shown = hover || rating
  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5" data-testid="review-form" noValidate>
      <h3 className="text-base font-semibold">{mine ? "Edit your review" : "Write a review"}</h3>
      <div>
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Your rating" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} star${n > 1 ? "s" : ""}`}
              onClick={() => setRating(n)}
              onMouseEnter={() => setHover(n)}
              className="rounded p-0.5"
              data-testid="rating-star"
            >
              <Star className={cn("size-7 transition", n <= shown ? "fill-amber-400 text-amber-400" : "text-slate-300")} strokeWidth={1.5} />
            </button>
          ))}
          <span className="ml-2 text-sm text-slate-600">{WORDS[shown]}</span>
        </div>
      </div>
      <Field label="Title (optional)">
        <input className={inputClass} name="title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Sum it up in a few words" />
      </Field>
      <Field label="Review (optional)" hint={`${body.length}/2000`}>
        <textarea className={cn(inputClass, "h-28 py-2")} name="body" value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} placeholder="What did you like or dislike? How did you use it?" />
      </Field>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />} {mine ? "Save changes" : "Submit review"}
        </Button>
        {mine && <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
      </div>
    </form>
  )
}
