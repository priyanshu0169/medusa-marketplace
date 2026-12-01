/**
 * Parsing helpers for vendor catalog input (form and CSV). Values stay text: the backend types them against the
 * category's attribute definitions and reports problems per row.
 */

/** "ram_gb = 16" lines → { ram_gb: "16" }. Blank lines are skipped; a line without "=" is an error. */
export function parseSpecLines(text: string): { values: Record<string, string>; errors: string[] } {
  const values: Record<string, string> = {}
  const errors: string[] = []
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim()
    if (!line) continue
    const at = line.indexOf("=")
    if (at <= 0) {
      errors.push(`Line ${i + 1}: use key = value`)
      continue
    }
    const key = line.slice(0, at).trim().toLowerCase()
    const value = line.slice(at + 1).trim()
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(key)) errors.push(`Line ${i + 1}: "${key}" isn't a valid attribute key`)
    else if (key in values) errors.push(`Line ${i + 1}: ${key} appears twice`)
    else values[key] = value
  }
  return { values, errors }
}

/** CSV columns named attr:<key> → attribute values of one row (empty cells are left out). */
export function attributesFromCsv(columns: string[], line: string[]): Record<string, string> {
  const values: Record<string, string> = {}
  columns.forEach((col, i) => {
    if (!col.startsWith("attr:")) return
    const v = (line[i] ?? "").trim()
    if (v) values[col.slice(5).trim()] = v
  })
  return values
}

/** Header problems the vendor can fix: required columns, and the renamed price column (D2). */
export function csvHeaderError(columns: string[]): string | null {
  if (columns.includes("reference_price") && !columns.includes("price")) {
    return "Rename the column reference_price to price: your selling price in ₹, GST included."
  }
  const missing = ["title", "vendor_sku", "price", "stock"].filter((r) => !columns.includes(r))
  return missing.length ? `Missing column(s): ${missing.join(", ")}` : null
}
