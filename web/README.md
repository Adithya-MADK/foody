# FOODY — Restaurant Studio

An owner-private, responsive browser prototype for a Sri Lankan restaurant. Restaurant name, Colombo location, menu photos and business records are demonstration content.

## Try the prototype

- Overview: select daily, monthly or yearly periods and download the sales CSV.
- Live orders: open a ticket, accept it, record cash received, mark ready and complete it. Only completed, paid orders enter sales reports.
- Food storage: search/filter ingredients and receive stock or record usage/waste. Low stock and upcoming expiries are visible. One expiry batch per ingredient is supported here.
- Menu studio: add food items, edit names/descriptions/categories/portion prices and upload or replace menu photos. New items support Single, Regular/Full, Small/Large or pizza-style portions and an optional link to existing inventory. Without a stock link, their availability is managed manually. Manage today's secondary curry bowls (eight examples supplied; toggle to offer six, seven or eight). Ingredient stock and expiry also affect availability. Rice meal prices, yellow-rice upgrade and paid extras have separate editable prices.
- Customer preview: choose dine-in, takeaway or restaurant delivery. Quick-add standard meals or customize a burger, pizza or rice-and-curry plate. Main-based rice meal rules are below. Five ready-made rice meals are available as one-tap quick picks.
- Photo preview: customer hero, burger/submarine/rice builders and menu thumbnails now use original photorealistic cutout ingredient atlases. Burger layers follow small/large portions and cheese/egg/extra-patty selections. Submarine photos swap BBQ/tandoori/masala/sausage/vegetarian fillings. Rice photos show the selected rice, main, included curries and paid extra portions with quantity markers. New ingredients animate into place; rice additions include a spoon animation. Reduced-motion settings are respected. These are 2D photographic compositions, with no rotation, HD or WebGL controls in the active customer view.

The photographic revision replaces the earlier customer 3D presentation. Assets are original generated serving illustrations with alpha transparency, bundled locally in `dist/assets/photo-food/`. `photo-assets.js` contains the sprite rectangles; `photo-preview.js` composes the selected ingredients using clipped SVG image regions. Menu/pricing/inventory/payment rules and browser data are unchanged. Admin-uploaded menu photos still take precedence in menu thumbnails.

Legacy `food-scene.js`, `food-materials.js` and Three.js assets remain in the source for reference and their existing regression tests, but the customer application no longer imports them. Photo assets and composition coordinates were inspected with a standalone SVG renderer. This is not a real-browser layout or animation check; managed browser QA tooling remains unavailable.

Menu photos accept JPG/PNG/WebP files up to 8 MB. The app decodes and resizes images to at most 900 px, compresses them to WebP where supported and stores the result with browser-local menu data. An upload preview is shown before saving. A full browser storage error keeps the previous menu intact. Photos are not uploaded to a shared server or synchronized between devices. Production needs authenticated image uploads and object storage.
- Checkout: place a cash-only demonstration order. Delivery uses a map pin and a 15 km straight-line radius from a placeholder Colombo origin; the fee is Rs. 250. Orders reserve ingredient quantities. Cancelling unpaid orders restores reservations; prepared food waste must be recorded separately.

All data is browser-local (`localStorage`), with same-origin tab synchronization. There are no real restaurant notifications, live payments or dispatch bookings. Do not use this prototype for real orders, customer personal data, or financial records. It has no staff login, role enforcement, server API, durable database, or synchronization between devices. The admin/customer switch is a preview feature, not an authorization boundary.

## Rice & curry rules

| Main | White or red rice meal | Included secondary sides | Extra main portion |
| --- | ---: | ---: | ---: |
| Chicken | Rs. 450 | Up to 4 | Rs. 200 |
| Fish | Rs. 450 | Up to 4 | Rs. 200 |
| Sausage | Rs. 400 | Up to 4 | Rs. 100 |
| Egg | Rs. 380 | Up to 4 | Rs. 80 |
| Veg | Rs. 350 | Up to 5 | No veg main portion |

Yellow rice adds Rs. 50. Each additional secondary curry portion adds Rs. 80. Included sides do not alter the main meal price. All meals are single portion and already prepared, so rice & curry has no spice selector. Extra main and side portions are itemized in the basket, order snapshot and kitchen ticket and reserve their ingredient quantities. Changing a veg meal to a meat meal trims the included selection to four; optional paid extras remain separate. Sample quantities and recipes should be replaced with restaurant portions before production.

Existing browser state is migrated in place. Historical orders, recorded amounts and stock adjustments are preserved; the updated menu rules apply to newly built orders. Unrelated menu pricing is preserved.

## Submarine and kottu menu

Submarines offer **one prepared filling and a portion size**. Burger-style egg/cheese/patty addons and a separate spice selector are not used for submarines. Prices below were supplied by the restaurant owner and remain editable per filling and portion in Menu studio.

| Submarine filling | Small (LKR) | Large (LKR) |
| --- | ---: | ---: |
| BBQ chicken | 600 | 1,000 |
| Tandoori chicken | 600 | 1,000 |
| Masala chicken | 600 | 1,000 |
| Devilled sausage | 500 | 800 |
| Vegetarian | 400 | 700 |

Kottu is a **prepared recipe**, not an ingredient builder. Select Chicken, Egg, Veg, Seafood, Dolphin or Cheese, then the recipe where applicable, and Regular or Full. Dolphin has Chicken/Seafood recipes; Cheese has Chicken/Egg/Veg/Seafood recipes. The saved order config contains only its recipe type and size. Addons, spice selection and arbitrary ingredient edits are rejected by the pricing engine.

| Kottu recipe | Regular (LKR) | Full (LKR) |
| --- | ---: | ---: |
| Chicken | 750 | 1,200 |
| Egg | 600 | 1,000 |
| Veg | 450 | 750 |
| Seafood | 800 | 1,300 |
| Dolphin Chicken | 850 | 1,300 |
| Dolphin Seafood | 900 | 1,400 |
| Cheese Chicken | 900 | 1,600 |
| Cheese Egg | 800 | 1,200 |
| Cheese Veg | 650 | 1,000 |
| Cheese Seafood | 1,000 | 1,750 |

Version-four migration applies these supplied prices to new menu orders, adds submarine rolls/seafood/cream inventory when absent and preserves historical order amounts, stock changes, rice pricing and burger/pizza pricing. Future edits to variant prices persist. Recipes and ingredient quantities remain illustrative and should be replaced with the restaurant's actual kitchen recipes.

## Fried rice

| Fried rice recipe | Regular (LKR) | Full (LKR) |
| --- | ---: | ---: |
| Chicken | 800 | 1,600 |
| Seafood | 900 | 1,800 |
| Sausage | 700 | 1,400 |
| Egg | 600 | 1,200 |

These supplied prices apply to the selected recipe and portion in the customer builder, cart, order ticket, inventory reservation and admin price editor. Existing fried rice egg/chicken extras and spice preferences remain available. Version-five migration updates this menu while preserving historical order amounts, uploaded photos, added food items and unrelated prices. Custom portion recipes and ingredient quantities remain illustrative.

## Report definitions

- Gross food sales: food subtotal of completed and paid orders.
- Net sales: gross food sales minus discounts and refunds.
- Delivery fees are separate. Expenses, taxes and payment-provider fees are not calculated. Net sales are not profit.
- Dates and report boundaries use Asia/Colombo. Sample historical orders do not consume the current inventory snapshot.
- CSV exports include all matching completed paid orders, with gross/discount/refund/net/delivery columns. The on-screen ledger shows up to 30 recent orders.

## Technical implementation

This preview uses buildless HTML/CSS/JavaScript so the customer and admin experience can be reviewed immediately. `dist/engine.js` separates pricing, reporting, inventory and order-state rules from `dist/app.js`. Production mobile and server code have not been implemented.

Agreed production direction:

| Component | Technology / work required |
| --- | --- |
| Android and iOS | Flutter / Dart; adapt the reviewed reviewed photographic ingredient builders for mobile |
| Backend | C# / ASP.NET Core API; server-controlled pricing and stock transactions |
| Database | PostgreSQL; batch inventory, reservations, order/line snapshots, payments, refunds, audit history |
| Staff admin | Blazor, authenticated roles for owner, cashier, kitchen and delivery |
| Realtime | SignalR and push notifications |
| Payments | Approved provider hosted checkout/SDK, signed webhook verification, idempotency and refunds; never store card data |
| Restaurant delivery | Confirmed origin, delivery-zone rule, route/distance pricing, driver workflow |
| Uber / PickMe | Approved merchant/API agreements and credentials; not connected in this demo |
| Koko | Merchant eligibility and order thresholds to be confirmed; not connected |

Before operational release: implement staff authorization, PostgreSQL transactions with concurrent inventory reservation, batch expiry/FEFO allocation, payment/order reconciliation, accurate tax and expense configuration, backup/restore, monitoring, and real restaurant menu/pricing/location. Paid cancellation/refunds are intentionally not processed by this prototype.

## Validation

Run `npm test` for pricing, included/paid rice portions, state migration, atomic stock rejection, reservations/cancellations, payment-gated completion, delivery radius, report accounting, CSV, 3D model geometry and DOM-contract smoke checks. Run `npm run check` for JavaScript syntax validation. No dependency installation or build step is required. Model and DOM-contract tests do not verify WebGL rendering or responsive layout in a real browser; browser QA tooling is unavailable in this environment.

Assets: food photography from Unsplash, DM Sans / Manrope via Google Fonts, Leaflet 1.9.4 (BSD-2-Clause), Three.js 0.160.0 and its RoomEnvironment example (MIT; licence bundled in `dist/assets/vendor/THREE-LICENSE.txt`) and OpenStreetMap tiles with attribution. Three.js and the studio environment are bundled locally; legacy food models/material maps are original procedural assets; current customer photo atlases are original generated images. Food photos and 3D models are illustrative serving suggestions. External font and map tile loading needs connectivity.

## Latest visual update

The homepage now uses a whole editorial burger photograph, without a technical photo-preview badge. Pizza uses a transparent photographic base plus extra cheese, mushroom and chicken sprites. Fried-rice extra pricing is applied after the selected recipe price.

The separate full project download now includes native Flutter Android/iOS source and a .NET/PostgreSQL service. This hosted browser demo remains browser-local and does not send real restaurant orders.
