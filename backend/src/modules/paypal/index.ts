import { ModuleProvider, Modules } from "@medusajs/framework/utils"
import PayPalSandboxProvider from "./service"

export default ModuleProvider(Modules.PAYMENT, {
  services: [PayPalSandboxProvider],
})
