"use client"

import { ChevronDown, ChevronRight, LayoutGrid, Menu, Package, Heart, User, Building2, LogIn, UserPlus, Store } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ReactNode, useEffect, useRef, useState } from "react"
import { cn } from "@/lib/cn"
import { Sheet } from "@/components/ui/sheet"

export type MenuCategory = { handle: string; name: string; count: number; children: MenuCategory[] }

/** Closes on outside click, Escape and navigation. */
function useDisclosure() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const pathname = usePathname()
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    document.addEventListener("mousedown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])
  return { open, setOpen, ref }
}

/** Desktop "All categories" mega menu: root categories on the left, the hovered one's children on the right. */
export function CategoryMenu({ categories }: { categories: MenuCategory[] }) {
  const { open, setOpen, ref } = useDisclosure()
  const [current, setCurrent] = useState(0)
  const root = categories[current]
  if (!categories.length) return null
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        className="flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-100"
        data-testid="category-menu-button"
      >
        <LayoutGrid className="size-4" aria-hidden /> All categories <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-2 flex w-[min(760px,90vw)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lift animate-fade-in" data-testid="category-menu">
          <ul className="w-60 shrink-0 border-r border-slate-100 bg-slate-50 py-2">
            {categories.map((c, i) => (
              <li key={c.handle}>
                <Link
                  href={`/c/${c.handle}`}
                  onMouseEnter={() => setCurrent(i)}
                  onFocus={() => setCurrent(i)}
                  className={cn("flex items-center justify-between px-4 py-2 text-sm", i === current ? "bg-white font-medium text-brand" : "text-slate-700 hover:text-brand")}
                >
                  {c.name}
                  {c.children.length > 0 && <ChevronRight className="size-4 text-slate-400" aria-hidden />}
                </Link>
              </li>
            ))}
          </ul>
          {root && (
            <div className="min-w-0 flex-1 p-5">
              <Link href={`/c/${root.handle}`} className="text-base font-semibold hover:text-brand">
                {root.name} <span className="text-sm font-normal text-slate-500">({root.count})</span>
              </Link>
              <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
                {root.children.map((c) => (
                  <div key={c.handle}>
                    <Link href={`/c/${c.handle}`} className="text-sm font-medium text-slate-800 hover:text-brand">{c.name}</Link>
                    {c.children.length > 0 && (
                      <ul className="mt-1.5 space-y-1">
                        {c.children.slice(0, 6).map((g) => (
                          <li key={g.handle}>
                            <Link href={`/c/${g.handle}`} className="text-sm text-slate-500 hover:text-brand">{g.name}</Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** Account dropdown for a signed-in shopper; the sign-out form is rendered by the server and passed in. */
export function AccountMenu({ name, signOut }: { name: string; signOut: ReactNode }) {
  const { open, setOpen, ref } = useDisclosure()
  const first = name.split(/\s+/)[0]
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        className="flex h-10 items-center gap-2 rounded-lg px-2 text-sm text-slate-700 hover:bg-slate-100"
        data-testid="account-menu-button"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800" aria-hidden>
          {first.slice(0, 1).toUpperCase()}
        </span>
        <span className="hidden flex-col items-start leading-tight xl:flex">
          <span className="text-[11px] text-slate-500">Hello,</span>
          <span className="max-w-32 truncate font-medium">{first}</span>
        </span>
        <ChevronDown className="hidden size-4 xl:block" aria-hidden />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-slate-200 bg-white py-2 shadow-lift animate-fade-in" role="menu">
          <div className="border-b border-slate-100 px-4 pb-2 text-xs text-slate-500">
            Signed in as<br />
            <strong className="text-sm text-slate-900" data-testid="account-menu-name">{name}</strong>
          </div>
          {[
            { href: "/account", label: "My account", icon: User },
            { href: "/orders", label: "My orders", icon: Package },
            { href: "/wishlist", label: "Wishlist", icon: Heart },
            { href: "/account/business", label: "Business account", icon: Building2 },
          ].map((l) => (
            <Link key={l.href} href={l.href} role="menuitem" className="flex items-center gap-3 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
              <l.icon className="size-4 text-slate-400" aria-hidden /> {l.label}
            </Link>
          ))}
          <div className="mt-1 border-t border-slate-100 px-2 pt-2">{signOut}</div>
        </div>
      )}
    </div>
  )
}

/** Mobile and tablet navigation drawer: account links, the channel switch and the category tree. */
export function MobileNav({
  categories,
  signedIn,
  name,
  channelSwitch,
  signOut,
}: {
  categories: MenuCategory[]
  signedIn: boolean
  name: string | null
  channelSwitch: ReactNode
  signOut: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)
  const pathname = usePathname()
  useEffect(() => setOpen(false), [pathname])
  const link = "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-100"
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 lg:hidden" aria-label="Open menu" data-testid="mobile-menu-button">
        <Menu className="size-6" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Menu">
        <div className="space-y-6">
          {signedIn ? (
            <div className="rounded-xl bg-brand-50 p-3 text-sm">
              <span className="text-slate-500">Signed in as</span> <strong className="block text-slate-900">{name}</strong>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Link href="/login" className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 py-2.5 text-sm font-medium"><LogIn className="size-4" /> Sign in</Link>
              <Link href="/register" className="flex items-center justify-center gap-2 rounded-lg bg-brand py-2.5 text-sm font-medium text-white"><UserPlus className="size-4" /> Register</Link>
            </div>
          )}
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Shopping as</div>
            {channelSwitch}
          </div>
          <nav aria-label="Account">
            <Link href="/account" className={link}><User className="size-4 text-slate-400" /> My account</Link>
            <Link href="/orders" className={link}><Package className="size-4 text-slate-400" /> My orders</Link>
            <Link href="/wishlist" className={link}><Heart className="size-4 text-slate-400" /> Wishlist</Link>
            <Link href="/account/business" className={link}><Building2 className="size-4 text-slate-400" /> Business account</Link>
            <Link href="/vendor" className={link}><Store className="size-4 text-slate-400" /> Sell on NexaMart</Link>
          </nav>
          <nav aria-label="Categories">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Categories</div>
            <ul>
              {categories.map((c) => (
                <li key={c.handle}>
                  <div className="flex items-center">
                    <Link href={`/c/${c.handle}`} className="flex-1 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100">{c.name}</Link>
                    {c.children.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setExpanded((e) => (e === c.handle ? null : c.handle))}
                        aria-expanded={expanded === c.handle}
                        aria-label={`Show ${c.name} subcategories`}
                        className="rounded-lg p-2.5 text-slate-500 hover:bg-slate-100"
                      >
                        <ChevronDown className={cn("size-4 transition-transform", expanded === c.handle && "rotate-180")} />
                      </button>
                    )}
                  </div>
                  {expanded === c.handle && (
                    <ul className="mb-2 ml-3 border-l border-slate-200 pl-2">
                      {c.children.map((s) => (
                        <li key={s.handle}>
                          <Link href={`/c/${s.handle}`} className="block rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">{s.name}</Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </nav>
          {signedIn && <div>{signOut}</div>}
        </div>
      </Sheet>
    </>
  )
}
