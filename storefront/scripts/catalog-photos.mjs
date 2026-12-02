#!/usr/bin/env node
/**
 * Builds the NexaMart catalog photos from the curated source list.
 *
 *   node scripts/catalog-photos.mjs            (from storefront/)
 *
 * Input:  ../catalog-photos/sources.json — one entry per photo: leaf category, model (or null for a category photo),
 *         source page, download URL, license and author. Only Pexels, Unsplash (free license) and Wikimedia Commons
 *         (CC0 / public domain / CC BY / CC BY-SA) are accepted.
 * Output: public/catalog/<leaf>/<key>-{480,1000}.webp      square crops served by the storefront
 *         src/lib/catalog-credits.json                      source and license of every photo (credits page, captions)
 *         ../backend/src/scripts/nexamart/data/catalog-photos.ts     leaf -> model -> photo paths, read by the seed
 * Originals are cached in ../catalog-photos/.cache (git-ignored), so reruns don't download again.
 */
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const here = dirname(fileURLToPath(import.meta.url))
const storefront = resolve(here, "..")
const repo = resolve(storefront, "..")
const SOURCES = join(repo, "catalog-photos", "sources.json")
const CACHE = join(repo, "catalog-photos", ".cache")
const PUBLIC = join(storefront, "public", "catalog")
const CREDITS = join(storefront, "src", "lib", "catalog-credits.json")
const SEED_MAP = join(repo, "backend", "src", "scripts", "nexamart", "data", "catalog-photos.ts")
const UA = "NexaMartCatalogPhotos/1.0 (portfolio demo; self-hosted copies of openly licensed photos)"
const WIDTHS = [1000, 480]
const ALLOWED_LICENSES = [/^Pexels License$/, /^Unsplash License$/, /^CC0/i, /^Public domain$/i, /^CC BY(-SA)? \d(\.\d)?/i]

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")

function validate(e, i) {
  const where = `sources.json[${i}] (${e.leaf}/${e.model ?? "category"})`
  for (const k of ["leaf", "source", "page_url", "download_url", "license", "license_url", "subject"]) {
    if (!e[k]) throw new Error(`${where}: missing ${k}`)
  }
  if (!["pexels", "unsplash", "wikimedia"].includes(e.source)) throw new Error(`${where}: unsupported source ${e.source}`)
  if (!ALLOWED_LICENSES.some((re) => re.test(e.license))) throw new Error(`${where}: license not allowed: ${e.license}`)
  if (e.source === "unsplash" && /plus\.unsplash\.com/.test(e.download_url)) throw new Error(`${where}: Unsplash+ is not free`)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** GET with retries on 429/5xx (honouring Retry-After), so rate-limited sources like Wikimedia are treated politely. */
async function fetchOk(url, init, attempt = 1) {
  if (/wikimedia\.org/.test(url)) await sleep(1500) // stay well under Wikimedia's anonymous rate limits
  const res = await fetch(url, { ...init, headers: { "user-agent": UA, ...(init?.headers ?? {}) }, redirect: "follow" })
  if ((res.status === 429 || res.status >= 500) && attempt < 6) {
    const wait = Math.min(120, Number(res.headers.get("retry-after")) || 10 * attempt) * 1000
    console.warn(`\n  ${res.status}, retrying in ${wait / 1000}s: ${url.slice(0, 90)}`)
    await sleep(wait)
    return fetchOk(url, init, attempt + 1)
  }
  if (!res.ok) throw new Error(`${res.status} for ${url}`)
  return res
}

/** A ~1600 px rendition of the original (enough for a 1000 px crop, without downloading 20 MB originals). */
async function sourceUrl(e) {
  if (e.source === "pexels") return `${e.download_url.split("?")[0]}?auto=compress&cs=tinysrgb&w=1600`
  if (e.source === "unsplash") return `${e.download_url.split("?")[0]}?w=1600&q=85&fm=jpg&fit=max`
  const title = decodeURIComponent(e.page_url.split("/wiki/")[1] ?? "")
  const api = `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url&iiurlwidth=1600&titles=${encodeURIComponent(title)}`
  const data = await (await fetchOk(api)).json()
  const info = Object.values(data.query.pages)[0]?.imageinfo?.[0]
  if (!info) throw new Error(`No Commons file for ${e.page_url}`)
  return info.thumburl ?? info.url
}

async function original(e) {
  mkdirSync(CACHE, { recursive: true })
  const file = join(CACHE, `${createHash("sha1").update(e.download_url).digest("hex").slice(0, 16)}.img`)
  if (existsSync(file)) return readFileSync(file)
  const buf = Buffer.from(await (await fetchOk(await sourceUrl(e))).arrayBuffer())
  writeFileSync(file, buf)
  return buf
}

async function main() {
  const entries = JSON.parse(readFileSync(SOURCES, "utf8"))
  entries.forEach(validate)

  // Keys: <model-slug|category>-<n>, numbered per leaf and model in list order.
  const seen = new Map()
  const credits = []
  const seedMap = {}
  const written = new Set()
  for (const e of entries) {
    const base = e.model ? slug(e.model) : "category"
    const id = `${e.leaf}/${base}`
    const n = (seen.get(id) ?? 0) + 1
    seen.set(id, n)
    const key = `/catalog/${e.leaf}/${base}-${n}`

    const img = sharp(await original(e), { failOn: "error" }).rotate()
    const meta = await img.metadata()
    if (Math.min(meta.width ?? 0, meta.height ?? 0) < 700) console.warn(`  small source (${meta.width}x${meta.height}): ${e.page_url}`)
    const square = await img
      .resize(1000, 1000, { fit: "cover", position: e.position ?? sharp.strategy.attention })
      .toBuffer()
    mkdirSync(join(PUBLIC, e.leaf), { recursive: true })
    for (const w of WIDTHS) {
      const out = join(PUBLIC, e.leaf, `${base}-${n}-${w}.webp`)
      await sharp(square).resize(w, w).webp({ quality: w === 1000 ? 74 : 72, effort: 5 }).toFile(out)
      written.add(out)
    }

    credits.push({
      key,
      leaf: e.leaf,
      model: e.model ?? null,
      subject: e.subject,
      source: e.source,
      page_url: e.page_url,
      license: e.license,
      license_url: e.license_url,
      author: e.author ?? null,
      attribution_required: Boolean(e.attribution_required),
    })
    const leaf = (seedMap[e.leaf] ??= { models: {}, category: [] })
    const path = `${key}-1000.webp`
    if (e.model) (leaf.models[e.model] ??= []).push(path)
    else leaf.category.push(path)
    process.stdout.write(".")
  }

  // Remove files from earlier runs that are no longer in the list.
  if (existsSync(PUBLIC)) {
    for (const leaf of readdirSync(PUBLIC)) {
      for (const f of readdirSync(join(PUBLIC, leaf))) {
        const p = join(PUBLIC, leaf, f)
        if (!written.has(p)) rmSync(p)
      }
    }
  }

  writeFileSync(CREDITS, JSON.stringify(credits, null, 1) + "\n")
  writeFileSync(
    SEED_MAP,
    "// Generated by storefront/scripts/catalog-photos.mjs from catalog-photos/sources.json. Do not edit by hand.\n" +
      "// Paths are served by the storefront (public/catalog); the seed prefixes NEXAMART_MEDIA_BASE_URL.\n" +
      "export type CatalogPhotoLeaf = { models: Record<string, string[]>; category: string[] }\n\n" +
      `export const CATALOG_PHOTOS: Record<string, CatalogPhotoLeaf> = ${JSON.stringify(seedMap, null, 2)}\n`
  )
  console.log(`\n${credits.length} photos -> ${PUBLIC}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
