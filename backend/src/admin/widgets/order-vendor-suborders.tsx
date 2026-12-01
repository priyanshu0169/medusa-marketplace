import { defineWidgetConfig } from "@medusajs/admin-sdk"
import { AdminOrder, DetailWidgetProps } from "@medusajs/framework/types"
import { Container, Heading, Text } from "@medusajs/ui"
import { useQuery } from "@tanstack/react-query"
import { AllocationSummary, OrderView, StatusBadge, SubordersTable } from "../lib/marketplace"
import { sdk } from "../lib/sdk"

/** Shows the vendor split on Medusa's native order detail page. */
const OrderVendorSubordersWidget = ({ data: order }: DetailWidgetProps<AdminOrder>) => {
  const { data, isLoading } = useQuery({
    queryKey: ["marketplace", "order", order.id],
    queryFn: () => sdk.client.fetch<OrderView>(`/admin/marketplace/orders/${order.id}`),
  })

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <Heading level="h2">Vendor suborders</Heading>
        {data?.marketplace && <StatusBadge status={data.marketplace.routing_status} />}
      </div>
      {isLoading && <Text className="px-6 py-4">Loading…</Text>}
      {data && !data.suborders.length && (
        <Text className="px-6 py-4 text-ui-fg-subtle">This order was not routed through the marketplace.</Text>
      )}
      {data && data.suborders.length > 0 && (
        <>
          <AllocationSummary order={data} />
          <SubordersTable order={data} compact />
        </>
      )}
    </Container>
  )
}

export const config = defineWidgetConfig({
  zone: "order.details.before",
})

export default OrderVendorSubordersWidget
