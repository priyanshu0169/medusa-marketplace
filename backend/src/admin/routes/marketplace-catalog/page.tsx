import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Tag } from "@medusajs/icons"
import { Badge, Button, Container, Heading, Input, Select, Switch, Table, Text, toast } from "@medusajs/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { sdk } from "../../lib/sdk"

type Brand = { id: string; name: string; slug: string; is_active: boolean }
type Category = { id: string; name: string; handle: string; parent_category_id: string | null }
type Definition = { id: string; key: string; label: string; type: string; unit: string | null; options: string[] | null; is_required: boolean; is_filterable: boolean }
type MetaView = {
  category_meta: { hsn_code: string | null; gst_rate_bps: number; is_featured: boolean } | null
  effective: { gst_rate_bps: number; hsn_code: string | null; source_category_id: string | null }
}

const SLABS = [0, 500, 1200, 1800, 2800]

/** Brands, and per category: GST slab, HSN code and attribute definitions. */
const CatalogPage = () => {
  const queryClient = useQueryClient()
  const onError = (e: Error) => toast.error(e.message)
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["catalog"] })

  const brands = useQuery({ queryKey: ["catalog", "brands"], queryFn: () => sdk.client.fetch<{ brands: Brand[] }>("/admin/marketplace/brands") })
  const categories = useQuery({
    queryKey: ["catalog", "categories"],
    queryFn: () =>
      sdk.client.fetch<{ product_categories: Category[] }>("/admin/product-categories", {
        query: { limit: 1000, fields: "id,name,handle,parent_category_id" },
      }),
  })
  const [categoryId, setCategoryId] = useState<string>("")
  const meta = useQuery({
    queryKey: ["catalog", "meta", categoryId],
    enabled: Boolean(categoryId),
    queryFn: () => sdk.client.fetch<MetaView>(`/admin/marketplace/category-meta/${categoryId}`),
  })
  const definitions = useQuery({
    queryKey: ["catalog", "definitions", categoryId],
    enabled: Boolean(categoryId),
    queryFn: () => sdk.client.fetch<{ attribute_definitions: Definition[] }>(`/admin/marketplace/attribute-definitions?category_id=${categoryId}`),
  })

  const [brand, setBrand] = useState({ name: "", slug: "" })
  const createBrand = useMutation({
    mutationFn: () => sdk.client.fetch("/admin/marketplace/brands", { method: "POST", body: brand }),
    onSuccess: () => {
      toast.success("Brand created")
      setBrand({ name: "", slug: "" })
      refresh()
    },
    onError,
  })
  const toggleBrand = useMutation({
    mutationFn: (b: Brand) => sdk.client.fetch(`/admin/marketplace/brands/${b.id}`, { method: "POST", body: { is_active: !b.is_active } }),
    onSuccess: refresh,
    onError,
  })
  const saveMeta = useMutation({
    mutationFn: (body: Record<string, unknown>) => sdk.client.fetch(`/admin/marketplace/category-meta/${categoryId}`, { method: "POST", body }),
    onSuccess: () => {
      toast.success("Category saved")
      refresh()
    },
    onError,
  })
  const [attr, setAttr] = useState({ key: "", label: "", type: "text", unit: "", options: "", is_required: false })
  const createAttr = useMutation({
    mutationFn: () =>
      sdk.client.fetch("/admin/marketplace/attribute-definitions", {
        method: "POST",
        body: {
          category_id: categoryId,
          key: attr.key,
          label: attr.label,
          type: attr.type,
          unit: attr.unit || null,
          options: attr.type === "enum" ? attr.options.split(",").map((o) => o.trim()).filter(Boolean) : null,
          is_required: attr.is_required,
          is_filterable: true,
        },
      }),
    onSuccess: () => {
      toast.success("Attribute added")
      setAttr({ key: "", label: "", type: "text", unit: "", options: "", is_required: false })
      refresh()
    },
    onError,
  })

  const all = categories.data?.product_categories ?? []
  const byId = new Map(all.map((c) => [c.id, c]))
  const path = (c: Category): string => (c.parent_category_id && byId.get(c.parent_category_id) ? `${path(byId.get(c.parent_category_id)!)} › ` : "") + c.name
  const sorted = [...all].map((c) => ({ c, label: path(c) })).sort((a, b) => a.label.localeCompare(b.label))
  const source = meta.data?.effective.source_category_id ? byId.get(meta.data.effective.source_category_id)?.name : null

  return (
    <div className="flex flex-col gap-y-3">
      <Container className="divide-y p-0">
        <div className="px-6 py-4">
          <Heading level="h1">Catalog</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Brands, GST slabs (simulated), HSN codes and category-specific attributes. Categories themselves are managed in
            Products › Categories.
          </Text>
        </div>
        <div className="flex flex-col gap-y-3 px-6 py-4">
          <Heading level="h2">Category</Heading>
          <Select value={categoryId} onValueChange={setCategoryId}>
            <Select.Trigger><Select.Value placeholder="Choose a category" /></Select.Trigger>
            <Select.Content>
              {sorted.map(({ c, label }) => (
                <Select.Item key={c.id} value={c.id}>{label}</Select.Item>
              ))}
            </Select.Content>
          </Select>
          {categoryId && meta.data && (
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <Text size="xsmall" className="text-ui-fg-subtle">GST slab</Text>
                <Select value={String(meta.data.category_meta?.gst_rate_bps ?? meta.data.effective.gst_rate_bps)} onValueChange={(v) => saveMeta.mutate({ gst_rate_bps: Number(v) })}>
                  <Select.Trigger className="w-32"><Select.Value /></Select.Trigger>
                  <Select.Content>
                    {SLABS.map((s) => (
                      <Select.Item key={s} value={String(s)}>{s / 100}%</Select.Item>
                    ))}
                  </Select.Content>
                </Select>
              </div>
              <div>
                <Text size="xsmall" className="text-ui-fg-subtle">HSN code</Text>
                <Input
                  className="w-32"
                  defaultValue={meta.data.category_meta?.hsn_code ?? ""}
                  key={categoryId}
                  onBlur={(e) => e.target.value !== (meta.data!.category_meta?.hsn_code ?? "") && saveMeta.mutate({ hsn_code: e.target.value || null })}
                />
              </div>
              <Text size="xsmall" className="text-ui-fg-subtle">
                {meta.data.category_meta ? "Own values." : source ? `Inherited from ${source}.` : "No record: 18% default."}
              </Text>
            </div>
          )}
        </div>
        {categoryId && (
          <>
            <Table>
              <Table.Header>
                <Table.Row>
                  <Table.HeaderCell>Key</Table.HeaderCell>
                  <Table.HeaderCell>Label</Table.HeaderCell>
                  <Table.HeaderCell>Type</Table.HeaderCell>
                  <Table.HeaderCell>Required</Table.HeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {(definitions.data?.attribute_definitions ?? []).map((d) => (
                  <Table.Row key={d.id}>
                    <Table.Cell className="font-mono text-xs">{d.key}</Table.Cell>
                    <Table.Cell>{d.label}{d.unit ? ` (${d.unit})` : ""}</Table.Cell>
                    <Table.Cell>{d.type}{d.options?.length ? `: ${d.options.join(", ")}` : ""}</Table.Cell>
                    <Table.Cell>{d.is_required ? "Yes" : "No"}</Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table>
            <div className="flex flex-wrap items-end gap-2 px-6 py-4">
              <Input className="w-36" placeholder="key, e.g. ram_gb" value={attr.key} onChange={(e) => setAttr({ ...attr, key: e.target.value })} />
              <Input className="w-36" placeholder="Label" value={attr.label} onChange={(e) => setAttr({ ...attr, label: e.target.value })} />
              <Select value={attr.type} onValueChange={(type) => setAttr({ ...attr, type })}>
                <Select.Trigger className="w-28"><Select.Value /></Select.Trigger>
                <Select.Content>
                  {["text", "number", "boolean", "enum"].map((t) => (
                    <Select.Item key={t} value={t}>{t}</Select.Item>
                  ))}
                </Select.Content>
              </Select>
              <Input className="w-24" placeholder="Unit" value={attr.unit} onChange={(e) => setAttr({ ...attr, unit: e.target.value })} />
              {attr.type === "enum" && <Input className="w-48" placeholder="Options, comma separated" value={attr.options} onChange={(e) => setAttr({ ...attr, options: e.target.value })} />}
              <label className="flex items-center gap-x-2"><Switch checked={attr.is_required} onCheckedChange={(v) => setAttr({ ...attr, is_required: v })} /><Text size="small">Required</Text></label>
              <Button size="small" onClick={() => createAttr.mutate()} isLoading={createAttr.isPending}>Add attribute</Button>
            </div>
            <Text size="xsmall" className="px-6 pb-4 text-ui-fg-subtle">
              Child categories inherit these. A key can't be defined again on a parent or child category.
            </Text>
          </>
        )}
      </Container>

      <Container className="divide-y p-0">
        <div className="flex items-end justify-between px-6 py-4">
          <Heading level="h2">Brands</Heading>
          <div className="flex gap-x-2">
            <Input size="small" placeholder="Name" value={brand.name} onChange={(e) => setBrand({ ...brand, name: e.target.value })} />
            <Input size="small" placeholder="slug" value={brand.slug} onChange={(e) => setBrand({ ...brand, slug: e.target.value })} />
            <Button size="small" onClick={() => createBrand.mutate()} isLoading={createBrand.isPending}>Add brand</Button>
          </div>
        </div>
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>Brand</Table.HeaderCell>
              <Table.HeaderCell>Slug</Table.HeaderCell>
              <Table.HeaderCell>Active</Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {(brands.data?.brands ?? []).map((b) => (
              <Table.Row key={b.id}>
                <Table.Cell>{b.name}</Table.Cell>
                <Table.Cell className="font-mono text-xs">{b.slug}</Table.Cell>
                <Table.Cell>
                  <div className="flex items-center gap-x-2">
                    <Switch checked={b.is_active} onCheckedChange={() => toggleBrand.mutate(b)} />
                    {!b.is_active && <Badge size="2xsmall" color="grey">hidden</Badge>}
                  </div>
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
  label: "Catalog",
  icon: Tag,
})

export default CatalogPage
