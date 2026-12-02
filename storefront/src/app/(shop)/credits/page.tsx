import type { Metadata } from "next"
import Link from "next/link"
import { imageSources } from "@/lib/media"
import { allPhotoCredits, PhotoCredit } from "@/lib/photo-credits"

export const metadata: Metadata = { title: "Photo credits · NexaMart" }

const SOURCE: Record<PhotoCredit["source"], string> = { pexels: "Pexels", unsplash: "Unsplash", wikimedia: "Wikimedia Commons" }
const label = (handle: string) => handle.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())

/** Every catalog photo with its source and license (attribution for CC BY / CC BY-SA photos lives here and in captions). */
export default function CreditsPage() {
  const credits = allPhotoCredits()
  const byLeaf = new Map<string, PhotoCredit[]>()
  for (const c of credits) byLeaf.set(c.leaf, [...(byLeaf.get(c.leaf) ?? []), c])
  const counts = credits.reduce<Record<string, number>>((m, c) => ((m[SOURCE[c.source]] = (m[SOURCE[c.source]] ?? 0) + 1), m), {})

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="space-y-3">
        <h1 className="text-3xl font-bold tracking-tight">Photo credits</h1>
        <p className="max-w-3xl text-slate-600">
          NexaMart is a portfolio demo. Its brands, sellers and products are fictional, so product pages use openly licensed
          stock photographs that show each <em>kind</em> of product. They are representative photos, not pictures of the
          exact item. Each photo was downloaded once and is served from this site.
        </p>
        <p className="text-sm text-slate-500">
          {credits.length} photos: {Object.entries(counts).map(([k, v]) => `${v} from ${k}`).join(", ")}. Pexels photos are used under the{" "}
          <a className="text-brand hover:underline" href="https://www.pexels.com/license/" target="_blank" rel="noopener noreferrer">Pexels License</a>;
          Wikimedia Commons photos under the Creative Commons license or public-domain status shown with each.
        </p>
      </header>
      {[...byLeaf].map(([leaf, list]) => (
        <section key={leaf} aria-labelledby={`credits-${leaf}`}>
          <h2 id={`credits-${leaf}`} className="mb-3 text-lg font-semibold">
            <Link href={`/c/${leaf}`} className="hover:text-brand">{label(leaf)}</Link>
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((c) => (
              <li key={c.key} className="flex gap-3 rounded-xl border border-slate-200 bg-white p-2.5 text-xs" data-testid="photo-credit-item">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...imageSources(`${c.key}-480.webp`, "small")} alt="" width={64} height={64} loading="lazy" decoding="async" className="size-16 shrink-0 rounded-lg object-cover" />
                <div className="min-w-0 space-y-0.5">
                  <p className="line-clamp-2 font-medium text-slate-800">{c.subject}</p>
                  <p className="text-slate-500">
                    {c.author ? `${c.author} · ` : ""}
                    <a href={c.page_url} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">{SOURCE[c.source]}</a>
                    {" · "}
                    <a href={c.license_url} target="_blank" rel="noopener noreferrer license" className="hover:underline">{c.license}</a>
                  </p>
                  <p className="text-slate-400">{c.model ? `Shown for: ${c.model}` : "Category photo"}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
