import { test } from "node:test";
import assert from "node:assert/strict";
import {
  TODAY,
  seedState,
  migrateState,
  MAINS,
  CURRIES,
  quote,
  defaultConfig,
  readyRiceConfig,
  configDescription,
  burgerLayers,
  totals,
  periodOrders,
  placeOrder,
  transitionOrder,
  adjustStock,
  available,
  csvReport,
  dateAdd,
  distanceKm,
  ORIGIN,
} from "../dist/engine.js";
const details = { name: "Nimali", phone: "0771234567", channel: "Takeaway", payment: "Cash" };
function setup() {
  const s = seedState(),
    f = s.menu.find((f) => f.id === "burger");
  return { s, f, row: { menuId: f.id, config: defaultConfig(f), qty: 1 } };
}
test("sales exclude pending/cancelled orders, delivery, and subtract discounts/refunds", () => {
  const base = {
    status: "Completed",
    paymentStatus: "Paid",
    subtotal: 2000,
    discount: 200,
    refund: 100,
    deliveryFee: 250,
  };
  const t = totals([base, { ...base, paymentStatus: "Pending" }, { ...base, status: "Cancelled" }]);
  assert.equal(t.net, 1700);
  assert.equal(t.delivery, 250);
  assert.equal(t.count, 1);
  assert.equal(t.average, 1700);
});
test("daily, monthly and annual reports only include matching dates", () => {
  const s = {
    orders: [{ date: "2026-11-16" }, { date: "2026-11-15" }, { date: "2026-10-16" }, { date: "2025-11-16" }],
  };
  assert.equal(periodOrders(s, "daily", "2026-11-16").length, 1);
  assert.equal(periodOrders(s, "monthly", "2026-11").length, 2);
  assert.equal(periodOrders(s, "annual", "2026").length, 3);
});
test("large burger uses two patties and a middle half bun; extras are deduplicated", () => {
  const { f } = setup(),
    c = { ...defaultConfig(f), size: "Large", extras: ["cheese", "cheese", "egg"] };
  const q = quote(f, c);
  assert.equal(q.price, 1750);
  assert.equal(q.recipe.buns, 1.5);
  assert.equal(q.recipe.eggs, 1);
  assert.equal(q.recipe.chicken, 0.3);
  const small = burgerLayers(defaultConfig(f)),
    large = burgerLayers(c);
  assert.equal(small.filter((x) => x === "patty").length, 1);
  assert.equal(large.filter((x) => x === "patty").length, 2);
  assert.equal(large.filter((x) => x === "bun-middle").length, 1);
  assert.equal(burgerLayers({ ...c, extras: ["patty"] }).filter((x) => x === "patty").length, 3);
});
test("every main has the requested fixed price for white and red rice", () => {
  const s = seedState(),
    f = s.menu.find((f) => f.id === "rice");
  for (const [main, expected] of Object.entries({
    chicken: 450,
    fish: 450,
    sausage: 400,
    egg: 380,
    veg: 350,
  }))
    for (const rice of ["rice", "redrice"]) {
      const c = { ...readyRiceConfig(s, f, main), rice };
      assert.equal(quote(f, c).price, expected, main + " " + rice);
      assert.equal(quote(f, { ...c, curries: [] }).price, expected);
      assert.equal(quote(f, { ...c, rice: "yellowrice" }).price, expected + 50);
    }
});
test("nonveg includes up to four sides and veg includes up to five without side charges", () => {
  const s = seedState(),
    f = s.menu.find((f) => f.id === "rice"),
    ids = Object.keys(CURRIES);
  for (const main of ["chicken", "fish", "sausage", "egg"]) {
    const c = { ...defaultConfig(f), main, curries: ids.slice(0, 4) };
    assert.equal(quote(f, c).price, MAINS[main].price);
    assert.throws(() => quote(f, { ...c, curries: ids.slice(0, 5) }), /up to 4/);
  }
  const veg = { ...defaultConfig(f), main: "veg", curries: ids.slice(0, 5) };
  assert.equal(quote(f, veg).price, 350);
  assert.throws(() => quote(f, { ...veg, curries: ids.slice(0, 6) }), /up to 5/);
  assert.equal(quote(f, veg).recipe.chicken, undefined);
  assert.equal(quote(f, veg).recipe.eggs, undefined);
  assert.equal(veg.spice, undefined);
});
test("main extras use portion prices and secondary extras cost eighty each", () => {
  const s = seedState(),
    f = s.menu.find((f) => f.id === "rice"),
    c = {
      ...defaultConfig(f),
      rice: "yellowrice",
      mainExtras: { chicken: 1, fish: 1, sausage: 2, egg: 1 },
      sideExtras: { dhal: 2, beans: 1 },
    };
  const q = quote(f, c);
  assert.equal(q.price, 1420);
  assert.equal(q.recipe.sausage, 4);
  assert.equal(q.recipe.eggs, 1);
  assert.equal(q.recipe.chicken, 0.3);
  assert.ok(Math.abs(q.recipe.dhal - 0.18) < 1e-8);
  const description = configDescription(f, c, s);
  assert.match(description, /Chicken meal/);
  assert.match(description, /Yellow rice/);
  assert.match(description, /Extra Sausage ×2/);
  assert.match(description, /Extra Creamy dhal ×2/);
  for (const bad of [
    { mainExtras: { fish: -1 } },
    { mainExtras: { fish: 0.5 } },
    { sideExtras: { chicken: 1 } },
    { main: "unknown" },
    { rice: "invalid" },
  ])
    assert.throws(() => quote(f, { ...defaultConfig(f), ...bad }));
});
test("daily bowls support six, seven or eight choices and reject newly unavailable sides", () => {
  const s = seedState(),
    f = s.menu.find((f) => f.id === "rice"),
    ids = Object.keys(CURRIES);
  assert.equal(ids.length, 8);
  for (const n of [6, 7, 8]) {
    s.curryAvailability = Object.fromEntries(ids.map((id, i) => [id, i < n]));
    assert.equal(Object.values(s.curryAvailability).filter(Boolean).length, n);
    const c = readyRiceConfig(s, f, "veg");
    assert.equal(c.curries.length, 5);
    assert.equal(quote(f, c).price, 350);
  }
  const c = readyRiceConfig(s, f),
    row = { menuId: f.id, config: c, qty: 1 };
  s.curryAvailability[c.curries[0]] = false;
  assert.equal(available(s, f, c), false);
  assert.throws(() => placeOrder(s, [row], details), /no longer available today/);
});
test("rice order snapshots and reserves every paid main and side extra; cancellation restores stock", () => {
  const s = seedState(),
    f = s.menu.find((f) => f.id === "rice"),
    c = {
      ...readyRiceConfig(s, f, "fish"),
      rice: "yellowrice",
      mainExtras: { egg: 1 },
      sideExtras: { dhal: 1 },
    };
  const before = s.stock.map((i) => ({ ...i })),
    o = placeOrder(s, [{ menuId: f.id, config: c, qty: 2 }], details);
  assert.equal(o.subtotal, 1320);
  assert.equal(o.items[0].config.main, "fish");
  assert.equal(s.stock.find((x) => x.id === "eggs").qty, before.find((x) => x.id === "eggs").qty - 2);
  assert.ok(
    Math.abs(s.stock.find((x) => x.id === "dhal").qty - (before.find((x) => x.id === "dhal").qty - 0.24)) <
      1e-8,
  );
  transitionOrder(s, o.id, "Cancelled");
  for (const b of before) assert.equal(s.stock.find((i) => i.id === b.id).qty, b.qty);
});
test("upgrading browser state preserves orders, stock changes and other menu prices", () => {
  const s = seedState();
  s.version = 1;
  delete s.curryAvailability;
  const rice = s.menu.find((f) => f.id === "rice");
  delete rice.ricePricing;
  rice.sizes.Single = 690;
  s.stock = s.stock.filter((i) => !["fish", "sausage", "beans"].includes(i.id));
  s.stock.find((i) => i.id === "chicken").qty = 1.7;
  s.menu[0].sizes.Small = 999;
  const orders = JSON.stringify(s.orders),
    next = migrateState(s);
  assert.equal(next.version, 5);
  assert.equal(JSON.stringify(next.orders), orders);
  assert.equal(next.stock.find((i) => i.id === "chicken").qty, 1.7);
  assert.equal(next.menu[0].sizes.Small, 999);
  assert.equal(next.menu.find((i) => i.id === "rice").ricePricing.mains.chicken, 450);
  assert.ok(next.stock.find((i) => i.id === "fish"));
});
test("order reserves combined ingredient quantities; cancellation restores them", () => {
  const { s, f, row } = setup(),
    before = s.stock.find((x) => x.id === "chicken").qty;
  row.config.extras = ["patty"];
  row.qty = 2;
  const o = placeOrder(s, [row], details);
  assert.equal(o.total, 2800);
  assert.equal(s.stock.find((x) => x.id === "chicken").qty, Math.round((before - 0.6) * 10000) / 10000);
  transitionOrder(s, o.id, "Cancelled");
  assert.equal(s.stock.find((x) => x.id === "chicken").qty, before);
  assert.throws(() => transitionOrder(s, o.id, "Cancelled"));
});
test("insufficient stock, invalid quantities and expired ingredients fail atomically", () => {
  const { s, row } = setup();
  s.stock.find((x) => x.id === "chicken").qty = 0.2;
  const before = JSON.stringify(s);
  assert.throws(() => placeOrder(s, [{ ...row, qty: 2 }], details), /no longer available/);
  assert.equal(JSON.stringify(s), before);
  assert.throws(() => placeOrder(s, [{ ...row, qty: -1 }], details), /between 1 and 20/);
  assert.equal(JSON.stringify(s), before);
  s.stock.find((x) => x.id === "chicken").expires = dateAdd(TODAY, -1);
  assert.equal(available(s, s.menu[0]), false);
  assert.throws(() => placeOrder(s, [row], details), /no longer available/);
});
test("current prices are recalculated at placement and completed cash orders need payment", () => {
  const { s, f, row } = setup();
  f.sizes.Small = 1100;
  const before = totals(periodOrders(s)).net;
  const o = placeOrder(s, [row], details);
  assert.equal(o.total, 1100);
  assert.equal(totals(periodOrders(s)).net, before);
  transitionOrder(s, o.id, "Preparing");
  transitionOrder(s, o.id, "Ready");
  assert.throws(() => transitionOrder(s, o.id, "Completed"), /payment received/);
  o.paymentStatus = "Paid";
  transitionOrder(s, o.id, "Completed");
  assert.equal(totals(periodOrders(s)).net, before + 1100);
});
test("delivery enforces radius and charges separate fee", () => {
  const { s, row } = setup();
  assert.equal(distanceKm(...ORIGIN), 0);
  assert.throws(
    () =>
      placeOrder(s, [row], { ...details, channel: "Delivery", address: "Kandy", location: [7.29, 80.63] }),
    /15 km/,
  );
  const o = placeOrder(s, [row], {
    ...details,
    channel: "Delivery",
    address: "Colombo 02",
    location: ORIGIN,
  });
  assert.equal(o.deliveryFee, 250);
  assert.equal(o.total, o.subtotal + 250);
});
test("kitchen pause and unconnected payment methods reject orders", () => {
  const { s, row } = setup();
  s.open = false;
  assert.throws(() => placeOrder(s, [row], details), /paused/);
  s.open = true;
  assert.throws(() => placeOrder(s, [row], { ...details, payment: "Card" }), /not connected/);
});
test("stock adjustments prevent negative stock, mixed expiry batches and fractional pieces", () => {
  const { s } = setup();
  const buns = s.stock.find((x) => x.id === "buns"),
    n = buns.qty;
  assert.throws(() => adjustStock(s, "buns", "Use", n + 1, buns.expires, ""), /exceed/);
  assert.throws(() => adjustStock(s, "buns", "Receive", 2, dateAdd(buns.expires, 1), ""), /one expiry/);
  assert.throws(() => adjustStock(s, "buns", "Receive", 0.5, buns.expires, ""), /whole-number/);
  adjustStock(s, "buns", "Receive", 10, buns.expires, "Supplier");
  assert.equal(buns.qty, n + 10);
  assert.equal(s.movements[0].kind, "Receive");
});
test("CSV contains completed paid rows with auditable net-sales fields", () => {
  const s = seedState(),
    orders = periodOrders(s),
    csv = csvReport(orders);
  assert.match(csv, /Net sales \(LKR\)/);
  assert.equal(csv.split("\r\n").length, totals(orders).count + 1);
});
