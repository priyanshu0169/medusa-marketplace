"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ReactNode } from "react"

/** Header link that marks itself as the current page. */
export function NavLink({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  const pathname = usePathname()
  const active = href === "/" ? pathname === "/" : pathname.startsWith(href)
  return (
    <Link href={href} className={`${className} ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}>
      {children}
    </Link>
  )
}
