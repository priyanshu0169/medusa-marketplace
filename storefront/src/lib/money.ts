/**
 * Formats a price in major units (Medusa stores ₹1,499.00 as 1499). Indian rupees use the en-IN locale, so
 * thousands group the Indian way (₹1,49,999.00); other currencies keep en-US.
 */
export const money = (amount: number | null | undefined, currency = "inr") => {
  const code = (currency || "inr").toUpperCase()
  return new Intl.NumberFormat(code === "INR" ? "en-IN" : "en-US", { style: "currency", currency: code }).format(
    Number(amount ?? 0)
  )
}
