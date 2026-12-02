import assert from "node:assert/strict"
import { test } from "node:test"
import { catalogPhotoKey, imageSources } from "./media.ts"

test("catalog photo URLs resolve to the storefront's own files, whatever origin the seed used", () => {
  assert.equal(catalogPhotoKey("http://localhost:8000/catalog/laptops/probook-15-1-1000.webp"), "/catalog/laptops/probook-15-1")
  assert.equal(catalogPhotoKey("https://medusa-marketplace-storefront.vercel.app/catalog/sarees/category-2-480.webp"), "/catalog/sarees/category-2")
  assert.equal(catalogPhotoKey("/catalog/tea/masala-chai-1-1000.webp"), "/catalog/tea/masala-chai-1")
  assert.equal(catalogPhotoKey("http://localhost:9100/static/nx-img-abc.svg"), null)
  assert.equal(catalogPhotoKey("https://evil.example/catalog/../x-1000.webp"), null)
  assert.equal(catalogPhotoKey(null), null)
})

test("imageSources picks the small file for thumbnails and both widths for large images", () => {
  const url = "http://localhost:8000/catalog/laptops/probook-15-1-1000.webp"
  assert.deepEqual(imageSources(url, "small"), { src: "/catalog/laptops/probook-15-1-480.webp" })
  assert.deepEqual(imageSources(url, "large"), {
    src: "/catalog/laptops/probook-15-1-1000.webp",
    srcSet: "/catalog/laptops/probook-15-1-480.webp 480w, /catalog/laptops/probook-15-1-1000.webp 1000w",
  })
  assert.deepEqual(imageSources("http://localhost:9100/static/a.svg", "large"), { src: "http://localhost:9100/static/a.svg" })
})
