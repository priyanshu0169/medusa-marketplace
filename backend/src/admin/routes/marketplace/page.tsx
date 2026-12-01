import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Buildings } from "@medusajs/icons"
import { Container, Heading, Select, Table, Text, toast } from "@medusajs/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "react-router-dom"
import { AllocationSummary, OrderView, StatusBadge, SubordersTable } from "../../lib/marketplace"
import { sdk } from "../../lib/sdk"
import { ApplicationVendor, VendorApplications } from "../../lib/vendor-applications"

type Vendor = {
  id: string
  code: string
  name: string
  status: string
  integration_type: string
  adapter_type: string
  adapter_registered: boolean
  supported_capabilities: string[]
  commission_rate: number
  adapter_config: { simulation_mode?: string; [k: string]: unknown }
  offer_count: number
} & ApplicationVendor

const PORTAL_ADAPTER = "vendor-portal"

type MockVendorOrder = {
  id: string
  vendor_id: string
  idempotency_key: string
  external_order_id: string
  status: string
  created_at: string
}

type Tenant = {
  id: string
  slug: string
  name: string
  logo_text: string
  primary_color: string
  accent_color: string
  enabled_channels: string[]
  default_channel: string
}

const SIMULATION_MODES = [
  { value: "accept", label: "Accept (normal)" },
  { value: "reject", label: "Reject every order" },
  { value: "timeout", label: "Timeout after receiving" },
  { value: "unavailable", label: "Unavailable (not received)" },
]

const MarketplacePage = () => {
  const queryClient = useQueryClient()

  const vendors = useQuery({
    queryKey: ["marketplace", "vendors"],
    queryFn: () => sdk.client.fetch<{ vendors: Vendor[]; registered_adapter_types: string[] }>("/admin/marketplace/vendors"),
  })
  const orders = useQuery({
    queryKey: ["marketplace", "orders"],
    queryFn: () => sdk.client.fetch<{ orders: OrderView[] }>("/admin/marketplace/orders"),
  })
  const vendorSide = useQuery({
    queryKey: ["marketplace", "mock-vendor-orders"],
    queryFn: () => sdk.client.fetch<{ orders: MockVendorOrder[] }>("/admin/marketplace/mock-vendor-orders"),
  })
  const tenants = useQuery({
    queryKey: ["marketplace", "tenants"],
    queryFn: () => sdk.client.fetch<{ tenants: Tenant[] }>("/admin/marketplace/tenants"),
  })

  const updateVendor = useMutation({
    mutationFn: ({ id, ...body }: { id: string; simulation_mode?: string; status?: string }) =>
      sdk.client.fetch(`/admin/marketplace/vendors/${id}`, { method: "POST", body }),
    onSuccess: () => {
      toast.success("Vendor updated")
      queryClient.invalidateQueries({ queryKey: ["marketplace"] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const vendorName = (id: string) => vendors.data?.vendors.find((v) => v.id === id)?.name ?? id
  const applications = vendors.data?.vendors.filter((v) => v.status === "onboarding" || v.status === "rejected") ?? []
  const registry = vendors.data?.vendors.filter((v) => v.status !== "onboarding" && v.status !== "rejected") ?? []

  return (
    <div className="flex flex-col gap-y-3">
      <Container className="p-0">
        <div className="px-6 py-4">
          <Heading level="h1">Marketplace (PoC)</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Vendor onboarding, the vendor registry, parent orders and vendor suborders. Vendors are mock
            integrations or demo portal accounts, and all payments are simulated. No money moves.
          </Text>
        </div>
      </Container>

      <VendorApplications vendors={applications} />

      <Container className="divide-y p-0">
        <div className="px-6 py-4">
          <Heading level="h2">Vendor registry</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            The router resolves each vendor's adapter from <code>adapter_type</code>. Registered adapters:{" "}
            <span className="font-mono">{vendors.data?.registered_adapter_types.join(", ")}</span>
          </Text>
        </div>
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>Vendor</Table.HeaderCell>
              <Table.HeaderCell>Status</Table.HeaderCell>
              <Table.HeaderCell>Integration</Table.HeaderCell>
              <Table.HeaderCell>Adapter</Table.HeaderCell>
              <Table.HeaderCell>Commission</Table.HeaderCell>
              <Table.HeaderCell>Offers</Table.HeaderCell>
              <Table.HeaderCell>Demo: simulated vendor behaviour</Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {registry.map((v) => (
              <Table.Row key={v.id}>
                <Table.Cell>
                  <Text size="small" weight="plus">{v.name}</Text>
                  <Text size="xsmall" className="font-mono text-ui-fg-subtle">{v.code}</Text>
                </Table.Cell>
                <Table.Cell><StatusBadge status={v.status} /></Table.Cell>
                <Table.Cell>{v.integration_type}</Table.Cell>
                <Table.Cell className="font-mono text-xs">
                  {v.adapter_type} {v.adapter_registered ? "✓" : "✗ not registered"}
                </Table.Cell>
                <Table.Cell>{Math.round(v.commission_rate * 100)}%</Table.Cell>
                <Table.Cell>{v.offer_count}</Table.Cell>
                <Table.Cell>
                  {v.adapter_type === PORTAL_ADAPTER ? (
                    <Text size="xsmall" className="text-ui-fg-subtle">Vendor decides in the vendor portal</Text>
                  ) : (
                    <Select
                      size="small"
                      value={v.adapter_config?.simulation_mode ?? "accept"}
                      onValueChange={(simulation_mode) => updateVendor.mutate({ id: v.id, simulation_mode })}
                    >
                      <Select.Trigger><Select.Value /></Select.Trigger>
                      <Select.Content>
                        {SIMULATION_MODES.map((m) => (
                          <Select.Item key={m.value} value={m.value}>{m.label}</Select.Item>
                        ))}
                      </Select.Content>
                    </Select>
                  )}
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      </Container>

      <Container className="p-0">
        <div className="px-6 py-4">
          <Heading level="h2">Parent orders &amp; vendor suborders</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            One parent order per checkout; one suborder per vendor, each with an independent status.
          </Text>
        </div>
        {orders.isLoading && <Text className="px-6 pb-4">Loading…</Text>}
        {orders.data?.orders.length === 0 && <Text className="px-6 pb-4">No marketplace orders yet.</Text>}
      </Container>
      {orders.data?.orders.map((o) => (
        <Container key={o.order.id} className="divide-y p-0">
          <div className="flex items-center justify-between px-6 py-4">
            <div>
              <Heading level="h3">
                <Link to={`/orders/${o.order.id}`} className="hover:underline">Order #{o.order.display_id}</Link>
              </Heading>
              <Text size="xsmall" className="text-ui-fg-subtle">
                {o.order.email} · {new Date(o.order.created_at).toLocaleString()} · channel {o.marketplace?.channel ?? "—"} ·
                tenant {o.marketplace?.tenant_slug ?? "—"} · <span className="font-mono">{o.order.id}</span>
              </Text>
            </div>
            {o.marketplace && <StatusBadge status={o.marketplace.routing_status} />}
          </div>
          <AllocationSummary order={o} />
          <SubordersTable order={o} />
        </Container>
      ))}

      <Container className="divide-y p-0">
        <div className="px-6 py-4">
          <Heading level="h2">Vendor-side view (mock vendor systems)</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            What each simulated vendor actually received. One row per idempotency key — retries after a
            timeout don't create duplicates.
          </Text>
        </div>
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>Vendor</Table.HeaderCell>
              <Table.HeaderCell>Idempotency key</Table.HeaderCell>
              <Table.HeaderCell>Vendor order ID</Table.HeaderCell>
              <Table.HeaderCell>Status</Table.HeaderCell>
              <Table.HeaderCell>Received</Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {vendorSide.data?.orders.map((r) => (
              <Table.Row key={r.id}>
                <Table.Cell>{vendorName(r.vendor_id)}</Table.Cell>
                <Table.Cell className="font-mono text-xs">{r.idempotency_key}</Table.Cell>
                <Table.Cell className="font-mono text-xs">{r.external_order_id}</Table.Cell>
                <Table.Cell><StatusBadge status={r.status} /></Table.Cell>
                <Table.Cell>{new Date(r.created_at).toLocaleString()}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      </Container>

      <Container className="divide-y p-0">
        <div className="px-6 py-4">
          <Heading level="h2">Tenants &amp; channels</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Basic white-label configuration: branding + which Medusa sales channels a storefront may use.
            Cosmetic only — not production tenant isolation.
          </Text>
        </div>
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>Tenant</Table.HeaderCell>
              <Table.HeaderCell>Slug</Table.HeaderCell>
              <Table.HeaderCell>Channels</Table.HeaderCell>
              <Table.HeaderCell>Branding</Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {tenants.data?.tenants.map((t) => (
              <Table.Row key={t.id}>
                <Table.Cell>{t.name}</Table.Cell>
                <Table.Cell className="font-mono text-xs">{t.slug}</Table.Cell>
                <Table.Cell>{t.enabled_channels.join(", ")} (default {t.default_channel})</Table.Cell>
                <Table.Cell>
                  <span className="inline-flex items-center gap-2">
                    <span className="inline-block h-4 w-4 rounded" style={{ background: t.primary_color }} />
                    <span className="inline-block h-4 w-4 rounded" style={{ background: t.accent_color }} />
                    <span className="font-mono text-xs">{t.logo_text}</span>
                  </span>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      </Container>
    </div>
  )
}

export const config = defineRouteConfig({
  label: "Marketplace",
  icon: Buildings,
})

export default MarketplacePage
