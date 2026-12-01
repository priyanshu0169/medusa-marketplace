import { Module } from "@medusajs/framework/utils"
import MockVendorModuleService from "./service"

export const MOCK_VENDOR_MODULE = "mock_vendor"

export default Module(MOCK_VENDOR_MODULE, {
  service: MockVendorModuleService,
})
