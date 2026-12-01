"use client"

import { ChevronLeft, ChevronRight } from "lucide-react"
import { KeyboardEvent, useState } from "react"
import { cn } from "@/lib/cn"

/** Product image gallery: main image, previous/next, thumbnails, arrow keys and swipe. */
export function Gallery({ images, title }: { images: string[]; title: string }) {
  const [index, setIndex] = useState(0)
  const [touchX, setTouchX] = useState<number | null>(null)
  const count = images.length
  const go = (i: number) => setIndex((i + count) % count)

  if (!count) {
    return (
      <div className="flex aspect-square items-center justify-center rounded-2xl bg-gradient-to-br from-brand-100 to-brand-200 text-6xl font-bold text-brand-800" role="img" aria-label={title}>
        {title.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}
      </div>
    )
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") go(index + 1)
    if (e.key === "ArrowLeft") go(index - 1)
  }

  return (
    <div className="flex flex-col-reverse gap-3 md:flex-row" data-testid="gallery">
      {count > 1 && (
        <div className="scrollbar-none flex gap-2 overflow-x-auto md:w-20 md:flex-col" role="tablist" aria-label="Product images">
          {images.map((src, i) => (
            <button
              key={src}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Image ${i + 1} of ${count}`}
              onClick={() => setIndex(i)}
              className={cn("size-16 shrink-0 overflow-hidden rounded-lg border-2 bg-slate-100 md:size-20", i === index ? "border-brand" : "border-transparent opacity-70 hover:opacity-100")}
              data-testid="gallery-thumb"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" width={80} height={80} loading="lazy" decoding="async" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
      <div
        className="group relative aspect-square w-full min-w-0 overflow-hidden md:flex-1 md:self-start rounded-2xl border border-slate-200 bg-slate-100"
        tabIndex={count > 1 ? 0 : undefined}
        onKeyDown={onKey}
        onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX === null) return
          const dx = e.changedTouches[0].clientX - touchX
          if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1))
          setTouchX(null)
        }}
        aria-roledescription="carousel"
        aria-label={`${title} images`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={images[index]}
          src={images[index]}
          alt={`${title}, image ${index + 1} of ${count}`}
          width={800}
          height={800}
          fetchPriority={index === 0 ? "high" : "auto"}
          decoding="async"
          className="absolute inset-0 size-full object-cover animate-fade-in"
          data-testid="gallery-main"
        />
        {count > 1 && (
          <>
            <button type="button" onClick={() => go(index - 1)} aria-label="Previous image" className="absolute left-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-card transition hover:bg-white sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100">
              <ChevronLeft className="size-5" />
            </button>
            <button type="button" onClick={() => go(index + 1)} aria-label="Next image" className="absolute right-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-card transition hover:bg-white sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100" data-testid="gallery-next">
              <ChevronRight className="size-5" />
            </button>
            <span className="absolute bottom-3 right-3 rounded-full bg-slate-900/70 px-2.5 py-1 text-xs font-medium text-white">{index + 1} / {count}</span>
          </>
        )}
      </div>
    </div>
  )
}
