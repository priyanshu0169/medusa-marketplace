import { Module } from "@medusajs/framework/utils"
import CatalogExtModuleService from "./service"

export const CATALOG_EXT_MODULE = "catalog_ext"

export default Module(CATALOG_EXT_MODULE, {
  service: CatalogExtModuleService,
})
