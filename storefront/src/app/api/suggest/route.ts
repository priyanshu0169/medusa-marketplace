import { NextRequest, NextResponse } from "next/server"
import { getSuggestions } from "@/lib/catalog"

/**
 * Search suggestions for the header search box. Proxies the backend with the active channel's key (from the shopper's
 * channel cookie), so the browser never calls the backend directly and suggestions respect the channel.
 */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 120)
  if (q.length < 2) return NextResponse.json({ terms: [], products: [], categories: [] })
  try {
    return NextResponse.json(await getSuggestions(q), { headers: { "cache-control": "private, max-age=30" } })
  } catch {
    return NextResponse.json({ terms: [], products: [], categories: [] }, { status: 502 })
  }
}
