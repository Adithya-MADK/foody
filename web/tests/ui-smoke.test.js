import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
import * as engine from "../dist/engine.js";
import { photoParts, photoSceneMarkup } from "../dist/photo-preview.js";
const catalogue = JSON.parse(
  fs.readFileSync(new URL("../dist/assets/catalog.json", import.meta.url), "utf8"),
);
async function app({ signedIn = false, open = true, orders = [], reviews = null, photos = {} } = {}) {
  const nodes = new Map(),
    events = new Map(),
    data = structuredClone(catalogue);
  data.settings.open = open;
  for (const f of data.menu) if (photos[f.id]) f.photo = photos[f.id];
  const user = {
    id: "customer-a",
    name: "Customer A",
    email: "a@foody.test",
    phone: "0771234567",
    favorites: [],
    role: "Customer",
  };
  const node = () => ({
    innerHTML: "",
    textContent: "",
    open: false,
    classList: { add() {}, remove() {} },
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
    querySelector() {
      return null;
    },
  });
  const document = {
    querySelector(s) {
      if (!nodes.has(s)) nodes.set(s, node());
      return nodes.get(s);
    },
    addEventListener(name, fn) {
      events.set(name, fn);
    },
  };
  const context = vm.createContext({
    ...engine,
    photoParts,
    photoSceneMarkup,
    syncPhotoPreviews() {},
    document,
    window: { FOODY_API_BASE: "", scrollTo() {} },
    location: { origin: "https://foody.test", pathname: "/", search: "" },
    navigator: {},
    history: { replaceState() {} },
    URL,
    URLSearchParams,
    crypto: webcrypto,
    structuredClone,
    sessionStorage: {
      getItem() {
        return null;
      },
      setItem() {},
      removeItem() {},
    },
    setInterval() {},
    setTimeout() {},
    console,
    fetch: async (url) => ({
      ok: !url.includes("/account/me") || signedIn,
      status: url.includes("/account/me") && !signedIn ? 401 : 200,
      headers: {
        get() {
          return "application/json";
        },
      },
      json: async () =>
        url.includes("/menu")
          ? data
          : url.includes("/account/me")
            ? signedIn
              ? { user, csrf: "csrf" }
              : { error: "Please sign in." }
            : url.includes("/api/reviews")
              ? reviews || { count: 0, averages: {}, reviews: [] }
              : { orders },
    }),
  });
  let source = fs
    .readFileSync(new URL("../dist/app.js", import.meta.url), "utf8")
    .replace(/^import[\s\S]*?;\n/gm, "");
  source = source.replace(
    /boot\(\)\.catch\([\s\S]*$/,
    "globalThis.apiForTest={boot,auth,render,build,loadOrders,account,api};",
  );
  vm.runInContext(source, context);
  await context.apiForTest.boot();
  return { nodes, context, api: context.apiForTest };
}
test("public storefront never offers demo data or owner login shortcuts", async () => {
  const { nodes } = await app();
  const html = nodes.get("#app").innerHTML;
  assert.match(html, /FOODY/);
  assert.match(html, /Restaurant sign in/);
  assert.doesNotMatch(
    html,
    /Simulate|Reset demo|admin@rasai|RasaiDemo|PHOTO PREVIEW<\/span>.*hero-editorial/,
  );
  assert.match(html, /assets\/hero-burger.png/);
});
test("closed kitchen disables order actions while keeping the real menu visible", async () => {
  const { nodes } = await app({ open: false });
  const html = nodes.get("#app").innerHTML;
  assert.match(html, /closed for new orders/);
  assert.match(html, /data-action="quick"[^>]*disabled/);
  assert.match(html, /Crispy Chicken Burger/);
});
test("account registration requires email ownership before choosing a password", async () => {
  const { nodes, api } = await app();
  api.auth("register");
  const html = nodes.get("#modal").innerHTML;
  assert.match(html, /Email my sign-up link/);
  assert.doesNotMatch(html, /name="password"/);
  assert.match(html, /private account/);
});
test("signed-in customer account is rendered separately from restaurant administration", async () => {
  const { nodes, api } = await app({ signedIn: true });
  await api.loadOrders();
  const html = nodes.get("#app").innerHTML;
  assert.match(html, /Your orders/);
  assert.doesNotMatch(html, /Record cash received|Receive stock|Daily income/);
});
test("prepared kottu builder offers recipes and portions without custom spice or extras", async () => {
  const { nodes, api } = await app();
  api.build("kottu");
  const html = nodes.get("#modal").innerHTML;
  assert.match(html, /Dolphin/);
  assert.match(html, /Cheese/);
  assert.match(html, /Prepared kitchen recipes/);
  assert.doesNotMatch(html, /data-key="spice"|data-action="extra-toggle"/);
});

const completedOrder = (review = null) => ({
  id: "order-1",
  number: "F2611240001",
  status: "Completed",
  channel: "Takeaway",
  total: 1200,
  createdAt: "2026-11-24T10:00:00Z",
  items: [{ qty: 1, name: "Crispy Chicken Burger", menuId: "burger", config: { size: "Small" } }],
  payment: "Cash",
  paymentStatus: "Paid",
  canReview: true,
  review,
});

test("completed orders can be rated, and an existing review is shown", async () => {
  const { nodes, api } = await app({ signedIn: true, orders: [completedOrder()] });
  await api.loadOrders();
  assert.match(nodes.get("#app").innerHTML, /data-action="review"[^>]*>Rate this order/);

  const reviewed = await app({
    signedIn: true,
    orders: [completedOrder({ food: 5, service: 4, restaurant: 5, comment: "Great & fast" })],
  });
  await reviewed.api.loadOrders();
  const html = reviewed.nodes.get("#app").innerHTML;
  assert.match(html, /Your review/);
  assert.match(html, /Great &amp; fast/);
  assert.match(html, /Edit review/);
});

test("menu shows public review averages when customers have left reviews", async () => {
  const { nodes } = await app({
    reviews: {
      count: 2,
      averages: { food: 4.5, service: 4, restaurant: 5 },
      reviews: [
        {
          id: "r1",
          name: "Nimal",
          food: 5,
          service: 4,
          restaurant: 5,
          comment: "Lovely",
          createdAt: "2026-11-20T10:00:00Z",
        },
      ],
    },
  });
  const html = nodes.get("#app").innerHTML;
  assert.match(html, /Loved by 2 customers/);
  assert.match(html, /Nimal/);
});

test("builder keeps the animated scene even when the owner uploaded a menu photo", async () => {
  const photos = {
    burger: "/uploads/0123456789abcdef0123456789abcdef.jpg",
    kottu: "/uploads/fedcba9876543210fedcba9876543210.jpg",
  };
  const { nodes, api } = await app({ photos });
  assert.match(nodes.get("#app").innerHTML, /uploaded-food/); // menu cards use the real photos

  api.build("burger");
  assert.match(nodes.get("#modal").innerHTML, /data-photo-scene="burger"/);
  assert.doesNotMatch(nodes.get("#modal").innerHTML, /uploaded-food/);

  api.build("kottu"); // no animated scene for kottu, so its real photo is shown
  assert.match(nodes.get("#modal").innerHTML, /uploaded-food/);
});
