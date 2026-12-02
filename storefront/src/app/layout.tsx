import type { Metadata } from "next"
import { ReactNode } from "react"
import "./globals.css"

export const metadata: Metadata = { title: "Marketplace PoC" }

/** Shared shell; the buyer shop and the vendor portal each add their own header. */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="demo-banner">
          Portfolio demo · fictional brands and sellers · demo reviews · simulated payments (no money moves)
        </div>
        {children}
      </body>
    </html>
  )
}
