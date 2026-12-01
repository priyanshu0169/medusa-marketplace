"use client"

import { Building2, Heart, LayoutDashboard, MapPin, Package, UserRound } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/cn"

const LINKS = [
  { href: "/account", label: "Overview", icon: LayoutDashboard },
  { href: "/orders", label: "Orders", icon: Package },
  { href: "/wishlist", label: "Wishlist", icon: Heart },
  { href: "/account/profile", label: "Profile", icon: UserRound },
  { href: "/account/addresses", label: "Addresses", icon: MapPin },
  { href: "/account/business", label: "Business account", icon: Building2 },
]

/** Account section navigation: a sidebar on desktop, a scrollable tab row on smaller screens. */
export function AccountNav() {
  const pathname = usePathname()
  return (
    <nav aria-label="Account" className="scrollbar-none -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
      {LINKS.map((l) => {
        const active = l.href === "/account" ? pathname === "/account" : pathname.startsWith(l.href)
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition",
              active ? "bg-brand-50 text-brand-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            )}
          >
            <l.icon className="size-4" aria-hidden /> {l.label}
          </Link>
        )
      })}
    </nav>
  )
}

export function AccountShell({ children, name }: { children: React.ReactNode; name: string | null }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr] lg:gap-8">
      <aside className="space-y-3 lg:sticky lg:top-32 lg:self-start">
        {name && (
          <div className="hidden rounded-xl bg-white p-3 text-sm shadow-card lg:block">
            <span className="text-xs text-slate-500">My account</span>
            <strong className="block truncate">{name}</strong>
          </div>
        )}
        <AccountNav />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  )
}
