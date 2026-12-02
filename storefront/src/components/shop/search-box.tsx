"use client"

import { History, Loader2, Search, X } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { FormEvent, KeyboardEvent, useEffect, useId, useRef, useState } from "react"
import { imageSources } from "@/lib/media"
import { cn } from "@/lib/cn"
import { money } from "@/lib/money"
import { highlightParts, pushRecentSearch, RECENT_SEARCHES_KEY } from "@/lib/search-url"

type Suggestion = {
  terms: string[]
  products: Array<{ id: string; handle: string; title: string; thumbnail: string | null; price: { min: number; currency_code: string } }>
  categories: Array<{ handle: string; name: string; count: number }>
}
type Item = { key: string; href: string; label: string; kind: "recent" | "term" | "category" | "product"; extra?: string; image?: string | null }

const EMPTY: Suggestion = { terms: [], products: [], categories: [] }

/**
 * Header search with suggestions (combobox pattern). Typing fetches /api/suggest after a short pause; arrow keys move
 * through terms, categories and products; Enter opens the item chosen with the arrow keys, otherwise searches the
 * typed text (hovering with the mouse only highlights).
 */
export function SearchBox({ className, autoFocus = false, onNavigate }: { className?: string; autoFocus?: boolean; onNavigate?: () => void }) {
  const router = useRouter()
  const params = useSearchParams()
  const [q, setQ] = useState(params.get("q") ?? "")
  const [data, setData] = useState<Suggestion>(EMPTY)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(-1)
  const [recent, setRecent] = useState<string[]>([])
  const listId = useId()
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => setQ(params.get("q") ?? ""), [params])

  // Recent searches stay in this browser only; storage can be unavailable (private mode), so failures are ignored.
  useEffect(() => {
    try {
      setRecent(pushRecentSearch(JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) ?? "[]"), ""))
    } catch {
      /* no storage: no recent searches */
    }
  }, [])

  function saveRecent(next: string[]) {
    setRecent(next)
    try {
      if (next.length) localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next))
      else localStorage.removeItem(RECENT_SEARCHES_KEY)
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) {
      setData(EMPTY)
      setLoading(false)
      return
    }
    const ctrl = new AbortController()
    setLoading(true)
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/suggest?q=${encodeURIComponent(term)}`, { signal: ctrl.signal })
        setData(res.ok ? await res.json() : EMPTY)
        setActive(-1)
      } catch {
        /* aborted or offline: keep the previous suggestions */
      } finally {
        if (!ctrl.signal.aborted) setLoading(false)
      }
    }, 180)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [q])

  useEffect(() => {
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener("mousedown", close)
    return () => document.removeEventListener("mousedown", close)
  }, [])

  const typing = q.trim().length >= 2
  const items: Item[] = !typing
    ? recent.map((t) => ({ key: `r:${t}`, href: `/search?q=${encodeURIComponent(t)}`, label: t, kind: "recent" as const }))
    : [
    ...data.terms.slice(0, 5).map((t) => ({ key: `t:${t}`, href: `/search?q=${encodeURIComponent(t)}`, label: t, kind: "term" as const })),
    ...data.categories.slice(0, 4).map((c) => ({ key: `c:${c.handle}`, href: `/c/${c.handle}`, label: c.name, kind: "category" as const, extra: `${c.count}` })),
    ...data.products.slice(0, 5).map((p) => ({
      key: `p:${p.id}`,
      href: `/products/${p.handle}`,
      label: p.title,
      kind: "product" as const,
      extra: money(p.price.min, p.price.currency_code),
      image: p.thumbnail,
    })),
  ]
  const showList = open && (typing || recent.length > 0)

  function go(href: string) {
    const term = new URL(href, "http://x").searchParams.get("q")
    if (href.startsWith("/search") && term) saveRecent(pushRecentSearch(recent, term))
    setOpen(false)
    onNavigate?.()
    router.push(href)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (active >= 0 && items[active]) return go(items[active].href)
    const term = q.trim()
    go(term ? `/search?q=${encodeURIComponent(term)}` : "/search")
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setOpen(true)
      setActive((a) => (items.length ? (a + 1) % items.length : -1))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActive((a) => (items.length ? (a <= 0 ? items.length - 1 : a - 1) : -1))
    } else if (e.key === "Escape") {
      setOpen(false)
      setActive(-1)
    }
  }

  const section = (kind: Item["kind"], title: string) => {
    const list = items.map((item, index) => ({ item, index })).filter((x) => x.item.kind === kind)
    if (!list.length) return null
    return (
      <div role="group" aria-label={title} className="py-1">
        <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{title}</div>
        {list.map(({ item, index }) => (
          <div
            key={item.key}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === active}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => go(item.href)}
            className={cn("flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50", index === active && "bg-brand-50 hover:bg-brand-50")}
            data-testid="suggestion"
          >
            {item.kind === "product" ? (
              item.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img {...imageSources(item.image, "small")} alt="" width={36} height={36} className="size-9 shrink-0 rounded-md bg-slate-100 object-cover" />
              ) : (
                <span className="size-9 shrink-0 rounded-md bg-slate-100" />
              )
            ) : item.kind === "recent" ? (
              <History className="size-4 shrink-0 text-slate-400" aria-hidden />
            ) : (
              <Search className="size-4 shrink-0 text-slate-400" aria-hidden />
            )}
            <span className="min-w-0 flex-1 truncate">
              {item.kind === "recent"
                ? item.label
                : highlightParts(item.label, q).map((part, i) => (part.match ? <strong key={i} className="font-semibold text-slate-900">{part.text}</strong> : <span key={i}>{part.text}</span>))}
            </span>
            {item.extra && <span className="shrink-0 text-xs text-slate-500">{item.extra}</span>}
          </div>
        ))}
      </div>
    )
  }

  return (
    <div ref={box} className={cn("relative", className)}>
      <form role="search" onSubmit={submit} className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <input
          type="search"
          name="q"
          value={q}
          autoFocus={autoFocus}
          autoComplete="off"
          placeholder="Search products, brands and categories"
          aria-label="Search products"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          onChange={(e) => {
            setQ(e.target.value)
            setActive(-1)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
          className="h-11 w-full rounded-full border border-slate-300 bg-white pl-10 pr-20 text-sm shadow-sm placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-200 [&::-webkit-search-cancel-button]:hidden"
          data-testid="search-input"
        />
        <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
          {loading && <Loader2 className="size-4 animate-spin text-slate-400" aria-hidden />}
          {q && (
            <button type="button" onClick={() => setQ("")} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Clear search">
              <X className="size-4" />
            </button>
          )}
          <button type="submit" className="flex h-8 items-center rounded-full bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-800" aria-label="Search">
            <Search className="size-4" />
          </button>
        </div>
      </form>
      {showList && (
        <div id={listId} role="listbox" aria-label="Suggestions" className="absolute inset-x-0 top-full z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lift animate-fade-in">
          {!typing ? (
            <>
              {section("recent", "Recent searches")}
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => saveRecent([])} className="w-full border-t border-slate-100 px-3 py-2.5 text-left text-xs font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-700" data-testid="clear-recent-searches">
                Clear recent searches
              </button>
            </>
          ) : items.length ? (
            <>
              {section("term", "Searches")}
              {section("category", "Categories")}
              {section("product", "Products")}
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => go(`/search?q=${encodeURIComponent(q.trim())}`)} className="w-full border-t border-slate-100 px-3 py-2.5 text-left text-sm font-medium text-brand hover:bg-slate-50">
                See all results for “{q.trim()}”
              </button>
            </>
          ) : (
            <div className="px-3 py-4 text-sm text-slate-500">{loading ? "Searching…" : `Press Enter to search for “${q.trim()}”`}</div>
          )}
        </div>
      )}
    </div>
  )
}
