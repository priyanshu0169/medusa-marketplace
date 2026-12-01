import { Badge, Button, Table, Text, toast } from "@medusajs/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { sdk } from "./sdk"

export type SuborderView = {
  id: string
  reference: string
  status: "pending" | "accepted" | "rejected" | "needs_review"
  status_message: string | null
  external_order_id: string | null
  subtotal: number
  vendor_payout: number
  marketplace_fee: number
  idempotency_key: string
  vendor: { id: string; code: string; name: string; integration_type: string; adapter_type: string }
  items: Array<{ product_title: string; vendor_sku: string; quantity: number; unit_price: number; line_total: number }>
  submissions: Array<{
    attempt: number
    action: string
    outcome: string
    external_order_id: string | null
    message: string | null
    request_payload: unknown
    created_at: string
  }>
}

export type OrderView = {
  order: { id: string; display_id: number; email: string; created_at: string; currency_code: string; total: number; item_total: number; payment: { provider_id: string | null; status: string | null } }
  marketplace: { routing_status: string; channel: string | null; tenant_slug: string | null; buyer_total: number; vendor_payout_total: number; marketplace_fee_total: number } | null
  reconciliation: { item_total: number; vendor_payouts: number; marketplace_fees: number; reconciles: boolean }
  suborders: SuborderView[]
}

export const money = (amount: number, currency = "usd") =>
  new Intl.NumberFormat(currency.toLowerCase() === "inr" ? "en-IN" : "en-US", { style: "currency", currency: currency.toUpperCase() }).format(amount)

const STATUS_COLOR: Record<string, "green" | "red" | "orange" | "grey" | "blue" | "purple"> = {
  accepted: "green",
  routed: "green",
  active: "green",
  rejected: "red",
  failed: "red",
  suspended: "red",
  needs_review: "orange",
  partially_failed: "orange",
  pending: "grey",
  onboarding: "blue",
  pending_review: "blue",
  awaiting_vendors: "blue",
  published: "green",
  draft: "grey",
}

export const StatusBadge = ({ status }: { status: string }) => (
  <Badge size="2xsmall" color={STATUS_COLOR[status] ?? "grey"} className="whitespace-nowrap">
    {status.replace("_", " ")}
  </Badge>
)

export const useRetrySuborder = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      sdk.client.fetch<{ status: string }>(`/admin/marketplace/suborders/${id}/retry`, { method: "POST" }),
    onSuccess: (data) => {
      toast.success(`Retry complete: suborder is ${data.status}`)
      queryClient.invalidateQueries({ queryKey: ["marketplace"] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
}

/** `compact` merges columns for narrow containers such as the order-page widget. */
export const SubordersTable = ({ order, compact = false }: { order: OrderView; compact?: boolean }) => {
  const retry = useRetrySuborder()
  return (
    // scroll horizontally rather than overflow if the container is still too narrow
    <div className="overflow-x-auto">
    <Table>
      <Table.Header>
        <Table.Row>
          <Table.HeaderCell>{compact ? "Suborder / vendor" : "Suborder"}</Table.HeaderCell>
          {!compact && <Table.HeaderCell>Vendor / adapter</Table.HeaderCell>}
          <Table.HeaderCell>Status</Table.HeaderCell>
          <Table.HeaderCell>Vendor order ID</Table.HeaderCell>
          {compact ? (
            <Table.HeaderCell className="text-right">Subtotal (payout / fee)</Table.HeaderCell>
          ) : (
            <>
              <Table.HeaderCell className="text-right">Subtotal</Table.HeaderCell>
              <Table.HeaderCell className="text-right">Vendor payout</Table.HeaderCell>
              <Table.HeaderCell className="text-right">Marketplace fee</Table.HeaderCell>
            </>
          )}
          <Table.HeaderCell>Attempts</Table.HeaderCell>
          <Table.HeaderCell />
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {order.suborders.map((s) => (
          <Table.Row key={s.id} className="[&_td]:align-top">
            <Table.Cell>
              <Text size="small" weight="plus" className="whitespace-nowrap">{s.reference}</Text>
              <Text size="xsmall" className="text-ui-fg-subtle">
                {s.items.map((i) => `${i.quantity}× ${i.vendor_sku}`).join(", ")}
              </Text>
              {compact && (
                <Text size="xsmall" className="text-ui-fg-subtle">
                  {s.vendor.name} · <span className="font-mono">{s.vendor.adapter_type}</span>
                </Text>
              )}
            </Table.Cell>
            {!compact && (
              <Table.Cell>
                <Text size="small">{s.vendor.name}</Text>
                <Text size="xsmall" className="text-ui-fg-subtle font-mono">{s.vendor.adapter_type}</Text>
              </Table.Cell>
            )}
            <Table.Cell>
              <StatusBadge status={s.status} />
              {s.status_message && (
                <Text size="xsmall" className="text-ui-fg-subtle max-w-[260px] whitespace-normal">{s.status_message}</Text>
              )}
            </Table.Cell>
            <Table.Cell className="font-mono text-xs">{s.external_order_id ?? "—"}</Table.Cell>
            {compact ? (
              <Table.Cell className="text-right">
                <Text size="small">{money(s.subtotal)}</Text>
                <Text size="xsmall" className="text-ui-fg-subtle whitespace-nowrap">
                  {money(s.vendor_payout)} / {money(s.marketplace_fee)}
                </Text>
              </Table.Cell>
            ) : (
              <>
                <Table.Cell className="text-right">{money(s.subtotal)}</Table.Cell>
                <Table.Cell className="text-right">{money(s.vendor_payout)}</Table.Cell>
                <Table.Cell className="text-right">{money(s.marketplace_fee)}</Table.Cell>
              </>
            )}
            <Table.Cell>
              <details>
                <summary className="cursor-pointer text-xs">{s.submissions.length} logged</summary>
                <div className="mt-2 flex max-w-[420px] flex-col gap-2 whitespace-normal">
                  <Text size="xsmall" className="font-mono">key: {s.idempotency_key}</Text>
                  {s.submissions.map((sub) => (
                    <div key={sub.attempt} className="rounded border border-ui-border-base p-2">
                      <Text size="xsmall" weight="plus">
                        #{sub.attempt} {sub.action} → {sub.outcome}
                      </Text>
                      {sub.message && <Text size="xsmall">{sub.message}</Text>}
                      {sub.request_payload != null && (
                        <pre className="mt-1 max-h-40 overflow-auto bg-ui-bg-subtle p-1 text-[10px]">
                          {JSON.stringify(sub.request_payload, null, 2)}
                        </pre>
                      )}
                    </div>
                  ))}
                </div>
              </details>
            </Table.Cell>
            <Table.Cell>
              {s.vendor.adapter_type === "vendor-portal" && s.status === "pending" && (
                <Text size="xsmall" className="text-ui-fg-subtle whitespace-nowrap">Awaiting vendor</Text>
              )}
              {s.vendor.adapter_type !== "vendor-portal" && (s.status === "needs_review" || s.status === "pending") && (
                <Button size="small" variant="secondary" isLoading={retry.isPending} onClick={() => retry.mutate(s.id)}>
                  Retry safely
                </Button>
              )}
            </Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table>
    </div>
  )
}

export const AllocationSummary = ({ order }: { order: OrderView }) => (
  <div className="flex flex-wrap gap-x-8 gap-y-2 px-6 py-3">
    <Stat label="Buyer item total" value={money(order.reconciliation.item_total)} />
    <Stat label="Vendor payouts" value={money(order.reconciliation.vendor_payouts)} />
    <Stat label="Marketplace fees" value={money(order.reconciliation.marketplace_fees)} />
    <Stat
      label="Reconciles"
      value={order.reconciliation.reconciles ? "Yes ✓" : "NO ✗"}
    />
    <Stat label="Payment" value={`${order.order.payment.provider_id ?? "—"} (simulated)`} />
  </div>
)

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div>
    <Text size="xsmall" className="text-ui-fg-subtle">{label}</Text>
    <Text size="small" weight="plus">{value}</Text>
  </div>
)
