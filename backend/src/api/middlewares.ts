import {
  authenticate,
  defineMiddlewares,
  validateAndTransformBody,
} from "@medusajs/framework/http"
import { ReviewBusinessVerificationBody, ReviewStatusBody, ReviewVendorBody, UpdateVendorBody } from "./admin/marketplace/validators"
import {
  CategoryMetaBody,
  CreateAttributeDefinitionBody,
  CreateBrandBody,
  ModerationDecisionBody,
  UpdateAttributeDefinitionBody,
  UpdateBrandBody,
} from "./admin/marketplace/catalog-validators"
import { limitCheckout, limitPasswordReset, limitRegistration, limitSignIn } from "./rate-limit/middleware"
import { BusinessVerificationBody, CheckoutBody, CreateReviewBody, UpdateReviewBody, WishlistBody } from "./store/marketplace/validators"
import {
  CreateVendorProductsBody,
  RegisterVendorBody,
  UpdateVendorProductBody,
  VendorDecisionBody,
} from "./vendors/validators"

const customerAuth = authenticate("customer", ["session", "bearer"])
// Public routes that also recognise a signed-in customer (e.g. to return their own review).
const optionalCustomerAuth = authenticate("customer", ["session", "bearer"], { allowUnauthenticated: true })
// Vendors log in through Medusa's auth with their own actor type, "vendor".
const vendorAuth = authenticate("vendor", ["bearer"])

/**
 * Rate limits on Medusa's emailpass routes for every actor type. Each entry names its method, so Medusa
 * registers it for that exact path (a matcher without a method would also cover every path below it).
 */
const AUTH_ACTORS = ["customer", "vendor", "user"]
const authRateLimits = AUTH_ACTORS.flatMap((actor) => [
  { matcher: `/auth/${actor}/emailpass`, method: ["POST" as const], middlewares: [limitSignIn(actor)] },
  { matcher: `/auth/${actor}/emailpass/register`, method: ["POST" as const], middlewares: [limitRegistration(`auth-${actor}`)] },
  { matcher: `/auth/${actor}/emailpass/reset-password`, method: ["POST" as const], middlewares: [limitPasswordReset(actor)] },
  { matcher: `/auth/${actor}/emailpass/update`, method: ["POST" as const], middlewares: [limitPasswordReset(actor)] },
])

export default defineMiddlewares({
  routes: [
    ...authRateLimits,
    { matcher: "/store/customers", method: ["POST"], middlewares: [limitRegistration("store-customers")] },
    // Buyer-owned resources: the routes also check the cart/order belongs to the customer.
    { matcher: "/store/marketplace/orders*", middlewares: [customerAuth] },
    { matcher: "/store/marketplace/carts/*", middlewares: [customerAuth] },
    {
      matcher: "/store/marketplace/checkout",
      method: ["POST"],
      middlewares: [customerAuth, limitCheckout, validateAndTransformBody(CheckoutBody)],
    },
    { matcher: "/store/marketplace/business-verification", method: ["GET"], middlewares: [customerAuth] },
    {
      matcher: "/store/marketplace/business-verification",
      method: ["POST"],
      middlewares: [customerAuth, limitRegistration("business-verification"), validateAndTransformBody(BusinessVerificationBody)],
    },
    // Reviews: anyone reads; signed-in customers write (rate-limited like other public writes).
    { matcher: "/store/marketplace/products/:handle/reviews", method: ["GET"], middlewares: [optionalCustomerAuth] },
    {
      matcher: "/store/marketplace/products/:handle/reviews",
      method: ["POST"],
      middlewares: [customerAuth, limitRegistration("reviews"), validateAndTransformBody(CreateReviewBody)],
    },
    {
      matcher: "/store/marketplace/products/:handle/reviews",
      method: ["PATCH"],
      middlewares: [customerAuth, validateAndTransformBody(UpdateReviewBody)],
    },
    { matcher: "/store/marketplace/products/:handle/reviews", method: ["DELETE"], middlewares: [customerAuth] },
    { matcher: "/store/marketplace/wishlist", method: ["GET", "DELETE"], middlewares: [customerAuth] },
    { matcher: "/store/marketplace/wishlist", method: ["POST"], middlewares: [customerAuth, validateAndTransformBody(WishlistBody)] },
    { matcher: "/admin/marketplace/reviews/:id", method: ["POST"], middlewares: [validateAndTransformBody(ReviewStatusBody)] },
    {
      matcher: "/admin/marketplace/business-verifications/:id/review",
      method: ["POST"],
      middlewares: [validateAndTransformBody(ReviewBusinessVerificationBody)],
    },
    // Catalog administration (admin auth is applied by Medusa to every /admin route).
    { matcher: "/admin/marketplace/brands", method: ["POST"], middlewares: [validateAndTransformBody(CreateBrandBody)] },
    { matcher: "/admin/marketplace/brands/:id", method: ["POST"], middlewares: [validateAndTransformBody(UpdateBrandBody)] },
    {
      matcher: "/admin/marketplace/attribute-definitions",
      method: ["POST"],
      middlewares: [validateAndTransformBody(CreateAttributeDefinitionBody)],
    },
    {
      matcher: "/admin/marketplace/attribute-definitions/:id",
      method: ["POST"],
      middlewares: [validateAndTransformBody(UpdateAttributeDefinitionBody)],
    },
    {
      matcher: "/admin/marketplace/category-meta/:category_id",
      method: ["POST"],
      middlewares: [validateAndTransformBody(CategoryMetaBody)],
    },
    {
      matcher: "/admin/marketplace/products/:id/moderation",
      method: ["POST"],
      middlewares: [validateAndTransformBody(ModerationDecisionBody)],
    },
    {
      matcher: "/admin/marketplace/vendors/:id",
      method: ["POST"],
      middlewares: [validateAndTransformBody(UpdateVendorBody)],
    },
    {
      matcher: "/admin/marketplace/vendors/:id/review",
      method: ["POST"],
      middlewares: [validateAndTransformBody(ReviewVendorBody)],
    },

    // Vendor sign-up: a registration token (no vendor yet) is enough here.
    {
      matcher: "/vendors",
      method: ["POST"],
      middlewares: [
        limitRegistration("vendors"),
        authenticate("vendor", ["bearer"], { allowUnregistered: true }),
        validateAndTransformBody(RegisterVendorBody),
      ],
    },
    // Everything under /vendors/me acts only on the logged-in vendor's own data.
    { matcher: "/vendors/me*", middlewares: [vendorAuth] },
    {
      matcher: "/vendors/me/products",
      method: ["POST"],
      middlewares: [validateAndTransformBody(CreateVendorProductsBody)],
    },
    {
      matcher: "/vendors/me/products/:offer_id",
      method: ["POST"],
      middlewares: [validateAndTransformBody(UpdateVendorProductBody)],
    },
    {
      matcher: "/vendors/me/suborders/:id/decision",
      method: ["POST"],
      middlewares: [validateAndTransformBody(VendorDecisionBody)],
    },
  ],
})
