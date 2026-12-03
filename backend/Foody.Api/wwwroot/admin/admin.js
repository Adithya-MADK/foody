"use strict";
const apiBase = (window.FOODY_API_BASE || "").replace(/\/$/, "");
const cross = apiBase && new URL(apiBase).origin !== location.origin;
const $ = (s) => document.querySelector(s),
  esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    ),
  money = (v) => "Rs. " + Number(v || 0).toLocaleString("en-LK"),
  today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
let kitchenMap = null;
let authenticated = false,
  csrf = "",
  bearer = "",
  state = null,
  catalog = null,
  tab = "overview",
  filter = "Active",
  stockFilter = "All",
  report = null,
  refreshing = false,
  customers = null,
  customerSearch = "",
  reviewList = null;
async function api(path, method = "GET", body) {
  const headers = {};
  if (bearer) headers.Authorization = "Bearer " + bearer;
  if (csrf && method !== "GET") headers["X-CSRF-Token"] = csrf;
  if (body && !(body instanceof FormData)) headers["Content-Type"] = "application/json";
  const r = await fetch(apiBase + path, {
    method,
    headers,
    credentials: "include",
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) {
    let d = {};
    try {
      d = await r.json();
    } catch {}
    authenticated = false;
    bearer = "";
    csrf = "";
    if (!$("#login").open) $("#login").showModal();
    throw Error(d.error || "Please sign in.");
  }
  if (!r.ok) {
    let d = {};
    try {
      d = await r.json();
    } catch {}
    throw Error(d.error || "Request failed (" + r.status + ").");
  }
  if (!(r.headers.get("content-type") || "").includes("json"))
    throw Error("Restaurant services are not connected yet. Please contact the restaurant owner.");
  return r.json();
}
function message(e) {
  $("#message").textContent = e?.message || e || "";
}
async function load() {
  if (!authenticated) return;
  if (refreshing) return;
  refreshing = true;
  try {
    [state, catalog] = await Promise.all([api("/api/admin/state"), api("/api/menu")]);
    $("#connection").textContent = "Connected";
    message("");
    render();
  } catch (e) {
    message(e);
    $("#connection").textContent = "Connection interrupted";
  } finally {
    refreshing = false;
  }
}
function pill(text, type = "") {
  return `<span class="pill ${type}">${esc(text)}</span>`;
}
function button(label, action, id = "", cls = "") {
  return `<button class="${cls}" data-action="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
}
function photo(f) {
  if (/^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(f.photo || "")) return apiBase + f.photo;
  if (f.id === "burger") return "/assets/hero-burger.png";
  return (
    "/assets/" +
    (["burger", "pizza", "rice", "friedrice", "bakery", "sub"].includes(f.image) ? f.image : "bakery") +
    ".jpg"
  );
}
function render() {
  if (!state) return;
  document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  $("#title").textContent = {
    overview: "Good food starts here.",
    orders: "A little order in the kitchen.",
    menu: "Meals worth coming back for.",
    stock: "Fresh food. Happy kitchen.",
    reports: "Every meal, accounted for.",
    customers: "The people you cook for.",
    reviews: "What your customers say.",
    settings: "Your kitchen, your way.",
  }[tab];
  if (kitchenMap) {
    kitchenMap.remove();
    kitchenMap = null;
  }
  $("#content").innerHTML = {
    overview,
    orders,
    menu,
    stock,
    reports,
    settings,
    customers: customersTab,
    reviews: reviewsTab,
  }[tab]();
  if (tab === "settings") setupKitchenMap();
}
function overview() {
  const active = state.orders.filter((o) => !["Completed", "Cancelled"].includes(o.status)),
    low = state.stock.filter((s) => s.qty <= s.min || s.expires < today());
  return `<div class="hero"><div><small>A LITTLE ISLAND FLAVOUR</small><h2>Ready for a good food day?</h2><p>${active.length} orders need your kitchen. Keep things fresh, one meal at a time.</p>${button("View kitchen orders", "view-orders", "", "primary")}</div><img src="/assets/hero-burger.png" alt="Fresh chicken burger"></div><div class="grid"><div class="card stat"><small>ACTIVE ORDERS</small><strong>${active.length}</strong></div><div class="card stat"><small>STOCK ALERTS</small><strong>${low.length}</strong></div><div class="card stat"><small>MEALS ON THE MENU</small><strong>${state.menu.filter((f) => f.enabled).length}</strong></div></div><div class="card"><h2>Freshness check</h2>${low.length ? low.map((s) => `<p>${esc(s.emoji)} ${esc(s.name)} · ${s.qty} ${esc(s.unit)} ${pill(s.expires < today() ? "Expired" : s.qty <= 0 ? "Out of stock" : "Running low", "warn")}</p>`).join("") : "<p>All ingredients are looking good.</p>"}</div><p class="muted">All active tickets and the latest 100 historical orders are included. Income reports cover the full selected payment period.</p>`;
}
function orders() {
  const visible = state.orders.filter((o) =>
    filter === "All" || filter === "Active"
      ? !["Completed", "Cancelled"].includes(o.status)
      : o.status === filter,
  );
  const rows = filter === "All" ? state.orders : visible;
  return `<div class="toolbar"><h2>Kitchen tickets</h2><select id="order-filter" style="width:190px">${["Active", "All", "AwaitingPayment", "PaymentReview", "New", "Preparing", "Ready", "OutForDelivery", "Completed", "Cancelled"].map((v) => `<option ${v === filter ? "selected" : ""}>${v}</option>`).join("")}</select></div>${rows.length ? rows.map((o) => `<div class="card"><div class="order-head"><div><h3>${esc(o.number)} ${pill(o.status)}</h3><p>${esc(o.customer)} · ${esc(o.phone)}<br>${esc(o.channel)} ${o.table ? "· Table " + esc(o.table) : ""} · ${esc(new Date(o.createdAt).toLocaleString("en-LK", { timeZone: "Asia/Colombo" }))}</p></div><div><h2>${money(o.total)}</h2>${pill(o.paymentStatus, o.paymentStatus === "Paid" ? "" : "warn")}</div></div>${o.address ? `<p>📍 ${esc(o.address)} ${o.latitude != null ? `<a href="https://www.openstreetmap.org/?mlat=${Number(o.latitude)}&mlon=${Number(o.longitude)}#map=17/${Number(o.latitude)}/${Number(o.longitude)}" target="_blank" rel="noopener">Map</a>` : ""}</p>` : ""}<ul class="order-items">${o.items.map((i) => `<li><strong>${i.qty} × ${esc(i.name)}</strong> · ${money(i.unitPrice * i.qty)}<br><small>${esc(describe(i.config))}</small></li>`).join("")}</ul><div class="actions">${o.payment === "Cash" && o.paymentStatus !== "Paid" && o.status !== "Cancelled" ? button("Record cash received", "paid", o.id, "primary") : ""}${o.status === "New" && (o.payment !== "Card" || o.paymentStatus === "Paid") ? button("Start preparing", "Preparing", o.id, "primary") : o.status === "Preparing" ? button("Mark ready", "Ready", o.id, "primary") : o.status === "Ready" ? button(o.channel === "Delivery" ? "Dispatch delivery" : "Complete order", o.channel === "Delivery" ? "OutForDelivery" : "Completed", o.id, "primary") : o.status === "OutForDelivery" ? button("Complete delivery", "Completed", o.id, "primary") : ""}${["Paid", "PaidReview"].includes(o.paymentStatus) ? button("Record confirmed refund", "refund", o.id, "outline") : ""}${!["Completed", "Cancelled"].includes(o.status) && o.paymentStatus !== "Paid" ? button("Cancel unpaid order", "Cancelled", o.id, "danger") : ""}${o.accountId && o.customer !== "Deleted customer" ? `<button class="outline" data-action="report-customer" data-id="${esc(o.accountId)}" data-order="${esc(o.id)}" data-name="${esc(o.customer)}">Report customer</button>` : ""}</div></div>`).join("") : '<div class="card empty">A quiet moment. New orders will appear here.</div>'}`;
}
function describe(c) {
  const out = [];
  if (c.main) out.push(catalog.mains[c.main]?.name);
  if (c.rice) out.push({ rice: "White rice", redrice: "Red rice", yellowrice: "Yellow rice" }[c.rice]);
  if (c.filling) out.push(catalog.variants.sub[c.filling]?.name);
  if (c.type) out.push(catalog.variants.kottu[c.type]?.name || catalog.variants.friedrice[c.type]?.name);
  out.push(
    c.size,
    c.spice,
    ...(c.curries || []).map((id) => catalog.curries[id]?.name),
    ...(c.extras || []).map((id) => catalog.extras[id]?.name),
  );
  for (const kind of ["main", "side"])
    for (const [id, n] of Object.entries(c[kind + "Extras"] || {}))
      if (n > 0)
        out.push("Extra " + (kind === "main" ? catalog.mains : catalog.curries)[id]?.name + " ×" + n);
  return out.filter(Boolean).join(" · ");
}
function menu() {
  return `<div class="toolbar"><h2>Your food collection</h2>${button("+ Add a new meal", "add-food", "", "primary")}</div><div class="grid">${state.menu.map((f) => `<article class="card meal"><img src="${esc(photo(f))}" alt="${esc(f.name)}"><div class="body"><small>${esc(f.category)}</small><h3>${esc(f.name)}</h3><p>${esc(f.description)}</p><div class="toolbar">${pill(f.enabled ? "On menu" : "Hidden", f.enabled ? "" : "warn")} ${button("Edit meal & photo", "edit-food", f.id, "outline")}</div></div></article>`).join("")}</div>`;
}
function stock() {
  const foods = state.stock.filter(
    (s) =>
      stockFilter === "All" ||
      (stockFilter === "Alerts" ? s.qty <= s.min || s.expires < today() : s.category === stockFilter),
  );
  return `<div class="toolbar"><h2>Food storage</h2><select id="stock-filter" style="width:180px">${["All", "Alerts", ...new Set(state.stock.map((s) => s.category))].map((v) => `<option ${stockFilter === v ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></div><div class="grid">${foods.map((s) => `<article class="card"><div class="stock-title">${esc(s.emoji)}<span>${esc(s.name)}</span></div><p class="muted">${esc(s.category)}</p><div class="stock-qty">${s.qty} <small>${esc(s.unit)}</small></div><div class="progress"><i style="width:${Math.min(100, (s.qty / Math.max(1, s.min * 4)) * 100)}%"></i></div><p>${pill(s.expires < today() ? "Expired" : s.qty <= 0 ? "Out of stock" : s.qty <= s.min ? "Low stock" : "In stock", s.expires < today() ? "bad" : s.qty <= s.min ? "warn" : "")}<br><small>USE BY ${esc(s.expires)}</small></p>${button("Adjust stock", "adjust-stock", s.id, "outline")}</article>`).join("")}</div><div class="card table-scroll"><h2>Recent stock movements</h2><table><thead><tr><th>Ingredient</th><th>Action</th><th>Quantity</th><th>Note</th><th>Time</th></tr></thead><tbody>${state.movements.map((m) => `<tr><td>${esc(state.stock.find((s) => s.id === m.ingredientId)?.name || m.ingredientId)}</td><td>${esc(m.kind)}</td><td>${m.qty}</td><td>${esc(m.note)}</td><td>${esc(new Date(m.createdAt).toLocaleString("en-LK", { timeZone: "Asia/Colombo" }))}</td></tr>`).join("")}</tbody></table></div>`;
}
let reportPeriod = "day",
  reportValue = today();
function reports() {
  return `<div class="card"><div class="toolbar"><h2>Income reports</h2><select id="period" style="width:130px">${["day", "month", "year"].map((v) => `<option ${reportPeriod === v ? "selected" : ""}>${v}</option>`).join("")}</select><input id="period-value" style="width:190px" type="${reportPeriod === "day" ? "date" : reportPeriod === "month" ? "month" : "number"}" value="${esc(reportValue)}">${button("View report", "report", "", "primary")}${button("Download CSV", "csv", "", "outline")}</div><p class="muted">Completed payments and recorded refunds · Sri Lanka payment dates · Net sales exclude delivery fees. Latest 250 matching tickets shown; CSV includes the full period. These are sales figures, not profit.</p></div>${
    report
      ? `<div class="grid">${[
          ["NET SALES", report.net],
          ["DELIVERY COLLECTED", report.delivery],
          ["AVERAGE ORDER", report.average],
        ]
          .map(
            ([label, v]) =>
              `<div class="card stat"><small>${label}</small><strong>${money(v)}</strong></div>`,
          )
          .join(
            "",
          )}</div><div class="card"><p>${report.count} paid sales / recorded refund tickets · Gross ${money(report.gross)} · Discounts ${money(report.discounts)} · Refunds ${money(report.refunds)}</p><div class="table-scroll"><table><thead><tr><th>Order</th><th>Channel</th><th>Sales</th><th>Net delivery</th><th>Net collected</th></tr></thead><tbody>${report.orders.map((o) => `<tr><td>${esc(o.number)}</td><td>${esc(o.channel)}</td><td>${money(o.subtotal - o.discount - o.refund)}</td><td>${money(o.paymentStatus === "Refunded" ? 0 : o.deliveryFee)}</td><td>${money(o.subtotal - o.discount - o.refund + (o.paymentStatus === "Refunded" ? 0 : o.deliveryFee))}</td></tr>`).join("")}</tbody></table></div></div>`
      : '<div class="card empty">Choose a period to see your income report.</div>'
  }`;
}
function stars(n) {
  const r = Math.round(n || 0);
  return "★".repeat(r) + "☆".repeat(5 - r);
}
function customersTab() {
  if (!customers) {
    loadCustomers();
    return '<div class="card empty">Loading customers…</div>';
  }
  return `<div class="toolbar"><h2>Customers</h2><form id="customer-search" class="toolbar"><input name="search" style="width:260px" placeholder="Name, email or phone" value="${esc(customerSearch)}"><button class="outline">Search</button></form></div><p class="muted">Report a customer who abuses orders or staff. A warning is only recorded. A suspension stops sign-in and ordering for up to 90 days. A ban closes the account, removes their personal details and blocks the email from signing up again.</p>${
    customers.length
      ? `<div class="card table-scroll"><table><thead><tr><th>Customer</th><th>Orders</th><th>Cancelled</th><th>Reports</th><th>Status</th><th></th></tr></thead><tbody>${customers
          .map(
            (c) =>
              `<tr><td><b>${esc(c.name)}</b><br><small>${esc(c.email)}${c.phone ? " · " + esc(c.phone) : ""}</small></td><td>${c.orders}</td><td>${c.cancelledOrders}</td><td>${c.reports ? button(c.reports + " report" + (c.reports > 1 ? "s" : ""), "customer-history", c.id, "link") : 0}</td><td>${c.suspended ? pill("Suspended until " + new Date(c.suspendedUntil).toLocaleString("en-LK", { timeZone: "Asia/Colombo" }), "bad") : c.verified ? pill("Active") : pill("Not verified", "warn")}</td><td class="actions">${c.suspended ? button("Lift suspension", "lift-suspension", c.id, "outline") : ""}<button class="danger" data-action="report-customer" data-id="${esc(c.id)}" data-name="${esc(c.name)}">Report</button></td></tr>`,
          )
          .join("")}</tbody></table></div>`
      : '<div class="card empty">No customers found.</div>'
  }`;
}
async function loadCustomers() {
  try {
    customers = (await api("/api/admin/customers?search=" + encodeURIComponent(customerSearch))).customers;
  } catch (e) {
    customers = [];
    message(e);
  }
  if (tab === "customers") render();
}
function reviewsTab() {
  if (!reviewList) {
    loadReviews();
    return '<div class="card empty">Loading reviews…</div>';
  }
  if (!reviewList.length)
    return '<div class="card empty">No reviews yet. They appear after customers rate completed orders.</div>';
  const avg = (key) => (reviewList.reduce((n, r) => n + r[key], 0) / reviewList.length).toFixed(1);
  return `<div class="grid">${[
    ["FOOD", "food"],
    ["SERVICE", "service"],
    ["RESTAURANT", "restaurant"],
  ]
    .map(
      ([label, key]) => `<div class="card stat"><small>${label}</small><strong>${avg(key)} ★</strong></div>`,
    )
    .join("")}</div>${reviewList
    .map(
      (r) =>
        `<div class="card"><div class="order-head"><div><h3>${esc(r.name)} · ${esc(r.orderNumber)} ${r.hidden ? pill("Hidden", "warn") : ""}</h3><p>Food ${stars(r.food)} · Service ${stars(r.service)} · Restaurant ${stars(r.restaurant)}</p></div><small>${esc(new Date(r.createdAt).toLocaleString("en-LK", { timeZone: "Asia/Colombo" }))}</small></div>${r.comment ? `<p>“${esc(r.comment)}”</p>` : ""}<div class="actions">${button(r.hidden ? "Show on website" : "Hide from website", "toggle-review", r.id, "outline")}<button class="danger" data-action="report-customer" data-id="${esc(r.accountId)}" data-order="${esc(r.orderId)}" data-name="${esc(r.name)}">Report customer</button></div></div>`,
    )
    .join("")}`;
}
async function loadReviews() {
  try {
    reviewList = (await api("/api/admin/reviews")).reviews;
  } catch (e) {
    reviewList = [];
    message(e);
  }
  if (tab === "reviews") render();
}
function reportCustomer(id, name, orderId) {
  modal(
    `<h2>Report ${esc(name || "customer")}</h2><p class="muted">Write what happened. The customer sees the reason if they are suspended.</p><label>What happened?<textarea name="reason" minlength="5" maxlength="300" required placeholder="e.g. Placed 3 fake delivery orders and refused to pay"></textarea></label><label>Action<select name="action"><option value="Warning">Warning · record only</option><option value="Suspend">Suspend · temporary ban</option><option value="Ban">Ban · close account permanently</option></select></label><label>Suspension length (days, 1–90)<input type="number" name="days" min="1" max="90" value="7"></label><p class="muted">A ban cannot be undone. The customer's active orders must be completed or cancelled first.</p>`,
    async (d) => {
      const action = d.get("action");
      if (
        action === "Ban" &&
        !confirm("Ban this customer permanently? Their account will be closed and the email blocked.")
      )
        throw Error("Ban cancelled.");
      const r = await api("/api/admin/customers/" + id + "/report", "POST", {
        action,
        reason: d.get("reason"),
        days: action === "Suspend" ? Number(d.get("days")) : null,
        orderId: orderId || null,
      });
      customers = null;
      reviewList = null;
      message(r.message);
    },
  );
}
async function customerHistory(id) {
  const { reports } = await api("/api/admin/customers/" + id + "/reports");
  modal(
    `<h2>Report history</h2>${reports
      .map(
        (r) =>
          `<div class="card"><p>${pill(r.action, r.action === "Warning" || r.action === "Lift" ? "" : "bad")} ${r.days ? r.days + " days · " : ""}${esc(new Date(r.createdAt).toLocaleString("en-LK", { timeZone: "Asia/Colombo" }))}</p><p>${esc(r.reason)}</p></div>`,
      )
      .join("")}`,
    async () => {},
  );
}
function settings() {
  const availability = JSON.parse(state.settings.curryAvailability);
  return `<div class="card"><h2>Today's kitchen</h2><form id="settings-form"><label class="inline"><input name="open" type="checkbox" ${state.settings.open ? "checked" : ""}> Accept new orders</label><label>Restaurant name<input name="name" value="${esc(state.settings.name)}" required maxlength="80"></label><label>Address<textarea name="address" maxlength="400">${esc(state.settings.address)}</textarea></label><div class="two"><label>Kitchen latitude<input type="number" step="any" name="latitude" value="${state.settings.locationConfigured ? state.settings.latitude : ""}" placeholder="Enter actual kitchen latitude" required min="-90" max="90"></label><label>Kitchen longitude<input type="number" step="any" name="longitude" value="${state.settings.locationConfigured ? state.settings.longitude : ""}" placeholder="Enter actual kitchen longitude" required min="-180" max="180"></label></div><p class="muted">Tap your actual kitchen location on the map. The circle shows your ${state.settings.radiusKm} km restaurant delivery area.</p><div id="kitchen-map" style="height:300px;border-radius:15px;margin-bottom:20px"></div><label>Delivery fee (LKR)<input type="number" name="deliveryFee" value="${state.settings.deliveryFee}" min="0" max="10000" required></label><h3>Curries available today</h3><div class="check-list">${Object.entries(
    catalog.curries,
  )
    .map(
      ([id, c]) =>
        `<label class="inline"><input type="checkbox" name="curry-${id}" ${availability[id] ? "checked" : ""}>${esc(c.emoji)} ${esc(c.name)}</label>`,
    )
    .join(
      "",
    )}</div><button class="primary">Save kitchen settings</button></form></div><div class="card"><h2>Delivery & payments</h2><p>Restaurant delivery: ${state.settings.radiusKm} km radius. Cash for dine-in and takeaway; cash on delivery for delivery.</p><p>Card checkout is processed by PayHere when merchant credentials are configured. Restaurant delivery operates within ${state.settings.radiusKm} km. Other providers are not offered.</p></div>`;
}
function modal(html, onSubmit) {
  $("#edit-form").innerHTML =
    html +
    `<div class="toolbar"><button type="button" data-action="close-editor">Cancel</button><button class="primary">Save changes</button></div><p id="edit-error" role="alert"></p>`;
  $("#edit-form").onsubmit = async (e) => {
    e.preventDefault();
    const b = e.submitter;
    b.disabled = true;
    try {
      await onSubmit(new FormData(e.target));
      $("#editor").close();
      await load();
    } catch (err) {
      $("#edit-error").textContent = err.message;
    } finally {
      b.disabled = false;
    }
  };
  $("#editor").showModal();
}
function editFood(id) {
  const f = state.menu.find((f) => f.id === id) || {
    name: "",
    description: "",
    category: "Bakery",
    image: "bakery",
    sizes: { Single: 100 },
    enabled: true,
    custom: true,
  };
  const variants = catalog.variants[id] || {};
  modal(
    `<h2>${id ? "Edit your meal" : "A new kitchen favourite"}</h2><label>Name<input name="name" value="${esc(f.name)}" required maxlength="80"></label><label>Description<textarea name="description" maxlength="400">${esc(f.description)}</textarea></label><div class="two"><label>Category<input name="category" value="${esc(f.category)}" required maxlength="40"></label><label>Default image<select name="image">${["burger", "pizza", "rice", "friedrice", "bakery", "sub"].map((v) => `<option ${f.image === v ? "selected" : ""}>${v}</option>`).join("")}</select></label></div><label>Food photo · JPG, PNG, WebP · up to 8 MB<input name="photoFile" type="file" accept="image/jpeg,image/png,image/webp"></label>${f.photo ? `<label class="inline"><input name="removePhoto" type="checkbox">Remove current uploaded photo</label>` : ""}<label class="inline"><input name="enabled" type="checkbox" ${f.enabled ? "checked" : ""}>Visible on the menu</label><h3>Portion prices</h3>${
      f.custom
        ? `<label>Portions · one per line, e.g. Single=150<textarea name="sizesText" required>${esc(
            Object.entries(f.sizes)
              .map(([s, p]) => s + "=" + p)
              .join("\n"),
          )}</textarea></label>`
        : Object.entries(f.sizes)
            .map(
              ([size, price]) =>
                `<label>${esc(size)}<input type="number" name="size:${esc(size)}" value="${price}" required min="1" max="100000"></label>`,
            )
            .join("")
    }${Object.entries(variants)
      .map(
        ([type, v]) =>
          `<h3>${esc(v.name)}</h3><div class="two">${Object.keys(f.sizes)
            .map(
              (size) =>
                `<label>${esc(size)}<input name="variant:${type}:${size}" type="number" value="${f.variantPrices?.[type]?.[size] ?? f.sizes[size]}" required min="1" max="100000"></label>`,
            )
            .join("")}</div>`,
      )
      .join("")}${
      id === "rice"
        ? `<h3>Rice meal prices</h3>${Object.entries(catalog.mains)
            .map(
              ([key, v]) =>
                `<div class="two"><label>${esc(v.name)} meal<input type="number" name="main:${key}" value="${f.ricePricing.mains[key]}" required min="1"></label>${key !== "veg" ? `<label>Extra main<input type="number" name="main-extra:${key}" value="${f.ricePricing.mainExtras[key]}" required min="1"></label>` : ""}</div>`,
            )
            .join(
              "",
            )}<div class="two"><label>Yellow rice upgrade<input name="yellow" type="number" value="${f.ricePricing.yellow}" required min="0"></label><label>Extra side<input name="sideExtra" type="number" value="${f.ricePricing.sideExtra}" required min="1"></label></div>`
        : ""
    }${f.custom ? `<h3>Stock connection</h3><label>Ingredient / ready-made stock<select name="stockId"><option value="">No stock connection · availability is manual</option>${state.stock.map((s) => `<option value="${s.id}" ${f.recipe?.[s.id] ? "selected" : ""}>${esc(s.name)} (${esc(s.unit)})</option>`).join("")}</select></label><label>Stock used by one base portion<input type="number" name="stockQty" step="any" min="0.001" value="${Object.values(f.recipe || {})[0] || 1}"></label>` : ""}`,
    async (data) => {
      const body = {
        name: data.get("name"),
        description: data.get("description"),
        category: data.get("category"),
        image: data.get("image"),
        enabled: data.has("enabled"),
        sizes: {},
      };
      if (f.custom) {
        for (const line of data
          .get("sizesText")
          .split("\n")
          .filter((v) => v.trim())) {
          const [size, price] = line.split("=");
          body.sizes[size.trim()] = Number(price);
        }
        body.stockId = data.get("stockId");
        body.stockQty = Number(data.get("stockQty"));
      } else for (const size of Object.keys(f.sizes)) body.sizes[size] = Number(data.get("size:" + size));
      if (Object.keys(variants).length) {
        body.variantPrices = {};
        for (const type of Object.keys(variants)) {
          body.variantPrices[type] = {};
          for (const size of Object.keys(f.sizes))
            body.variantPrices[type][size] = Number(data.get(`variant:${type}:${size}`));
        }
      }
      if (id === "rice") {
        body.ricePricing = {
          mains: {},
          mainExtras: {},
          yellow: Number(data.get("yellow")),
          sideExtra: Number(data.get("sideExtra")),
        };
        for (const key of Object.keys(catalog.mains)) {
          body.ricePricing.mains[key] = Number(data.get("main:" + key));
          if (key !== "veg") body.ricePricing.mainExtras[key] = Number(data.get("main-extra:" + key));
        }
      }
      const file = data.get("photoFile");
      if (file?.size) {
        const upload = new FormData();
        upload.set("photo", file);
        body.photo = (await api("/api/admin/photos", "POST", upload)).url;
      } else if (data.has("removePhoto")) body.photo = null;
      await api("/api/admin/menu" + (id ? "/" + id : ""), id ? "PUT" : "POST", body);
    },
  );
}
function adjustStock(id) {
  const s = state.stock.find((s) => s.id === id);
  modal(
    `<h2>${esc(s.emoji)} ${esc(s.name)}</h2><p>${s.qty} ${esc(s.unit)} on hand · expires ${esc(s.expires)}</p><label>Adjustment<select name="kind"><option>Receive</option><option>Use</option><option>Waste</option></select></label><label>Quantity (${esc(s.unit)})<input type="number" name="qty" min="${s.unit === "pcs" ? "1" : "0.001"}" step="${s.unit === "pcs" ? "1" : "0.001"}" required></label><label>Expiry for received stock<input name="expires" type="date" min="${today()}" value="${s.expires}" required></label><p class="muted">One expiry per ingredient. Use or dispose of the old batch before receiving stock with a new expiry. Record waste for prepared food that cannot be returned to storage.</p><label>Note<textarea name="note" maxlength="200"></textarea></label>`,
    async (d) =>
      api("/api/admin/stock/" + id + "/adjust", "POST", {
        kind: d.get("kind"),
        qty: Number(d.get("qty")),
        expires: d.get("expires"),
        note: d.get("note"),
      }),
  );
}
$("#login-form").onsubmit = async (e) => {
  e.preventDefault();
  const d = new FormData(e.target);
  try {
    const r = await api("/api/auth/login", "POST", {
      email: d.get("email"),
      password: d.get("password"),
      client: cross ? "mobile" : "web",
    });
    if (r.user.role !== "Owner") throw Error("This account does not have restaurant access.");
    authenticated = true;
    csrf = r.csrf;
    bearer = r.accessToken || "";
    $("#login").close();
    e.target.password.value = "";
    await load();
  } catch (err) {
    $("#login-error").textContent = err.message;
  }
};
$("#logout").onclick = async () => {
  try {
    await api("/api/account/logout", "POST", {});
  } finally {
    authenticated = false;
    bearer = "";
    csrf = "";
    state = null;
    $("#content").innerHTML = "";
    $("#login").showModal();
  }
};
$("#refresh").onclick = load;
document.addEventListener("click", async (e) => {
  const nav = e.target.closest("[data-tab]");
  if (nav) {
    tab = nav.dataset.tab;
    render();
    return;
  }
  const b = e.target.closest("[data-action]");
  if (!b) return;
  const a = b.dataset.action,
    id = b.dataset.id;
  try {
    if (a === "view-orders") {
      tab = "orders";
      render();
    } else if (a === "edit-food" || a === "add-food") editFood(id);
    else if (a === "report-customer") reportCustomer(id, b.dataset.name, b.dataset.order);
    else if (a === "customer-history") await customerHistory(id);
    else if (a === "lift-suspension") {
      if (!confirm("Lift this customer's suspension now?")) return;
      message((await api("/api/admin/customers/" + id + "/lift", "POST", {})).message);
      customers = null;
      render();
    } else if (a === "toggle-review") {
      const r = reviewList.find((r) => r.id === id);
      await api("/api/admin/reviews/" + id + "/hidden", "POST", { hidden: !r.hidden });
      reviewList = null;
      render();
    } else if (a === "adjust-stock") adjustStock(id);
    else if (a === "close-editor") $("#editor").close();
    else if (a === "report") {
      reportPeriod = $("#period").value;
      reportValue = $("#period-value").value;
      report = await api(
        "/api/admin/reports?period=" + reportPeriod + "&value=" + encodeURIComponent(reportValue),
      );
      render();
    } else if (a === "csv") {
      const r = await fetch(
        apiBase +
          "/api/admin/reports.csv?period=" +
          $("#period").value +
          "&value=" +
          encodeURIComponent($("#period-value").value),
        { credentials: "include", headers: bearer ? { Authorization: "Bearer " + bearer } : {} },
      );
      if (!r.ok) throw Error("Could not download report.");
      const u = URL.createObjectURL(await r.blob()),
        link = document.createElement("a");
      link.href = u;
      link.download = "foody-sales.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    } else if (a === "refund") {
      const reference = prompt(
        "Only after actually refunding through PayHere or returning cash: enter the confirmed refund / receipt reference. This button records the refund; it does not send money.",
      );
      if (!reference) return;
      await api("/api/admin/orders/" + id + "/refund-record", "POST", { reference });
      await load();
    } else if (["paid", "Preparing", "Ready", "OutForDelivery", "Completed", "Cancelled"].includes(a)) {
      if (
        !confirm(
          a === "paid"
            ? "Confirm you have physically received the cash payment?"
            : a === "Cancelled"
              ? "Cancel this unpaid order and release its reserved ingredients? Record any prepared-food waste separately."
              : "Move this order to " + a + "?",
        )
      )
        return;
      await api(
        "/api/admin/orders/" + id + "/" + (a === "paid" ? "paid" : "status"),
        "POST",
        a === "paid" ? {} : { status: a },
      );
      await load();
    }
  } catch (err) {
    message(err);
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "order-filter") {
    filter = e.target.value;
    render();
  }
  if (e.target.id === "stock-filter") {
    stockFilter = e.target.value;
    render();
  }
  if (e.target.id === "period") {
    reportPeriod = e.target.value;
    reportValue =
      reportPeriod === "year"
        ? today().slice(0, 4)
        : reportPeriod === "month"
          ? today().slice(0, 7)
          : today();
    report = null;
    render();
  }
});
document.addEventListener("submit", async (e) => {
  if (e.target.id === "customer-search") {
    e.preventDefault();
    customerSearch = new FormData(e.target).get("search").trim();
    customers = null;
    render();
    return;
  }
  if (e.target.id !== "settings-form") return;
  e.preventDefault();
  const d = new FormData(e.target),
    availability = {};
  for (const id of Object.keys(catalog.curries)) availability[id] = d.has("curry-" + id);
  try {
    await api("/api/admin/settings", "PUT", {
      name: d.get("name"),
      address: d.get("address"),
      open: d.has("open"),
      latitude: Number(d.get("latitude")),
      longitude: Number(d.get("longitude")),
      deliveryFee: Number(d.get("deliveryFee")),
      curryAvailability: availability,
    });
    await load();
    message("Kitchen settings saved.");
  } catch (err) {
    message(err);
  }
});
api("/api/account/me")
  .then((r) => {
    if (r.user.role === "Owner") {
      authenticated = true;
      csrf = r.csrf;
      load();
    } else {
      $("#login").showModal();
    }
  })
  .catch(() => {
    if (!$("#login").open) $("#login").showModal();
  });
setInterval(() => {
  if (
    authenticated &&
    !document.querySelector("dialog[open]") &&
    !document.querySelector("input:focus,textarea:focus,select:focus") &&
    ["overview", "orders", "stock"].includes(tab)
  )
    load();
}, 12000);

function setupKitchenMap() {
  if (!window.L || !document.querySelector("#kitchen-map")) return;
  const settings = state.settings;
  kitchenMap = L.map("kitchen-map").setView([settings.latitude, settings.longitude], 13);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap contributors",
    maxZoom: 19,
  }).addTo(kitchenMap);
  let marker, circle;
  function point(lat, lng) {
    if (marker) kitchenMap.removeLayer(marker);
    if (circle) kitchenMap.removeLayer(circle);
    marker = L.circleMarker([lat, lng], { radius: 8, color: "#ed7853", fillOpacity: 1 }).addTo(kitchenMap);
    circle = L.circle([lat, lng], {
      radius: settings.radiusKm * 1000,
      color: "#ed7853",
      weight: 1,
      fillOpacity: 0.06,
    }).addTo(kitchenMap);
    document.querySelector("[name=latitude]").value = lat.toFixed(6);
    document.querySelector("[name=longitude]").value = lng.toFixed(6);
  }
  if (settings.locationConfigured) point(settings.latitude, settings.longitude);
  kitchenMap.on("click", (event) => point(event.latlng.lat, event.latlng.lng));
}
