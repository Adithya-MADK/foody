import {
  quote,
  defaultConfig,
  readyRiceConfig,
  configDescription,
  MAINS,
  CURRIES,
  EXTRAS,
  mealVariants,
  minimumPrice,
  variantPrice,
  available,
  sideAvailable,
} from "./engine.js";
import { photoParts, photoSceneMarkup, syncPhotoPreviews } from "./photo-preview.js";
const $ = (s) => document.querySelector(s),
  esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    ),
  money = (v) => "Rs. " + Number(v || 0).toLocaleString("en-LK"),
  base = (window.FOODY_API_BASE || "").replace(/\/$/, ""),
  cross = base && new URL(base).origin !== location.origin;
let state,
  connected = false,
  user = null,
  csrf = "",
  bearer = "",
  page = "menu",
  category = "All",
  query = "",
  cart = [],
  orders = [],
  addresses = [],
  builder = null,
  map = null,
  pin = null,
  submitting = false,
  pending = null,
  refreshing = false,
  reviews = null,
  reviewDraft = null;
const modal = $("#modal");
// Delivery radius set by the restaurant (km).
const radiusKm = () => Number(state?.settings?.deliveryRadiusKm) || 15;
const stars = (n) => "★".repeat(Math.round(n || 0)) + "☆".repeat(5 - Math.round(n || 0));
function toast(text) {
  $("#toast").textContent = text;
  $("#toast").classList.add("show");
  setTimeout(() => $("#toast").classList.remove("show"), 4500);
}
async function api(path, { method = "GET", body } = {}) {
  const accountAtStart = user?.id;
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (bearer) headers.Authorization = "Bearer " + bearer;
  if (csrf && method !== "GET") headers["X-CSRF-Token"] = csrf;
  const r = await fetch(base + path, {
    method,
    credentials: "include",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const type = r.headers.get("content-type") || "";
  if (!type.includes("application/json"))
    throw Error("Online ordering is opening soon. Please check back shortly.");
  const data = await r.json();
  if (!r.ok) {
    if (r.status === 401 && user?.id === accountAtStart) {
      setUser(null);
      bearer = "";
      csrf = "";
      page = "menu";
      if (state) render();
    }
    throw Error(data.error || "Please sign in and try again.");
  }
  return data;
}
function saveCart() {
  if (user) sessionStorage.setItem("foody-cart-" + user.id, JSON.stringify(cart));
}
function loadCart() {
  cart = [];
  if (user) {
    try {
      cart = JSON.parse(sessionStorage.getItem("foody-cart-" + user.id) || "[]");
    } catch {}
  }
  cart = cart.filter((l) => {
    try {
      return (
        l.qty > 0 &&
        l.qty <= 20 &&
        quote(
          state.menu.find((f) => f.id === l.menuId),
          l.config,
        ).price > 0
      );
    } catch {
      return false;
    }
  });
}
function setUser(next) {
  if (!next && user) sessionStorage.removeItem("foody-cart-" + user.id);
  user = next;
  loadCart();
  orders = [];
  addresses = [];
  pending = null;
}
function food(id) {
  const f = state.menu.find((f) => f.id === id);
  if (!f) throw Error("This meal changed on the menu. Please choose it again.");
  return f;
}
function config(f) {
  return f.id === "rice" && connected && state.settings.open ? readyRiceConfig(state, f) : defaultConfig(f);
}
const total = () => cart.reduce((n, l) => n + quote(food(l.menuId), l.config).price * l.qty, 0);
function close() {
  if (map) {
    map.remove();
    map = null;
    marker = null;
  }
  modal.close();
  builder = null;
}
function show(html) {
  if (map) {
    map.remove();
    map = null;
    marker = null;
  }
  modal.innerHTML = `<button class="close-modal" data-action="close" aria-label="Close">×</button>${html}`;
  if (!modal.open) modal.showModal();
  modal.querySelector("input,button")?.focus();
}
// Menu cards show the owner's uploaded photo when there is one. The "Make it yours"
// builder keeps the animated ingredient scene for meals that have one, because it
// shows the customer's choices; other meals fall back to the uploaded photo.
function photo(f, c, compact = false, builder = false) {
  const hasScene = photoParts(f.id, c).length > 0;
  return f.photo && !(builder && hasScene)
    ? `<img class="uploaded-food" src="${esc(base + f.photo)}" alt="${esc(f.name)}">`
    : photoSceneMarkup(f.id, c, "food-" + f.id, {
        compact,
        src: "assets/" + f.image + ".jpg",
        label: f.name,
      });
}
function header() {
  return `<header class="shop-header"><a href="/" class="foody-brand">FOODY</a><div class="header-location">Sri Lankan flavour · Made your way</div><nav><button class="text-button" data-action="menu">Menu</button><button class="text-button" data-action="orders">My orders</button><button class="text-button" data-action="account">${user ? esc(user.name.split(" ")[0]) : "Sign in"}</button><button class="button primary basket-button" data-action="basket">Basket <span>${cart.reduce((n, l) => n + l.qty, 0)}</span></button></nav></header>`;
}
function render() {
  const root = $("#app");
  root.innerHTML =
    header() +
    `<main id="main" class="shop-main">${page === "orders" ? ordersPage() : page === "account" ? accountPage() : page === "basket" ? basketPage() : menuPage()}</main><footer class="shop-footer"><strong>FOODY</strong><span>Good food. Your kind of good.</span><div><button data-action="privacy">Privacy</button><button data-action="terms">Ordering & refunds</button><a href="admin/">Restaurant sign in</a></div></footer>`;
  syncPhotoPreviews();
}
function menuPage() {
  const foods = state.menu.filter(
    (f) =>
      (category === "All" || f.category === category) &&
      `${f.name} ${f.description}`.toLowerCase().includes(query.toLowerCase()),
  );
  return `<section class="shop-hero"><div><p class="eyebrow">A LITTLE ISLAND FLAVOUR</p><h1>Good food.<br>Your kind of good.</h1><p>Your favourites in a few taps.<br>Or make something deliciously yours.</p><div class="hero-actions"><button class="button primary" data-action="explore">Find your favourite</button><span>Restaurant delivery within ${radiusKm()} km</span></div></div><div class="hero-editorial"><img src="assets/hero-burger.png" alt="Fresh double crispy chicken burger with melted cheese"><span class="fresh-badge">Fresh from our kitchen</span></div></section>${!connected ? '<div class="store-notice">Online ordering is opening soon. Explore the menu while we prepare the kitchen.</div>' : !state.settings.open ? '<div class="store-notice">The kitchen is closed for new orders right now. Your favourites will be waiting.</div>' : ""}<section class="quick-picks"><div><p class="eyebrow">GOOD FOOD, WITHOUT THE WAIT</p><h2>In a hurry?</h2></div><div class="pick-list">${Object.entries(
    MAINS,
  )
    .map(
      ([id, m]) =>
        `<button class="quick-pick" data-action="quick-rice" data-id="${id}"><span>${m.emoji}</span>${esc(m.name)} rice & curry <b>${money(state.menu.find((f) => f.id === "rice")?.ricePricing?.mains?.[id] ?? m.price)}</b></button>`,
    )
    .join(
      "",
    )}</div></section><section id="menu-list"><div class="menu-heading"><div><p class="eyebrow">SOMETHING FOR EVERY CRAVING</p><h2>What sounds good?</h2></div><label class="search-label"><span class="sr-only">Search meals</span><input id="search" placeholder="Find your favourite…" value="${esc(query)}"></label></div><div class="category-list">${["All", ...new Set(state.menu.map((f) => f.category))].map((c) => `<button data-action="category" data-id="${esc(c)}" class="${category === c ? "selected" : ""}">${esc(c)}</button>`).join("")}</div><div class="shop-food-grid">${foods
    .map((f) => {
      const c = config(f),
        ready = connected && state.settings.open && available(state, f, c);
      return `<article class="shop-food-card"><div class="food-image">${photo(f, c, true)}<button class="save-meal" data-action="favorite" data-id="${f.id}" aria-label="Save ${esc(f.name)}">${user?.favorites?.includes(f.id) ? "♥" : "♡"}</button></div><div class="food-copy"><p class="eyebrow">${esc(f.category)}</p><h3>${esc(f.name)}</h3><p>${esc(f.description)}</p><div class="food-price"><strong>From ${money(minimumPrice(f))}</strong><button class="text-button" data-action="build" data-id="${f.id}">Make it yours</button></div><button class="button quick-add" data-action="quick" data-id="${f.id}" ${!ready ? "disabled" : ""}>${ready ? "Quick add" : connected ? "Unavailable" : "Ordering opens soon"}</button></div></article>`;
    })
    .join(
      "",
    )}</div>${!foods.length ? '<p class="empty-state">No meals found. Try another search.</p>' : ""}</section>${reviewsSection()}`;
}
function basketPage() {
  return `<section class="narrow-section"><p class="eyebrow">SOMETHING DELICIOUS IS COMING</p><h1>Your happy little basket.</h1>${cart.length ? `${cart.map((l, i) => `<article class="basket-line"><div><h3>${esc(food(l.menuId).name)}</h3><p>${esc(configDescription(food(l.menuId), l.config, state))}</p><b>${money(quote(food(l.menuId), l.config).price * l.qty)}</b></div><div class="quantity"><button data-action="qty-minus" data-id="${i}" aria-label="Remove one">−</button><span>${l.qty}</span><button data-action="qty-plus" data-id="${i}" aria-label="Add one">+</button></div></article>`).join("")}<div class="basket-total"><span>Meals subtotal</span><b>${money(total())}</b></div><p class="muted">Delivery fee is shown before you place your order.</p><button class="button primary wide" data-action="checkout">Continue to checkout</button>` : '<div class="empty-state">Your next favourite meal belongs here.<br><button class="button primary" data-action="menu">Explore the menu</button></div>'}</section>`;
}
function build(id) {
  const f = food(id);
  builder = { food: f, c: config(f) };
  builderHtml();
}
function choice(key, value, label, selected) {
  return `<button type="button" class="choice ${selected ? "selected" : ""}" data-action="choice" data-key="${key}" data-id="${esc(value)}">${esc(label)}</button>`;
}
function builderHtml() {
  const { food: f, c } = builder;
  let controls = "";
  if (f.id === "rice") {
    controls += `<h3>Your main curry</h3><div class="choices">${Object.entries(MAINS)
      .map(([id, m]) => choice("main", id, `${m.name} · ${money(f.ricePricing.mains[id])}`, c.main === id))
      .join("")}</div><h3>Your rice</h3><div class="choices">${[
      ["rice", "White · included"],
      ["redrice", "Red · included"],
      ["yellowrice", "Yellow · + " + money(f.ricePricing.yellow)],
    ]
      .map(([id, label]) => choice("rice", id, label, c.rice === id))
      .join(
        "",
      )}</div><h3>Spoon in ${c.main === "veg" ? 5 : 4} included curries</h3><p>${c.curries.length} selected · Included sides have no extra charge.</p><div class="choices">${Object.entries(
      CURRIES,
    )
      .map(
        ([id, v]) =>
          `<button type="button" class="choice ${c.curries.includes(id) ? "selected" : ""}" data-action="side" data-id="${id}" ${connected && !sideAvailable(state, id) ? "disabled" : ""}>${v.emoji} ${esc(v.name)}</button>`,
      )
      .join("")}</div><h3>A little extra?</h3>${Object.entries(MAINS)
      .filter(([id]) => id !== "veg")
      .map(([id, v]) =>
        extraControl("mainExtras", id, v.name, f.ricePricing.mainExtras[id], c.mainExtras[id] || 0),
      )
      .join("")}${Object.entries(CURRIES)
      .map(([id, v]) =>
        extraControl("sideExtras", id, v.name, f.ricePricing.sideExtra, c.sideExtras[id] || 0),
      )
      .join("")}<p class="muted">Single portion · Our rice and curries are already cooked.</p>`;
  } else {
    const variants = mealVariants(f);
    if (variants)
      controls += `<h3>${f.id === "sub" ? "Choose your filling" : "Choose your recipe"}</h3><div class="choices">${Object.entries(
        variants,
      )
        .map(([id, v]) =>
          choice(
            f.id === "sub" ? "filling" : "type",
            id,
            v.name,
            c[f.id === "sub" ? "filling" : "type"] === id,
          ),
        )
        .join("")}</div>`;
    controls += `<h3>Your portion</h3><div class="choices">${Object.entries(f.sizes)
      .map(([size, price]) =>
        choice(
          "size",
          size,
          `${size} · ${money(variants ? variantPrice(f, c[f.id === "sub" ? "filling" : "type"], size) : price)}`,
          c.size === size,
        ),
      )
      .join("")}</div>`;
    if (!["sub", "kottu"].includes(f.id) && !f.custom)
      controls += `<h3>Make it your way</h3><div class="choices">${["Mild", "Medium", "Hot"].map((v) => choice("spice", v, v, c.spice === v)).join("")}</div>${f.extras.map((id) => `<button class="extra-toggle ${c.extras.includes(id) ? "selected" : ""}" data-action="extra-toggle" data-id="${id}"><span>${esc(EXTRAS[id].name)}</span><b>+ ${money(EXTRAS[id].price)} ${c.extras.includes(id) ? "✓" : "+"}</b></button>`).join("")}`;
    if (f.id === "kottu")
      controls += '<p class="muted">Prepared kitchen recipes. Choose your type and portion only.</p>';
  }
  const ready = connected && state.settings.open && available(state, f, c);
  show(
    `<div class="builder-layout"><div class="builder-picture">${photo(f, c, false, true)}<p class="muted">Illustrative serving. Your selections set the ingredients and portion.</p></div><div class="builder-controls"><p class="eyebrow">MADE YOUR WAY</p><h2>${esc(f.name)}</h2>${controls}<button class="button primary wide" data-action="add-built" ${!ready ? "disabled" : ""}>${ready ? "Add to basket · " + money(quote(f, c).price) : "Currently unavailable"}</button></div></div>`,
  );
  syncPhotoPreviews();
}
function extraControl(group, id, name, price, n) {
  return `<div class="extra-row"><span>${esc(name)} <small>+ ${money(price)}</small></span><div class="quantity"><button data-action="extra-minus" data-group="${group}" data-id="${id}" ${n < 1 ? "disabled" : ""}>−</button><span>${n}</span><button data-action="extra-plus" data-group="${group}" data-id="${id}" ${n >= 20 ? "disabled" : ""}>+</button></div></div>`;
}
function add(f, c) {
  if (!connected || !state.settings.open) throw Error("The kitchen is not accepting orders right now.");
  if (!user) {
    auth("login");
    return;
  }
  if (!available(state, f, c)) throw Error("This meal is currently unavailable.");
  const found = cart.find((l) => l.menuId === f.id && JSON.stringify(l.config) === JSON.stringify(c));
  if (found) {
    if (found.qty >= 20) throw Error("Maximum 20 of each meal.");
    found.qty++;
  } else {
    if (cart.length >= 30) throw Error("Your basket can contain up to 30 different meals.");
    cart.push({ menuId: f.id, config: structuredClone(c), qty: 1 });
  }
  pending = null;
  saveCart();
  close();
  render();
  toast("Added to your basket.");
}
function auth(mode = "login") {
  const register = mode === "register",
    forgot = mode === "forgot";
  show(
    `<section class="auth-card"><a class="foody-brand">FOODY</a><p class="eyebrow">YOUR OWN LITTLE CORNER</p><h2>${register ? "Good food starts with you." : forgot ? "Let’s get you back in." : "Welcome back."}</h2><p>${register ? "Create a private account for your meals, saved addresses and order history. We’ll email you a secure link to choose your password." : forgot ? "We’ll send a secure password reset link to your email." : "Your favourites. Your orders. All together."}</p><form id="auth-form" data-mode="${mode}">${register ? '<label>Your name<input name="name" autocomplete="name" maxlength="80" required></label>' : ""}<label>Email<input name="email" type="email" autocomplete="email" required maxlength="254"></label>${!register && !forgot ? '<label>Password<input name="password" type="password" autocomplete="current-password" required maxlength="128"></label>' : ""}<p class="form-error" role="alert"></p><button class="button primary wide">${register ? "Email my sign-up link" : forgot ? "Send reset link" : "Sign in"}</button></form>${mode === "login" ? '<button class="text-button" data-action="auth-forgot">Forgot your password?</button><p>New here? <button class="text-button" data-action="auth-register">Create an account</button></p>' : '<button class="text-button" data-action="auth-login">Back to sign in</button>'}<p class="small muted">By continuing, you agree to our ordering terms and privacy notice. We never collect card numbers in this app.</p></section>`,
  );
}
function actionLink() {
  const params = new URLSearchParams(location.search),
    action = params.get("action"),
    token = params.get("token");
  if (action === "forgot") {
    auth("forgot");
    history.replaceState({}, "", location.pathname);
    return;
  }
  if (["verify", "reset"].includes(action) && token) {
    show(
      `<section class="auth-card"><h2>${action === "verify" ? "Your account, ready for good food." : "Choose your new password."}</h2><p>Use at least 12 characters. A longer, unique password keeps your account private.</p><form id="token-form" data-action-kind="${action}"><input name="token" type="hidden" value="${esc(token)}"><label>New password<input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label><label>Confirm password<input name="confirm" type="password" minlength="12" autocomplete="new-password" required></label><p class="form-error" role="alert"></p><button class="button primary wide">${action === "verify" ? "Verify and create account" : "Update password"}</button></form></section>`,
    );
    history.replaceState({}, "", location.pathname);
  }
}
async function account() {
  if (!user) {
    auth();
    return;
  }
  const id = user.id;
  const [a, o] = await Promise.all([api("/api/account/addresses"), api("/api/account/orders")]);
  if (user?.id !== id) return;
  addresses = a.addresses;
  orders = o.orders;
  page = "account";
  render();
}
function accountPage() {
  if (!user) return '<div class="empty-state">Sign in to see your account.</div>';
  return `<section class="narrow-section"><p class="eyebrow">PRIVATE TO YOU</p><h1>Hello, ${esc(user.name.split(" ")[0])}.</h1><div class="account-grid"><div class="account-panel"><h2>Your details</h2><form id="profile-form"><label>Name<input name="name" value="${esc(user.name)}" maxlength="80" required></label><label>Mobile number<input name="phone" type="tel" value="${esc(user.phone)}" placeholder="0771234567"></label><p class="muted">${esc(user.email)} · Verified email</p><p class="form-error"></p><button class="button primary">Save details</button></form></div><div class="account-panel"><h2>Saved addresses</h2>${addresses.length ? addresses.map((a) => `<div class="saved-address"><b>${esc(a.label)}</b><p>${esc(a.address)}</p><button class="text-button" data-action="delete-address" data-id="${a.id}">Remove address</button></div>`).join("") : "<p>Your delivery addresses will appear here. Save a pin during checkout.</p>"}</div></div><div class="account-panel"><h2>Saved favourites</h2><div class="choices">${
    (user.favorites || [])
      .map((id) => {
        const f = state.menu.find((f) => f.id === id);
        return f ? `<button class="choice" data-action="build" data-id="${id}">${esc(f.name)}</button>` : "";
      })
      .join("") || "<p>Tap the heart on a meal to save it here.</p>"
  }</div></div><div class="account-actions"><button class="button" data-action="change-password">Change password</button><button class="button" data-action="logout">Sign out</button><button class="text-button danger-text" data-action="delete-account">Delete my account</button></div></section>`;
}
async function loadOrders() {
  if (!user) {
    auth();
    return;
  }
  const id = user.id;
  const data = await api("/api/account/orders");
  if (user?.id !== id) return;
  orders = data.orders;
  page = "orders";
  render();
}
function ordersPage() {
  return `<section class="narrow-section"><div class="menu-heading"><div><p class="eyebrow">JUST FOR YOU</p><h1>Your orders.</h1></div><button class="button" data-action="refresh-orders">Refresh</button></div>${orders.length ? orders.map((o) => `<article class="order-ticket"><div class="order-ticket-head"><div><h3>${esc(o.number)}</h3><span class="status-pill">${esc(statusName(o.status))}</span></div><strong>${money(o.total)}</strong></div><p>${esc(o.channel)} · ${esc(new Date(o.createdAt).toLocaleString("en-LK"))}</p><ul>${o.items.map((i) => `<li><b>${i.qty} × ${esc(i.name)}</b><small>${esc(configDescription({ id: i.menuId }, i.config))}</small></li>`).join("")}</ul>${o.address ? `<p>Delivery to ${esc(o.address)}</p>` : ""}<p class="payment-state">${o.payment === "Card" ? "Card payment" : "Cash"} · ${esc(o.paymentStatus)}</p>${o.status === "AwaitingPayment" ? '<p class="muted">Payment confirmation can take a moment. Your order enters the kitchen after verification.</p>' : ""}${o.status === "PaymentReview" ? '<p class="store-notice">Payment needs restaurant review. Please contact the kitchen before paying again.</p>' : ""}${["New", "AwaitingPayment"].includes(o.status) && o.paymentStatus !== "Paid" ? `<button class="text-button" data-action="cancel-order" data-id="${o.id}">Cancel order</button>` : ""}${reviewBlock(o)}<button class="text-button" data-action="reorder" data-id="${o.id}">Order again</button></article>`).join("") : '<div class="empty-state">Your first favourite is waiting. <button class="text-button" data-action="menu">Explore the menu</button></div>'}</section>`;
}
function statusName(value) {
  return (
    {
      AwaitingPayment: "Awaiting card payment",
      New: "Received",
      Preparing: "In the kitchen",
      Ready: "Ready",
      OutForDelivery: "On the way",
      Completed: "Enjoy your meal",
      Cancelled: "Cancelled",
      PaymentReview: "Payment review",
    }[value] || value
  );
}
function reviewBlock(o) {
  if (o.review)
    return `<div class="review-summary"><p><b>Your review</b> · Food ${stars(o.review.food)} · Service ${stars(o.review.service)} · Restaurant ${stars(o.review.restaurant)}</p>${o.review.comment ? `<p class="muted">“${esc(o.review.comment)}”</p>` : ""}${o.review.hidden ? '<p class="small muted">The restaurant has hidden this review from the public page.</p>' : ""}<button class="text-button" data-action="review" data-id="${o.id}">Edit review</button></div>`;
  return o.canReview
    ? `<button class="button" data-action="review" data-id="${o.id}">Rate this order</button>`
    : "";
}
function starInput(name, label, value) {
  return `<fieldset class="star-input"><legend>${label}</legend>${[1, 2, 3, 4, 5]
    .map(
      (n) =>
        `<label><input type="radio" name="${name}" value="${n}" ${value === n ? "checked" : ""} required><span aria-hidden="true">★</span><span class="sr-only">${n} star${n > 1 ? "s" : ""}</span></label>`,
    )
    .join("")}</fieldset>`;
}
function reviewForm(orderId) {
  const o = orders.find((o) => o.id === orderId);
  if (!o) throw Error("This order is no longer available.");
  const r = o.review || {};
  show(
    `<section class="auth-card"><p class="eyebrow">TELL US HOW IT WENT</p><h2>Rate order ${esc(o.number)}</h2><form id="review-form" data-id="${o.id}">${starInput("food", "Food", r.food)}${starInput("service", "Service", r.service)}${starInput("restaurant", "Restaurant", r.restaurant)}<label>Comment (optional)<textarea name="comment" maxlength="500" placeholder="What did you enjoy? What could be better?">${esc(r.comment || "")}</textarea></label><p class="small muted">Your first name and rating are shown on our menu page.</p><p class="form-error" role="alert"></p><button class="button primary wide">${o.review ? "Update review" : "Send review"}</button></form></section>`,
  );
}
function reviewsSection() {
  if (!reviews?.count) return "";
  const a = reviews.averages;
  return `<section class="reviews-section"><div class="menu-heading"><div><p class="eyebrow">WHAT OUR CUSTOMERS SAY</p><h2>Loved by ${reviews.count} ${reviews.count === 1 ? "customer" : "customers"}.</h2></div></div><div class="review-averages"><div><span>Food</span><b>${a.food ?? "–"}</b><small>${stars(a.food)}</small></div><div><span>Service</span><b>${a.service ?? "–"}</b><small>${stars(a.service)}</small></div><div><span>Restaurant</span><b>${a.restaurant ?? "–"}</b><small>${stars(a.restaurant)}</small></div></div><div class="review-list">${reviews.reviews
    .slice(0, 6)
    .map(
      (r) =>
        `<article class="review-card"><p class="review-stars">${stars((r.food + r.service + r.restaurant) / 3)}</p>${r.comment ? `<p>“${esc(r.comment)}”</p>` : ""}<small>${esc(r.name)} · ${esc(new Date(r.createdAt).toLocaleDateString("en-LK"))}</small></article>`,
    )
    .join("")}</div></section>`;
}
async function loadReviews() {
  try {
    reviews = await api("/api/reviews?take=6");
  } catch {
    reviews = null;
  }
}
function checkout() {
  if (!user) {
    auth();
    return;
  }
  if (!cart.length) throw Error("Your basket is empty.");
  pin = null;
  show(
    `<section class="checkout-panel"><p class="eyebrow">ALMOST DELICIOUS</p><h2>How would you like your food?</h2><form id="checkout-form"><div class="choices channel-choice">${["Dine-in", "Takeaway", "Delivery"].map((c, i) => `<label><input type="radio" name="channel" value="${c}" ${i === 1 ? "checked" : ""}>${c}</label>`).join("")}</div><div class="two-inputs"><label>Your name<input name="name" value="${esc(user.name)}" required maxlength="80" autocomplete="name"></label><label>Mobile number<input name="phone" value="${esc(user.phone)}" type="tel" required autocomplete="tel" placeholder="0771234567"></label></div><div id="table-fields" hidden><label>Table number<input name="table" type="number" min="1" max="99"></label></div><div id="delivery-fields" hidden>${addresses.length ? `<label>Saved address<select name="savedAddress"><option value="">Choose a new location</option>${addresses.map((a) => `<option value="${a.id}">${esc(a.label)} · ${esc(a.address)}</option>`).join("")}</select></label>` : ""}<label>Delivery address<textarea name="address" maxlength="400" autocomplete="street-address"></textarea></label><div id="delivery-map" aria-label="Tap to choose your delivery location"></div><p id="pin-details">Tap the map to place your delivery pin.</p><button type="button" class="text-button" data-action="locate">Use my current location</button><label class="checkbox-label"><input type="checkbox" name="saveAddress">Save this delivery address to my account</label></div><h3>Payment</h3><div class="choices"><label><input type="radio" name="payment" value="Cash" checked>Cash / cash on delivery</label><label><input type="radio" name="payment" value="Card" ${!state.settings.onlinePayments ? "disabled" : ""}>Card · secure PayHere checkout</label></div>${!state.settings.onlinePayments ? '<p class="muted">Card checkout is temporarily unavailable.</p>' : ""}<div id="billing-fields" hidden><p class="muted">Enter your billing details. Card numbers and CVV are entered only on PayHere.</p><div class="two-inputs"><label>Billing first name<input name="billingFirstName" maxlength="60" autocomplete="given-name"></label><label>Billing last name<input name="billingLastName" maxlength="60" autocomplete="family-name"></label></div><label>Billing address<input name="billingAddress" maxlength="400" autocomplete="billing street-address"></label><div class="two-inputs"><label>City<input name="billingCity" maxlength="80" autocomplete="billing address-level2"></label><label>Card type<select name="brand"><option value="VISA">Visa</option><option value="MASTER">Mastercard</option><option value="AMEX">American Express</option></select></label></div></div><div class="checkout-summary"><div><span>Meals</span><b>${money(total())}</b></div><div id="delivery-fee-row" hidden><span>Restaurant delivery</span><b>${money(state.settings.deliveryFee)}</b></div><div class="sum-total"><span>Total</span><b id="checkout-total">${money(total())}</b></div></div><p class="small muted">We confirm current prices and ingredient availability before placing your order. Restaurant delivery is available within ${radiusKm()} km of the kitchen.</p><p class="form-error" role="alert"></p><button class="button primary wide" id="place-order">Place order</button></form></section>`,
  );
}
function initMap() {
  if (map) return;
  if (!window.L) {
    $("#pin-details").textContent = "The map could not load. Check your connection and reopen checkout.";
    return;
  }
  map = L.map("delivery-map").setView([state.settings.latitude, state.settings.longitude], 13);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap contributors",
    maxZoom: 19,
  }).addTo(map);
  L.circle([state.settings.latitude, state.settings.longitude], {
    radius: radiusKm() * 1000,
    color: "#ed7853",
    weight: 1,
    fillOpacity: 0.06,
  }).addTo(map);
  L.circleMarker([state.settings.latitude, state.settings.longitude], { radius: 7, color: "#303d33" })
    .bindTooltip("FOODY kitchen")
    .addTo(map);
  map.on("click", (e) => setPin(e.latlng.lat, e.latlng.lng));
  setTimeout(() => map.invalidateSize(), 60);
}
let marker = null;
function setPin(lat, lng) {
  pin = { latitude: lat, longitude: lng };
  if (marker && map) map.removeLayer(marker);
  marker = L.circleMarker([lat, lng], { radius: 10, color: "#ed7853", fillOpacity: 0.9 }).addTo(map);
  const distance = km(lat, lng);
  $("#pin-details").textContent =
    `${distance.toFixed(1)} km from our kitchen · ${distance <= radiusKm() ? "Inside our delivery area" : `Outside our ${radiusKm()} km delivery area`}`;
  $("#pin-details").classList.toggle("danger-text", distance > radiusKm());
}
function km(lat, lng) {
  const r = (n) => (n * Math.PI) / 180,
    a =
      Math.sin(r(lat - state.settings.latitude) / 2) ** 2 +
      Math.cos(r(state.settings.latitude)) *
        Math.cos(r(lat)) *
        Math.sin(r(lng - state.settings.longitude) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
async function submitOrder(form) {
  if (submitting) return;
  submitting = true;
  const button = form.querySelector("#place-order");
  button.disabled = true;
  try {
    const d = new FormData(form),
      channel = d.get("channel"),
      payment = d.get("payment");
    if (channel === "Dine-in" && !/^[1-9][0-9]?$/.test(d.get("table")))
      throw Error("Enter a table number from 1 to 99.");
    if (
      channel === "Delivery" &&
      (!pin || km(pin.latitude, pin.longitude) > radiusKm() || !d.get("address").trim())
    )
      throw Error(`Choose a delivery address and a map pin within ${radiusKm()} km.`);
    const data = {
      name: d.get("name"),
      phone: d.get("phone"),
      channel,
      table: d.get("table") || "",
      address: channel === "Delivery" ? d.get("address") : "",
      latitude: channel === "Delivery" ? pin.latitude : null,
      longitude: channel === "Delivery" ? pin.longitude : null,
      payment,
      items: structuredClone(cart),
      billingFirstName: d.get("billingFirstName"),
      billingLastName: d.get("billingLastName"),
      billingAddress: d.get("billingAddress"),
      billingCity: d.get("billingCity"),
    };
    const fingerprint = JSON.stringify(data);
    if (pending?.fingerprint !== fingerprint)
      pending = { fingerprint, payload: { ...data, clientRequestId: crypto.randomUUID() } };
    const order = await api("/api/orders", { method: "POST", body: pending.payload });
    cart = [];
    saveCart();
    pending = null;
    if (channel === "Delivery" && d.has("saveAddress")) {
      try {
        await api("/api/account/addresses", {
          method: "POST",
          body: { label: "Home", address: data.address, ...pin },
        });
      } catch {
        toast("Order received. Address could not be saved.");
      }
    }
    close();
    await loadOrders();
    if (payment === "Card") {
      try {
        const session = await api("/api/orders/" + order.id + "/payment", {
          method: "POST",
          body: { brand: d.get("brand") },
        });
        location.assign(session.checkoutUrl);
      } catch (e) {
        toast(e.message + " Your order is saved; check its status before paying again.");
      }
    } else toast("Your order is in. The kitchen will take it from here.");
  } catch (e) {
    form.querySelector(".form-error").textContent = e.message;
  } finally {
    submitting = false;
    if (button.isConnected) button.disabled = false;
  }
}
function reorder(orderId) {
  if (!connected || !state.settings.open) throw Error("The kitchen is not accepting orders right now.");
  const o = orders.find((o) => o.id === orderId);
  if (!o) throw Error("This order is no longer available.");
  for (const l of o.items) {
    if (!available(state, food(l.menuId), l.config))
      throw Error("Some items are unavailable. Please choose from the current menu.");
  }
  // Add every line in one go, so a full basket never leaves a half-copied order.
  const next = structuredClone(cart);
  for (const l of o.items) {
    const found = next.find(
      (c) => c.menuId === l.menuId && JSON.stringify(c.config) === JSON.stringify(l.config),
    );
    if (found) found.qty = Math.min(20, found.qty + l.qty);
    else next.push({ menuId: l.menuId, config: structuredClone(l.config), qty: Math.min(20, l.qty) });
  }
  if (next.length > 30) throw Error("Your basket can contain up to 30 different meals.");
  cart = next;
  pending = null;
  saveCart();
  page = "basket";
  render();
  toast("Your previous order is in the basket.");
}
function policy(kind) {
  show(
    `<section class="policy-card"><h2>${kind === "privacy" ? "Your food. Your privacy." : "Ordering, delivery & payments."}</h2>${kind === "privacy" ? "<p>Your verified account gives access to your own orders, saved meals and delivery addresses. Other customers cannot see your details.</p><p>We use your name, phone and delivery location to fulfil orders. Only the restaurant’s authorised owner can manage customer orders. PayHere processes card details on its own checkout page; FOODY does not collect card numbers or CVV.</p><p>You can remove saved addresses or delete your account in Account settings. Active orders must be completed or cancelled first. Contact details are removed when your account is deleted; financial records remain without those contact details.</p>" : "<p>Choose dine-in, takeaway or restaurant delivery. Delivery is available within a ${radiusKm()} km geographic radius of the kitchen; the fee is shown before ordering. A map pin and a complete address are required.</p><p>Cash is collected at the restaurant or on delivery. Card orders enter the kitchen only after payment confirmation from PayHere. A browser return page alone is not proof of payment.</p><p>You can cancel an unpaid order before preparation starts. For paid orders or food already being prepared, contact the restaurant. Any approved card refund is handled through the payment provider. If a payment arrives after an order expires, the restaurant reviews it before fulfilment or refund.</p>"}<button class="button primary" data-action="close">Got it</button></section>`,
  );
}
document.addEventListener("click", async (event) => {
  const b = event.target.closest("[data-action]");
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id;
  try {
    if (a === "close") close();
    else if (a === "menu") {
      page = "menu";
      render();
      window.scrollTo(0, 0);
    } else if (a === "explore") $("#menu-list").scrollIntoView({ behavior: "smooth" });
    else if (a === "category") {
      category = id;
      render();
      $("#menu-list").scrollIntoView();
    } else if (a === "build") build(id);
    else if (a === "quick") add(food(id), config(food(id)));
    else if (a === "quick-rice") {
      const f = food("rice");
      add(f, readyRiceConfig(state, f, id));
    } else if (a === "add-built") add(builder.food, builder.c);
    else if (a === "basket") {
      page = "basket";
      render();
    } else if (a === "checkout") {
      if (user) addresses = (await api("/api/account/addresses")).addresses;
      checkout();
    } else if (a === "account") await account();
    else if (a === "orders" || a === "refresh-orders") await loadOrders();
    else if (a.startsWith("auth-")) auth(a.slice(5));
    else if (a === "choice") {
      builder.c[b.dataset.key] = id;
      if (b.dataset.key === "main" && id !== "veg") builder.c.curries = builder.c.curries.slice(0, 4);
      builderHtml();
    } else if (a === "side") {
      const sides = builder.c.curries;
      if (sides.includes(id)) sides.splice(sides.indexOf(id), 1);
      else if (sides.length < (builder.c.main === "veg" ? 5 : 4)) sides.push(id);
      else throw Error("Your included curries are full. Add an extra portion below.");
      builderHtml();
    } else if (a === "extra-toggle") {
      const extras = builder.c.extras;
      extras.includes(id) ? extras.splice(extras.indexOf(id), 1) : extras.push(id);
      builderHtml();
    } else if (a === "extra-minus" || a === "extra-plus") {
      const group = builder.c[b.dataset.group];
      group[id] = Math.max(0, Math.min(20, (group[id] || 0) + (a === "extra-plus" ? 1 : -1)));
      builderHtml();
    } else if (a === "qty-plus" || a === "qty-minus") {
      cart[id].qty += a === "qty-plus" ? 1 : -1;
      if (cart[id].qty < 1) cart.splice(id, 1);
      else cart[id].qty = Math.min(20, cart[id].qty);
      pending = null;
      saveCart();
      render();
    } else if (a === "favorite") {
      if (!user) {
        auth();
        return;
      }
      const favorites = [...(user.favorites || [])];
      favorites.includes(id) ? favorites.splice(favorites.indexOf(id), 1) : favorites.push(id);
      user = (await api("/api/account/me", { method: "PUT", body: { favorites } })).user;
      render();
    } else if (a === "logout") {
      await api("/api/account/logout", { method: "POST", body: {} });
      setUser(null);
      bearer = "";
      csrf = "";
      page = "menu";
      render();
    } else if (a === "delete-address") {
      await api("/api/account/addresses/" + id, { method: "DELETE" });
      await account();
    } else if (a === "locate") {
      if (!navigator.geolocation) throw Error("Location access is unavailable. Tap the map instead.");
      navigator.geolocation.getCurrentPosition(
        (p) => {
          setPin(p.coords.latitude, p.coords.longitude);
          map.setView([pin.latitude, pin.longitude], 15);
        },
        () => toast("Location access was unavailable. Tap the map to choose your pin."),
        { enableHighAccuracy: true, timeout: 10000 },
      );
    } else if (a === "cancel-order") {
      if (!confirm("Cancel this unpaid order?")) return;
      await api("/api/orders/" + id + "/cancel", { method: "POST", body: {} });
      await loadOrders();
    } else if (a === "review") reviewForm(id);
    else if (a === "reorder") reorder(id);
    else if (a === "privacy" || a === "terms") policy(a);
    else if (a === "change-password")
      show(
        '<section class="auth-card"><h2>Change password</h2><form id="password-form"><label>Current password<input name="currentPassword" type="password" autocomplete="current-password" required></label><label>New password<input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label><p class="form-error"></p><button class="button primary wide">Update password</button></form></section>',
      );
    else if (a === "delete-account")
      show(
        '<section class="auth-card"><h2>Delete your account?</h2><p>Your saved addresses and contact details will be removed. Financial order records remain without your contact details. This cannot be undone.</p><form id="delete-form"><label>Confirm your password<input name="password" type="password" autocomplete="current-password" required></label><p class="form-error"></p><button class="button danger">Delete my account</button></form></section>',
      );
  } catch (e) {
    toast(e.message);
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "search") {
    query = e.target.value;
    const position = e.target.selectionStart;
    render();
    $("#search").focus();
    $("#search").setSelectionRange(position, position);
  }
});
document.addEventListener("change", (e) => {
  if (e.target.name === "channel") {
    const delivery = e.target.value === "Delivery";
    $("#delivery-fields").hidden = !delivery;
    $("#table-fields").hidden = e.target.value !== "Dine-in";
    $("#delivery-fee-row").hidden = !delivery;
    $("#checkout-total").textContent = money(total() + (delivery ? state.settings.deliveryFee : 0));
    if (delivery) initMap();
  }
  if (e.target.name === "payment") $("#billing-fields").hidden = e.target.value !== "Card";
  if (e.target.name === "savedAddress") {
    const a = addresses.find((a) => a.id === e.target.value);
    if (a) {
      $("#checkout-form").elements.address.value = a.address;
      setPin(a.latitude, a.longitude);
      map.setView([a.latitude, a.longitude], 15);
    }
  }
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target,
    button = e.submitter;
  if (form.id === "checkout-form") {
    await submitOrder(form);
    return;
  }
  if (button) button.disabled = true;
  try {
    const d = Object.fromEntries(new FormData(form));
    if (form.id === "auth-form") {
      const mode = form.dataset.mode,
        path = mode === "login" ? "login" : mode === "register" ? "register" : "forgot-password";
      const result = await api("/api/auth/" + path, {
        method: "POST",
        body: { ...d, client: cross ? "mobile" : "web" },
      });
      if (mode === "login") {
        csrf = result.csrf;
        bearer = result.accessToken || "";
        setUser(result.user);
        close();
        render();
        toast("Welcome back, " + user.name.split(" ")[0] + ".");
      } else {
        form.innerHTML = `<div class="success-note">${esc(result.message)}</div><button type="button" class="button" data-action="auth-login">Back to sign in</button>`;
      }
    } else if (form.id === "token-form") {
      if (d.password !== d.confirm) throw Error("Passwords do not match.");
      const result = await api(
        "/api/auth/" + (form.dataset.actionKind === "verify" ? "verify" : "reset-password"),
        { method: "POST", body: d },
      );
      auth();
      toast(result.message);
    } else if (form.id === "profile-form") {
      user = (await api("/api/account/me", { method: "PUT", body: d })).user;
      render();
      toast("Your details are saved.");
    } else if (form.id === "password-form") {
      const r = await api("/api/account/password", { method: "POST", body: d });
      close();
      toast(r.message);
    } else if (form.id === "review-form") {
      const review = await api("/api/orders/" + form.dataset.id + "/review", {
        method: "POST",
        body: {
          food: Number(d.food),
          service: Number(d.service),
          restaurant: Number(d.restaurant),
          comment: d.comment,
        },
      });
      orders = orders.map((o) => (o.id === form.dataset.id ? { ...o, review } : o));
      close();
      render();
      loadReviews();
      toast("Thank you! Your review helps our kitchen.");
    } else if (form.id === "delete-form") {
      await api("/api/account/me", { method: "DELETE", body: d });
      setUser(null);
      bearer = "";
      csrf = "";
      close();
      page = "menu";
      render();
      toast("Your account was deleted.");
    }
  } catch (error) {
    form.querySelector(".form-error").textContent = error.message;
  } finally {
    if (button?.isConnected) button.disabled = false;
  }
});
async function boot() {
  try {
    state = await api("/api/menu");
    connected = true;
  } catch {
    state = await fetch("assets/catalog.json").then((r) => r.json());
    state.settings.open = false;
  }
  try {
    const session = await api("/api/account/me");
    user = session.user;
    csrf = session.csrf;
    loadCart();
  } catch {}
  if (connected) await loadReviews();
  render();
  actionLink();
  if (new URLSearchParams(location.search).has("order") && user) await loadOrders();
}
setInterval(async () => {
  if (!user || page !== "orders" || modal.open || refreshing) return;
  refreshing = true;
  const id = user.id;
  try {
    const data = await api("/api/account/orders");
    if (user?.id === id) {
      orders = data.orders;
      render();
    }
  } catch {
  } finally {
    refreshing = false;
  }
}, 10000);
boot().catch(() => {
  $("#app").innerHTML =
    '<main class="empty-state"><h1>FOODY</h1><p>We’re getting the kitchen ready. Please check back shortly.</p></main>';
});
