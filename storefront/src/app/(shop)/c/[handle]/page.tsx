import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Listing } from "@/components/shop/listing"
import { Breadcrumbs } from "@/components/ui/primitives"
import { findCategory, getCategories, SearchResult, searchProducts } from "@/lib/catalog"
import { hrefWith, listingParams, RawParams } from "@/lib/search-url"
import { cardContext } from "@/lib/shop"

type Props = { params: Promise<{ handle: string }>; searchParams: Promise<RawParams> }

async function load(handle: string) {
  return findCategory(await getCategories(), handle)
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await load((await params).handle).catch(() => null)
  return { title: found ? found.node.name : "Category not found" }
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { handle } = await params
  const found = await load(handle)
  if (!found) notFound()
  const { node, path } = found

  const urlParams = listingParams(await searchParams)
  urlParams.delete("category") // the category is the page itself
  const apiParams = new URLSearchParams(urlParams)
  apiParams.set("category", handle)
  let result: SearchResult | null = null
  try {
    result = await searchProducts(apiParams)
  } catch {
    result = null
  }
  const base = `/c/${handle}`
  const ctx = await cardContext(hrefWith(base, urlParams))

  return (
    <div className="space-y-5">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          ...path.slice(0, -1).map((c) => ({ label: c.name, href: `/c/${c.handle}` })),
          { label: node.name },
        ]}
      />
      <Listing
        path={base}
        params={urlParams}
        result={result}
        ctx={ctx}
        hide={["category"]}
        header={
          <div className="space-y-4">
            <h1 className="text-2xl font-bold sm:text-3xl">{node.name}</h1>
            {node.children.length > 0 && (
              <nav aria-label="Subcategories" className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
                {node.children.map((c) => (
                  <Link key={c.handle} href={`/c/${c.handle}`} className="shrink-0 rounded-full border border-slate-300 bg-white px-4 py-1.5 text-sm text-slate-700 shadow-sm hover:border-brand hover:text-brand" data-testid="subcategory">
                    {c.name} <span className="text-slate-400">{c.product_count}</span>
                  </Link>
                ))}
              </nav>
            )}
          </div>
        }
      />
    </div>
  )
}
