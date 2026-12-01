import { defineRouteConfig } from "@medusajs/admin-sdk"
import { CheckCircle } from "@medusajs/icons"
import { Badge, Button, Container, Heading, Input, Select, Table, Text, toast } from "@medusajs/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { sdk } from "../../lib/sdk"

type Moderation = {
  id: string
  product_id: string
  status: string
  reason: string | null
  submitted_at: string | null
  product: { title: string; handle: string; thumbnail: string | null; category: string | null; brand: string | null } | null
  vendor: { name: string; code: string } | null
}

type Verification = {
  id: string
  legal_name: string
  gstin: string
  state_code: string
  status: string
  note: string | null
  created_at: string
  customer: { email: string; name: string | null; company_name: string | null } | null
}

type ReviewRow = {
  id: string
  rating: number
  title: string | null
  body: string | null
  author_name: string
  verified_purchase: boolean
  created_at: string
  status: "published" | "hidden"
  product: { title: string; handle: string; thumbnail: string | null } | null
  customer_email: string | null
}

const STATUS_COLOR: Record<string, "green" | "orange" | "red" | "grey" | "blue"> = {
  approved: "green",
  pending: "orange",
  rejected: "red",
  changes_requested: "blue",
  draft: "grey",
  published: "green",
  hidden: "red",
}
const label = (s: string) => s.replace("_", " ")
const date = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-IN") : "—")

/** Product moderation queue, business verification applications and review moderation. */
const ApprovalsPage = () => {
  const queryClient = useQueryClient()
  const [productStatus, setProductStatus] = useState("pending")
  const [verificationStatus, setVerificationStatus] = useState("pending")
  const [reviewStatus, setReviewStatus] = useState("published")
  const [reasons, setReasons] = useState<Record<string, string>>({})

  const products = useQuery({
    queryKey: ["marketplace", "moderation", productStatus],
    queryFn: () => sdk.client.fetch<{ moderation: Moderation[] }>(`/admin/marketplace/products/moderation?status=${productStatus}`),
  })
  const verifications = useQuery({
    queryKey: ["marketplace", "business-verifications", verificationStatus],
    queryFn: () =>
      sdk.client.fetch<{ business_verifications: Verification[] }>(`/admin/marketplace/business-verifications?status=${verificationStatus}`),
  })

  const reviews = useQuery({
    queryKey: ["marketplace", "reviews", reviewStatus],
    queryFn: () => sdk.client.fetch<{ reviews: ReviewRow[] }>(`/admin/marketplace/reviews?status=${reviewStatus}`),
  })

  const onError = (e: Error) => toast.error(e.message)
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["marketplace"] })
  const moderate = useMutation({
    mutationFn: ({ id, decision, reason }: { id: string; decision: string; reason?: string }) =>
      sdk.client.fetch(`/admin/marketplace/products/${id}/moderation`, { method: "POST", body: { decision, reason } }),
    onSuccess: (_, v) => {
      toast.success(v.decision === "approve" ? "Product approved and listed" : v.decision === "reject" ? "Product rejected" : "Changes requested")
      refresh()
    },
    onError,
  })
  const review = useMutation({
    mutationFn: ({ id, decision, note }: { id: string; decision: string; note?: string }) =>
      sdk.client.fetch(`/admin/marketplace/business-verifications/${id}/review`, { method: "POST", body: { decision, note } }),
    onSuccess: (_, v) => {
      toast.success(v.decision === "approve" ? "Business verified" : "Application rejected")
      refresh()
    },
    onError,
  })

  const setReviewVisibility = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "published" | "hidden" }) =>
      sdk.client.fetch(`/admin/marketplace/reviews/${id}`, { method: "POST", body: { status } }),
    onSuccess: (_, v) => {
      toast.success(v.status === "hidden" ? "Review hidden from the storefront" : "Review published again")
      refresh()
    },
    onError,
  })

  const reasonInput = (id: string) => (
    <Input
      size="small"
      placeholder="Reason (needed to reject or request changes)"
      value={reasons[id] ?? ""}
      onChange={(e) => setReasons({ ...reasons, [id]: e.target.value })}
    />
  )
  const statusFilter = (value: string, onChange: (v: string) => void, options: string[]) => (
    <Select size="small" value={value} onValueChange={onChange}>
      <Select.Trigger className="w-48"><Select.Value /></Select.Trigger>
      <Select.Content>
        {options.map((o) => (
          <Select.Item key={o} value={o}>{label(o)}</Select.Item>
        ))}
      </Select.Content>
    </Select>
  )

  return (
    <div className="flex flex-col gap-y-3">
      <Container className="divide-y p-0">
        <div className="flex items-center justify-between px-6 py-4">
          <div>
            <Heading level="h1">Product approvals</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              Vendor products are listed only once approved. Editing the title, category, brand, attributes or images of
              an approved product sends it back here.
            </Text>
          </div>
          {statusFilter(productStatus, setProductStatus, ["pending", "approved", "rejected", "changes_requested", "draft"])}
        </div>
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>Product</Table.HeaderCell>
              <Table.HeaderCell>Vendor</Table.HeaderCell>
              <Table.HeaderCell>Submitted</Table.HeaderCell>
              <Table.HeaderCell>Status</Table.HeaderCell>
              <Table.HeaderCell>Decision</Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {(products.data?.moderation ?? []).map((m) => (
              <Table.Row key={m.id}>
                <Table.Cell>
                  <div className="flex items-center gap-x-3 py-2">
                    {m.product?.thumbnail && <img src={m.product.thumbnail} alt="" className="h-10 w-10 rounded object-cover" />}
                    <div>
                      <Text size="small" weight="plus">{m.product?.title ?? m.product_id}</Text>
                      <Text size="xsmall" className="text-ui-fg-subtle">{[m.product?.category, m.product?.brand].filter(Boolean).join(" · ")}</Text>
                    </div>
                  </div>
                </Table.Cell>
                <Table.Cell>{m.vendor?.name ?? "—"}</Table.Cell>
                <Table.Cell>{date(m.submitted_at)}</Table.Cell>
                <Table.Cell>
                  <Badge size="2xsmall" color={STATUS_COLOR[m.status] ?? "grey"}>{label(m.status)}</Badge>
                  {m.reason && <Text size="xsmall" className="text-ui-fg-subtle">{m.reason}</Text>}
                </Table.Cell>
                <Table.Cell>
                  {m.status === "pending" ? (
                    <div className="flex flex-col gap-y-2 py-2">
                      {reasonInput(m.product_id)}
                      <div className="flex gap-x-2">
                        <Button size="small" isLoading={moderate.isPending} onClick={() => moderate.mutate({ id: m.product_id, decision: "approve" })}>Approve</Button>
                        <Button size="small" variant="secondary" onClick={() => moderate.mutate({ id: m.product_id, decision: "request_changes", reason: reasons[m.product_id] })}>Request changes</Button>
                        <Button size="small" variant="danger" onClick={() => moderate.mutate({ id: m.product_id, decision: "reject", reason: reasons[m.product_id] })}>Reject</Button>
                      </div>
                    </div>
                  ) : (
                    <Text size="xsmall" className="text-ui-fg-subtle">—</Text>
                  )}
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
        {!products.isLoading && !products.data?.moderation.length && (
          <div className="px-6 py-4"><Text size="small" className="text-ui-fg-subtle">Nothing here.</Text></div>
        )}
      </Container>

      <Container className="divide-y p-0">
        <div className="flex items-center justify-between px-6 py-4">
          <div>
            <Heading level="h2">Business verifications</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              Approving adds the customer to "Verified businesses", which unlocks the Business channel and pay by invoice.
              GSTINs are checked for format and checksum only (demo).
            </Text>
          </div>
          {statusFilter(verificationStatus, setVerificationStatus, ["pending", "approved", "rejected"])}
        </div>
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>Business</Table.HeaderCell>
              <Table.HeaderCell>GSTIN</Table.HeaderCell>
              <Table.HeaderCell>Customer</Table.HeaderCell>
              <Table.HeaderCell>Applied</Table.HeaderCell>
              <Table.HeaderCell>Decision</Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {(verifications.data?.business_verifications ?? []).map((v) => (
              <Table.Row key={v.id}>
                <Table.Cell>
                  <Text size="small" weight="plus">{v.legal_name}</Text>
                  <Badge size="2xsmall" color={STATUS_COLOR[v.status] ?? "grey"}>{v.status}</Badge>
                </Table.Cell>
                <Table.Cell className="font-mono text-xs">{v.gstin}</Table.Cell>
                <Table.Cell>
                  <Text size="small">{v.customer?.name ?? "—"}</Text>
                  <Text size="xsmall" className="text-ui-fg-subtle">{v.customer?.email}</Text>
                </Table.Cell>
                <Table.Cell>{date(v.created_at)}</Table.Cell>
                <Table.Cell>
                  {v.status === "pending" ? (
                    <div className="flex flex-col gap-y-2 py-2">
                      {reasonInput(v.id)}
                      <div className="flex gap-x-2">
                        <Button size="small" isLoading={review.isPending} onClick={() => review.mutate({ id: v.id, decision: "approve" })}>Approve</Button>
                        <Button size="small" variant="danger" onClick={() => review.mutate({ id: v.id, decision: "reject", note: reasons[v.id] })}>Reject</Button>
                      </div>
                    </div>
                  ) : (
                    <Text size="xsmall" className="text-ui-fg-subtle">{v.note ?? "—"}</Text>
                  )}
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
        {!verifications.isLoading && !verifications.data?.business_verifications.length && (
          <div className="px-6 py-4"><Text size="small" className="text-ui-fg-subtle">Nothing here.</Text></div>
        )}
      </Container>
      <Container className="divide-y p-0">
        <div className="flex items-center justify-between px-6 py-4">
          <div>
            <Heading level="h2">Product reviews</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              Reviews are published straight away (post-moderation). Hiding one removes it from the product page and from
              the product and seller ratings; restoring it brings it back.
            </Text>
          </div>
          {statusFilter(reviewStatus, setReviewStatus, ["published", "hidden"])}
        </div>
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>Product</Table.HeaderCell>
              <Table.HeaderCell>Review</Table.HeaderCell>
              <Table.HeaderCell>Author</Table.HeaderCell>
              <Table.HeaderCell>Date</Table.HeaderCell>
              <Table.HeaderCell>Action</Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {(reviews.data?.reviews ?? []).map((r) => (
              <Table.Row key={r.id}>
                <Table.Cell>
                  <div className="flex items-center gap-x-3 py-2">
                    {r.product?.thumbnail && <img src={r.product.thumbnail} alt="" className="h-10 w-10 rounded object-cover" />}
                    <Text size="small" weight="plus" className="max-w-48 truncate">{r.product?.title ?? "Deleted product"}</Text>
                  </div>
                </Table.Cell>
                <Table.Cell>
                  <div className="max-w-md py-2">
                    <Text size="small" weight="plus">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)} {r.title ?? ""}</Text>
                    {r.body && <Text size="xsmall" className="text-ui-fg-subtle line-clamp-2">{r.body}</Text>}
                  </div>
                </Table.Cell>
                <Table.Cell>
                  <Text size="small">{r.author_name}{r.verified_purchase ? " · verified" : ""}</Text>
                  <Text size="xsmall" className="text-ui-fg-subtle">{r.customer_email ?? "—"}</Text>
                </Table.Cell>
                <Table.Cell>{date(r.created_at)}</Table.Cell>
                <Table.Cell>
                  <div className="flex items-center gap-x-2">
                    <Badge size="2xsmall" color={STATUS_COLOR[r.status] ?? "grey"}>{r.status}</Badge>
                    {r.status === "published" ? (
                      <Button size="small" variant="secondary" isLoading={setReviewVisibility.isPending && setReviewVisibility.variables?.id === r.id} onClick={() => setReviewVisibility.mutate({ id: r.id, status: "hidden" })}>Hide</Button>
                    ) : (
                      <Button size="small" variant="secondary" isLoading={setReviewVisibility.isPending && setReviewVisibility.variables?.id === r.id} onClick={() => setReviewVisibility.mutate({ id: r.id, status: "published" })}>Restore</Button>
                    )}
                  </div>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
        {reviews.isLoading && <div className="px-6 py-4"><Text size="small" className="text-ui-fg-subtle">Loading…</Text></div>}
        {reviews.isError && <div className="px-6 py-4"><Text size="small" className="text-ui-fg-error">Couldn't load reviews: {(reviews.error as Error).message}</Text></div>}
        {!reviews.isLoading && !reviews.isError && !reviews.data?.reviews.length && (
          <div className="px-6 py-4"><Text size="small" className="text-ui-fg-subtle">Nothing here.</Text></div>
        )}
      </Container>
    </div>
  )
}

export const config = defineRouteConfig({
  label: "Approvals",
  icon: CheckCircle,
})

export default ApprovalsPage
