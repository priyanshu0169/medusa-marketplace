/**
 * PayPal is offered only when this server can verify payments with PayPal's API, which needs both the
 * client id and the client secret. Without them a PayPal "capture" could only be taken on the browser's word.
 */
export function paypalAvailable(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.PAYPAL_CLIENT_ID?.trim() && env.PAYPAL_CLIENT_SECRET?.trim())
}
