import { test } from "node:test";
import assert from "node:assert/strict";
import {
  seedState,
  migrateState,
  defaultConfig,
  quote,
  available,
  placeOrder,
  transitionOrder,
  configDescription,
} from "../dist/engine.js";
const details = { name: "Nimali", phone: "0771234567", channel: "Takeaway", payment: "Cash" };
test("all supplied submarine filling and size prices are charged exactly", () => {
  const s = seedState(),
    f = s.menu.find((f) => f.id === "sub");
  for (const [filling, prices] of Object.entries({
    bbq: [600, 1000],
    tandoori: [600, 1000],
    masala: [600, 1000],
    sausage: [500, 800],
    veg: [400, 700],
  }))
    for (const [i, size] of ["Small", "Large"].entries())
      assert.equal(quote(f, { filling, size }).price, prices[i], filling + " " + size);
  assert.deepEqual(defaultConfig(f), { filling: "bbq", size: "Small" });
});
test("all supplied kottu recipe and portion prices are charged exactly", () => {
  const f = seedState().menu.find((f) => f.id === "kottu");
  const prices = {
    chicken: [750, 1200],
    egg: [600, 1000],
    veg: [450, 750],
    seafood: [800, 1300],
    "dolphin-chicken": [850, 1300],
    "dolphin-seafood": [900, 1400],
    "cheese-chicken": [900, 1600],
    "cheese-egg": [800, 1200],
    "cheese-veg": [650, 1000],
    "cheese-seafood": [1000, 1750],
  };
  for (const [type, pair] of Object.entries(prices))
    for (const [i, size] of ["Regular", "Full"].entries())
      assert.equal(quote(f, { type, size }).price, pair[i], type + " " + size);
  assert.deepEqual(defaultConfig(f), { type: "chicken", size: "Regular" });
});
test("kottu accepts only its prepared recipe and portion; ingredient addons and spice are rejected", () => {
  const s = seedState(),
    f = s.menu.find((f) => f.id === "kottu"),
    config = defaultConfig(f),
    before = JSON.stringify(s);
  for (const fields of [
    { extras: ["cheese"] },
    { extras: [] },
    { spice: "Hot" },
    { ingredients: ["chicken"] },
    { main: "chicken" },
  ])
    assert.throws(
      () => placeOrder(s, [{ menuId: f.id, config: { ...config, ...fields }, qty: 1 }], details),
      /only type and portion/,
    );
  assert.equal(JSON.stringify(s), before);
  assert.throws(() => quote(f, { type: "dolphin", size: "Regular" }), /available kottu/);
  assert.throws(() => quote(f, { type: "cheese-chicken", size: "Large" }), /portion/);
});
test("vegetarian submarine and veg kottu recipes reserve no meat or egg", () => {
  const s = seedState(),
    sub = s.menu.find((f) => f.id === "sub"),
    kottu = s.menu.find((f) => f.id === "kottu");
  const recipes = [
    quote(sub, { filling: "veg", size: "Large" }).recipe,
    quote(kottu, { type: "veg", size: "Full" }).recipe,
    quote(kottu, { type: "cheese-veg", size: "Full" }).recipe,
  ];
  for (const r of recipes)
    for (const ingredient of ["chicken", "fish", "seafood", "sausage", "eggs"])
      assert.equal(r[ingredient], undefined);
  assert.equal(recipes[0].subroll, 1);
  assert.equal(recipes[0].buns, undefined);
  assert.throws(() => quote(sub, { filling: "burger", size: "Small" }), /available submarine/);
  assert.throws(() => quote(sub, { filling: "bbq", size: "Small", extras: ["egg"] }), /filling and size/);
});
test("seafood and sausage stock, order snapshots and cancellation use the selected recipe", () => {
  const s = seedState(),
    seafood = s.stock.find((i) => i.id === "seafood"),
    sausage = s.stock.find((i) => i.id === "sausage"),
    beforeSea = seafood.qty,
    beforeSausage = sausage.qty;
  const o = placeOrder(
    s,
    [
      { menuId: "kottu", qty: 1, config: { type: "cheese-seafood", size: "Full" } },
      { menuId: "sub", qty: 2, config: { filling: "sausage", size: "Small" } },
    ],
    details,
  );
  assert.equal(o.total, 2750);
  assert.ok(Math.abs(seafood.qty - (beforeSea - 0.225)) < 1e-8);
  assert.equal(sausage.qty, beforeSausage - 4);
  assert.match(configDescription({ id: "kottu" }, o.items[0].config, s), /Cheese Seafood kottu · Full/);
  assert.match(configDescription({ id: "sub" }, o.items[1].config, s), /Devilled sausage · Small/);
  transitionOrder(s, o.id, "Cancelled");
  assert.equal(seafood.qty, beforeSea);
  assert.equal(sausage.qty, beforeSausage);
  seafood.qty = 0;
  assert.equal(
    available(
      s,
      s.menu.find((f) => f.id === "kottu"),
      { type: "dolphin-seafood", size: "Regular" },
    ),
    false,
  );
});
test("version-two data upgrades without rewriting historical receipts or unrelated prices", () => {
  const s = seedState();
  s.version = 2;
  const history = JSON.stringify(s.orders);
  s.menu[0].sizes.Small = 1234;
  s.menu.find((f) => f.id === "rice").ricePricing.mains.chicken = 460;
  s.stock.find((i) => i.id === "chicken").qty = 2.75;
  const next = migrateState(s);
  assert.equal(next.version, 5);
  assert.equal(JSON.stringify(next.orders), history);
  assert.equal(next.menu[0].sizes.Small, 1234);
  assert.equal(next.menu.find((f) => f.id === "rice").ricePricing.mains.chicken, 460);
  assert.equal(next.stock.find((i) => i.id === "chicken").qty, 2.75);
  assert.equal(
    quote(
      next.menu.find((f) => f.id === "sub"),
      { filling: "veg", size: "Small" },
    ).price,
    400,
  );
  next.menu.find((f) => f.id === "sub").variantPrices.veg.Small = 425;
  assert.equal(migrateState(next).menu.find((f) => f.id === "sub").variantPrices.veg.Small, 425);
});
test("fried rice paid extras are added after the recipe portion price", () => {
  const state = seedState(),
    food = state.menu.find((f) => f.id === "friedrice");
  assert.equal(
    quote(food, { type: "chicken", size: "Regular", spice: "Medium", extras: ["egg"] }).price,
    920,
  );
});
test("quick add uses the cheapest portion whatever order the database returns sizes in", () => {
  const s = seedState();
  for (const [id, size, price] of [
    ["burger", "Small", 950],
    ["pizza", "Regular", 1500],
    ["friedrice", "Regular", 800],
    ["kottu", "Regular", 750],
    ["sub", "Small", 600],
  ]) {
    const f = s.menu.find((f) => f.id === id);
    const reversed = { ...f, sizes: Object.fromEntries(Object.entries(f.sizes).reverse()) };
    assert.equal(defaultConfig(reversed).size, size, id);
    assert.equal(quote(reversed).price, price, id);
  }
  const burger = s.menu.find((f) => f.id === "burger");
  assert.equal(defaultConfig({ ...burger, sizes: { Large: 950, Small: 950 } }).size, "Small");
});
