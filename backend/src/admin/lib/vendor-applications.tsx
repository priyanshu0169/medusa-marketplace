import { Button, Container, Heading, Input, Table, Text, toast } from "@medusajs/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { money, StatusBadge } from "./marketplace"
import { sdk } from "./sdk"

export type VendorProduct = {
  offer_id: string
  title: string
  vendor_sku: string
  reference_price: number
  buyer_price: number
  in_stock: number | null
  product_status: string
  moderation_status?: string | null
  currency_code?: string | null
  channels: string[]
}

export type ApplicationVendor = {
  id: string
  name: string
  code: string
  status: string
  contact_name: string | null
  email: string | null
  phone: string | null
  description: string | null
  review_note: string | null
  created_at: string
  products: VendorProduct[]
}

/**
 * Vendor onboarding queue: self-registered vendors waiting for review, with
 * the catalog they uploaded. Approve publishes their products.
 */
export const VendorApplications = ({ vendors }: { vendors: ApplicationVendor[] }) => {
  const queryClient = useQueryClient()
  const [notes, setNotes] = useState<Record<string, string>>({})

  const review = useMutation({
    mutationFn: ({ id, decision, note }: { id: string; decision: "approve" | "reject"; note?: string }) =>
      sdk.client.fetch<{ status: string; product_ids: string[] }>(`/admin/marketplace/vendors/${id}/review`, {
        method: "POST",
        body: { decision, note },
      }),
    onSuccess: (data) => {
      toast.success(
        data.status === "active"
          ? `Vendor approved; ${data.product_ids.length} product(s) published`
          : "Vendor rejected; products stay hidden"
      )
      queryClient.invalidateQueries({ queryKey: ["marketplace"] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">Vendor applications</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          Vendors who registered in the storefront vendor portal. Their products stay hidden until you approve them.
        </Text>
      </div>
      {vendors.length === 0 && (
        <Text size="small" className="px-6 py-4 text-ui-fg-subtle">No applications waiting for review.</Text>
      )}
      {vendors.map((v) => (
        <div key={v.id} className="flex flex-col gap-3 px-6 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <Text size="small" weight="plus">{v.name} <StatusBadge status={v.status === "onboarding" ? "pending_review" : v.status} /></Text>
              <Text size="xsmall" className="text-ui-fg-subtle">
                {v.contact_name} · {v.email}{v.phone ? ` · ${v.phone}` : ""} · applied {new Date(v.created_at).toLocaleString()}
              </Text>
              {v.description && <Text size="xsmall" className="max-w-[640px] text-ui-fg-subtle">{v.description}</Text>}
              {v.review_note && <Text size="xsmall">Last review note: {v.review_note}</Text>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                size="small"
                placeholder="Reason (required to reject)"
                value={notes[v.id] ?? ""}
                onChange={(e) => setNotes((n) => ({ ...n, [v.id]: e.target.value }))}
                className="w-[240px]"
              />
              <Button
                size="small"
                variant="secondary"
                isLoading={review.isPending}
                onClick={() => review.mutate({ id: v.id, decision: "reject", note: notes[v.id] })}
              >
                Reject
              </Button>
              <Button
                size="small"
                isLoading={review.isPending}
                onClick={() => review.mutate({ id: v.id, decision: "approve", note: notes[v.id] })}
              >
                Approve vendor
              </Button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.HeaderCell>Product</Table.HeaderCell>
                  <Table.HeaderCell>Vendor SKU</Table.HeaderCell>
                  <Table.HeaderCell className="text-right">Reference</Table.HeaderCell>
                  <Table.HeaderCell className="text-right">Buyer price</Table.HeaderCell>
                  <Table.HeaderCell className="text-right">Stock</Table.HeaderCell>
                  <Table.HeaderCell>Channels</Table.HeaderCell>
                  <Table.HeaderCell>Product status</Table.HeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {v.products.map((p) => (
                  <Table.Row key={p.offer_id}>
                    <Table.Cell>{p.title}</Table.Cell>
                    <Table.Cell className="font-mono text-xs">{p.vendor_sku}</Table.Cell>
                    <Table.Cell className="text-right">{money(p.reference_price, p.currency_code ?? "usd")}</Table.Cell>
                    <Table.Cell className="text-right">{money(p.buyer_price, p.currency_code ?? "usd")}</Table.Cell>
                    <Table.Cell className="text-right">{p.in_stock ?? "—"}</Table.Cell>
                    <Table.Cell>{p.channels.join(", ")}</Table.Cell>
                    <Table.Cell><StatusBadge status={p.product_status} /></Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
            {v.products.length === 0 && (
              <Text size="xsmall" className="py-2 text-ui-fg-subtle">No products uploaded yet.</Text>
            )}
          </div>
        </div>
      ))}
    </Container>
  )
}
