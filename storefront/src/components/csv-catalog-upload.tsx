"use client"

import { ChangeEvent, useState } from "react"
import { attributesFromCsv, csvHeaderError } from "@/lib/catalog-input"
import { SubmitButton } from "./submit-button"

type Row = {
  title: string
  description: string
  vendor_sku: string
  /** Selling price in ₹, GST included (D2: no markup). */
  price: number
  stock: number
  consumer: boolean
  category_handle?: string
  brand_slug?: string
  attributes?: Record<string, string>
}
type Parsed = { row: Row; errors: string[] }

/** Minimal RFC 4180 parser: commas, quoted fields, doubled quotes, CRLF. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let field = ""
  let row: string[] = []
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ",") { row.push(field); field = "" }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++
      row.push(field); rows.push(row); row = []; field = ""
    } else field += c
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row) }
  return rows.filter((r) => r.some((v) => v.trim() !== ""))
}

function toRows(text: string): { parsed: Parsed[]; headerError: string | null } {
  const [header, ...lines] = parseCsv(text.replace(/^﻿/, ""))
  if (!header) return { parsed: [], headerError: "The file is empty." }
  const cols = header.map((h) => h.trim().toLowerCase())
  const headerError = csvHeaderError(cols)
  if (headerError) return { parsed: [], headerError }
  const get = (line: string[], name: string) => (cols.includes(name) ? (line[cols.indexOf(name)] ?? "").trim() : "")

  const seen = new Set<string>()
  const parsed = lines.map((line) => {
    const errors: string[] = []
    const price = Number(get(line, "price"))
    const stock = Number(get(line, "stock"))
    const sku = get(line, "vendor_sku")
    const attributes = attributesFromCsv(cols, line)
    const row: Row = {
      title: get(line, "title"),
      description: get(line, "description"),
      vendor_sku: sku,
      price,
      stock,
      consumer: ["yes", "true", "1", "y"].includes(get(line, "consumer").toLowerCase()),
      ...(get(line, "category_handle") ? { category_handle: get(line, "category_handle") } : {}),
      ...(get(line, "brand_slug") ? { brand_slug: get(line, "brand_slug") } : {}),
      ...(Object.keys(attributes).length ? { attributes } : {}),
    }
    if (row.title.length < 2) errors.push("name too short")
    if (!/^[A-Za-z0-9._-]+$/.test(sku)) errors.push("SKU: letters, digits, . _ - only")
    if (seen.has(sku.toUpperCase())) errors.push("duplicate SKU in file")
    seen.add(sku.toUpperCase())
    if (!(price > 0)) errors.push("price must be above 0")
    if (!Number.isInteger(stock) || stock < 0) errors.push("stock must be a whole number ≥ 0")
    return { row, errors }
  })
  return { parsed, headerError: parsed.length > 200 ? "At most 200 rows per upload." : null }
}

export function CsvCatalogUpload({ action }: { action: (formData: FormData) => void | Promise<void> }) {
  const [fileName, setFileName] = useState<string | null>(null)
  const [parsed, setParsed] = useState<Parsed[]>([])
  const [headerError, setHeaderError] = useState<string | null>(null)

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    const result = toRows(await file.text())
    setParsed(result.parsed)
    setHeaderError(result.headerError)
  }

  const errorCount = parsed.filter((p) => p.errors.length).length
  const ready = parsed.length > 0 && errorCount === 0 && !headerError

  return (
    <div className="panel">
      <label className="field">
        Choose a CSV file
        <input type="file" accept=".csv,text/csv" onChange={onFile} data-testid="csv-input" />
      </label>
      {headerError && <div className="notice error" style={{ marginTop: 10 }}>{headerError}</div>}

      {parsed.length > 0 && (
        <>
          <p className="hint" style={{ margin: "12px 0 6px" }}>
            {fileName}: {parsed.length} row(s){errorCount ? `, ${errorCount} with problems. Fix them in the file and choose it again.` : ", all valid."}
          </p>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>SKU</th>
                  <th className="num">Price (₹)</th>
                  <th className="num">Stock</th>
                  <th>Category</th>
                  <th>B2C</th>
                  <th>Check</th>
                </tr>
              </thead>
              <tbody>
                {parsed.map((p, i) => (
                  <tr key={i} className={p.errors.length ? "row-error" : ""}>
                    <td>{p.row.title}</td>
                    <td className="mono">{p.row.vendor_sku}</td>
                    <td className="num">{Number.isFinite(p.row.price) ? p.row.price.toFixed(2) : "?"}</td>
                    <td className="num">{Number.isFinite(p.row.stock) ? p.row.stock : "?"}</td>
                    <td className="mono">{p.row.category_handle ?? "—"}</td>
                    <td>{p.row.consumer ? "yes" : "no"}</td>
                    <td className={p.errors.length ? "short" : "ok-text"}>{p.errors.length ? p.errors.join("; ") : "OK"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">Category, brand and specifications are checked by the marketplace when you upload.</p>
        </>
      )}

      <form action={action} style={{ marginTop: 14 }}>
        <input type="hidden" name="rows" value={JSON.stringify(parsed.map((p) => p.row))} />
        <SubmitButton className="btn big" disabled={!ready} pendingText="Uploading…">
          {ready ? `Upload ${parsed.length} product${parsed.length === 1 ? "" : "s"}` : "Choose a valid CSV to upload"}
        </SubmitButton>
      </form>
    </div>
  )
}
