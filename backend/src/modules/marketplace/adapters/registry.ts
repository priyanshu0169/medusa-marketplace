import { MockVendorAAdapter, MockVendorBAdapter, MockVendorCAdapter } from "./mock-vendor-adapters"
import { VendorAdapter, VendorAdapterDeps } from "./types"
import { VENDOR_PORTAL_ADAPTER, VendorPortalAdapter } from "./vendor-portal-adapter"

export type VendorAdapterFactory = (deps: VendorAdapterDeps) => VendorAdapter

export class UnknownVendorAdapterError extends Error {
  constructor(adapterType: string) {
    super(`No vendor adapter registered for type "${adapterType}"`)
    this.name = "UnknownVendorAdapterError"
  }
}

/**
 * Maps a vendor's `adapter_type` (from the vendor registry in the database) to
 * an adapter implementation. Checkout and routing only ever call `resolve`;
 * onboarding another vendor that speaks an existing protocol is config + seed
 * data, while a genuinely new vendor API needs a new adapter registered here.
 */
export class VendorAdapterRegistry {
  private factories = new Map<string, VendorAdapterFactory>()

  register(adapterType: string, factory: VendorAdapterFactory) {
    this.factories.set(adapterType, factory)
    return this
  }

  has(adapterType: string) {
    return this.factories.has(adapterType)
  }

  types() {
    return [...this.factories.keys()]
  }

  resolve(adapterType: string, deps: VendorAdapterDeps): VendorAdapter {
    const factory = this.factories.get(adapterType)
    if (!factory) {
      throw new UnknownVendorAdapterError(adapterType)
    }
    return factory(deps)
  }
}

export const vendorAdapterRegistry = new VendorAdapterRegistry()
  .register("mock-vendor-a", (deps) => new MockVendorAAdapter(deps))
  .register("mock-vendor-b", (deps) => new MockVendorBAdapter(deps))
  .register("mock-vendor-c", (deps) => new MockVendorCAdapter(deps))
  .register(VENDOR_PORTAL_ADAPTER, () => new VendorPortalAdapter())
