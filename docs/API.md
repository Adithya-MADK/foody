# API · FOODY 1.1

JSON uses camelCase and LKR amounts. The server calculates price and inventory usage. Errors use `{ "error": "Readable explanation" }`. Customer/admin require authenticated sessions; there is no guest tracking token or demo order endpoint.

## Accounts

- `POST /api/auth/register` — name/email only; sends ownership verification link.
- `POST /api/auth/verify` — token/password; single-use link, chooses password after email ownership.
- `POST /api/auth/login` — email/password/client. `web` sets HttpOnly cookie and returns CSRF nonce; `mobile` returns an opaque bearer token. Never log these values.
- `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` — email setup/reset with expiring single-use link.
- `GET/PUT/DELETE /api/account/me` — own profile/favourites; deletion requires password and no active orders. Owner accounts cannot delete through the customer endpoint.
- `POST /api/account/password`, `POST /api/account/logout`.
- `GET /api/account/orders` — only this account's latest 100 orders.
- `GET/POST /api/account/addresses`, `DELETE /api/account/addresses/{id}` — only own addresses, maximum 10.

Cookie-authenticated unsafe requests require `X-CSRF-Token`. Bearer clients use `Authorization: Bearer <opaque-token>`. Session hashes are persisted; raw tokens are not stored server-side. Web sessions last seven days; mobile sessions thirty days unless revoked. Password reset revokes existing sessions. Auth rate limits and failed-login lockout apply. Only the configured owner has administrative rights.

## Menu and orders

`GET /api/menu` is public and includes availability/settings. `POST /api/orders` requires a signed-in customer, clientRequestId, name, phone, channel, payment and meal items. Delivery also requires written address, latitude/longitude within the delivery radius (15 km by default) of the actual configured kitchen. Card requires billingFirstName, billingLastName, billingAddress and billingCity. No PAN/CVV is accepted.

`clientRequestId` is idempotent only for the same account and same payload. A conflicting use returns 409. `GET /api/orders/{id}` and `POST /api/orders/{id}/cancel` enforce account ownership (owner can inspect). Customer cancellation is limited to eligible unpaid/unstarted orders; paid card orders require restaurant handling.

`POST /api/orders/{id}/payment` chooses brand VISA/MASTER/AMEX and returns a one-use checkout URL. `GET /pay/{attempt}?token=...` posts a signed form directly to PayHere. `POST /api/payments/payhere/notify` accepts official form-encoded signed callbacks. The browser return path never sets paid state.

## Owner

Owner-only `/api/admin/` includes state, settings, menu/photo CRUD, stock adjustments, order status, actual cash receipt confirmation and confirmed refund recording. `/api/admin/reports?period=day|month|year&value=...` returns period aggregates and latest 250 rows; the CSV endpoint includes all selected-period records. All active orders remain visible in admin even if older than the recent history limit.

Order workflow: New → Preparing → Ready → Completed; delivery requires Ready → OutForDelivery → Completed. Card AwaitingPayment cannot enter preparation until confirmed; the owner can still cancel it. Stock is transactionally reserved and released on eligible cancel/expiry. Cancelled prepared orders do not return cooked food to available inventory. PayHere late captures create PaymentReview for owner resolution. Refund recording is an audit entry for an already confirmed external/cash refund, not a payment-provider refund call.

## Reviews

- `GET /api/reviews?take=20` — public. Average food, service and restaurant ratings, plus the latest visible reviews (first name only).
- `POST /api/orders/{id}/review` — signed-in customer, own **Completed** order only. Body: `food`, `service`, `restaurant` (whole numbers 1–5) and an optional `comment` (up to 500 characters). Sending it again updates the same review.
- `GET /api/admin/reviews` — owner. All reviews with the order number.
- `POST /api/admin/reviews/{id}/hidden` — owner. `{ "hidden": true }` hides an abusive review from the public list; the customer still sees it.

Order tickets now include `canReview` and, when it exists, the customer's `review`.

## Customer reports (owner)

- `GET /api/admin/customers?search=` — customers with order, cancellation and report counts, and any active suspension.
- `POST /api/admin/customers/{id}/report` — body: `action` (`Warning`, `Suspend` or `Ban`), `reason` (5–300 characters), `days` (1–90, for `Suspend`) and an optional `orderId`.
  - **Warning** is recorded only.
  - **Suspend** signs the customer out everywhere and blocks sign-in and ordering until the date. The customer sees the reason.
  - **Ban** closes the account like a customer deletion (contact details removed, financial records kept) and stores a SHA-256 hash of the email so it can't register again. Active orders must be completed or cancelled first. A ban cannot be undone.
- `POST /api/admin/customers/{id}/lift` — ends a suspension early.
- `GET /api/admin/customers/{id}/reports` — the customer's report history.
