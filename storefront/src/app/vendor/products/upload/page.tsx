import { redirect } from "next/navigation"
import { CsvCatalogUpload } from "@/components/csv-catalog-upload"
import { getVendor } from "@/lib/vendor"
import { uploadCatalog } from "../../actions"

export default async function VendorUploadPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string; error?: string }>
}) {
  const vendor = await getVendor()
  if (!vendor) redirect("/vendor")
  const { welcome, error } = await searchParams

  return (
    <>
      <h1>Upload your catalog</h1>
      {welcome && (
        <div className="notice ok">
          Your vendor account is created and waiting for review. Upload your products now; they go live when the
          marketplace approves you.
        </div>
      )}
      {error && <div className="notice error">Upload failed: {error}</div>}
      <p className="sub">
        One row per product. Columns: <code>title</code>, <code>description</code>, <code>vendor_sku</code>,{" "}
        <code>price</code> (your selling price in the store currency, tax included; rupees on NexaMart), <code>stock</code> (units on hand),{" "}
        <code>consumer</code> (yes to also sell to consumers), and optionally <code>category_handle</code>,{" "}
        <code>brand_slug</code> and one <code>attr:&lt;key&gt;</code> column per specification. Products are listed once
        the marketplace approves them. <a href="/sample-vendor-catalog.csv">Download a sample CSV</a>, or{" "}
        <a href="/sample-vendor-catalog-india.csv">a sample with categories, brands and specifications</a> (needs the NexaMart
        catalog).
      </p>
      <CsvCatalogUpload action={uploadCatalog} />
    </>
  )
}
