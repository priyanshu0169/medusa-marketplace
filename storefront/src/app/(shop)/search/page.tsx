import type { Metadata } from "next"
import { Listing } from "@/components/shop/listing"
import { Breadcrumbs } from "@/components/ui/primitives"
import { SearchResult, searchProducts } from "@/lib/catalog"
import { hrefWith, listingParams, RawParams } from "@/lib/search-url"
import { cardContext } from "@/lib/shop"

type Props = { searchParams: Promise<RawParams> }

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const q = listingParams(await searchParams).get("q")
  return { title: q ? `Results for “${q}”` : "All products" }
}

export default async function SearchPage({ searchParams }: Props) {
  const params = listingParams(await searchParams)
  const q = params.get("q")
  let result: SearchResult | null = null
  try {
    result = await searchProducts(params)
  } catch {
    result = null // rendered as the listing error state, inside the shop layout
  }
  const ctx = await cardContext(hrefWith("/search", params))
  return (
    <div className="space-y-5">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: q ? "Search" : "All products" }]} />
      <Listing
        path="/search"
        params={params}
        result={result}
        ctx={ctx}
        header={<h1 className="text-2xl font-bold sm:text-3xl">{q ? <>Results for “{q}”</> : "All products"}</h1>}
      />
    </div>
  )
}
