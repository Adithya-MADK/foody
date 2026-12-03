import { test } from "node:test";
import assert from "node:assert/strict";
import {
  seedState,
  defaultConfig,
  quote,
  upsertFood,
  foodImage,
  placeOrder,
  transitionOrder,
  migrateState,
} from "../dist/engine.js";
const details = { name: "Nimali", phone: "0771234567", channel: "Takeaway", payment: "Cash" };
test("new menu items can have a photo, category, portions and an optional stock connection", () => {
  const s = seedState(),
    photo = "data:image/webp;base64,YWJj",
    f = upsertFood(s, {
      name: "Chocolate muffin",
      description: "Baked this morning",
      category: "Sweet bakery",
      image: "bakery",
      photo,
      sizes: { Single: 320 },
      stockId: "fishbun",
      stockQty: 1,
    });
  assert.equal(s.menu.at(-1).id, f.id);
  assert.equal(f.custom, true);
  assert.equal(foodImage(f), photo);
  assert.equal(quote(f, defaultConfig(f)).price, 320);
  const before = s.stock.find((i) => i.id === "fishbun").qty,
    o = placeOrder(s, [{ menuId: f.id, config: defaultConfig(f), qty: 2 }], details);
  assert.equal(o.total, 640);
  assert.equal(s.stock.find((i) => i.id === "fishbun").qty, before - 2);
  transitionOrder(s, o.id, "Cancelled");
  assert.equal(s.stock.find((i) => i.id === "fishbun").qty, before);
});
test("editing a food preserves recipes, order history and its identity while replacing its photo", () => {
  const s = seedState(),
    f = s.menu.find((i) => i.id === "burger"),
    history = JSON.stringify(s.orders),
    recipe = JSON.stringify(f.recipe);
  const updated = upsertFood(
    s,
    {
      name: "House Chicken Burger",
      description: "Fresh greens",
      category: "Burgers",
      image: "burger",
      photo: "data:image/png;base64,YWJj",
      sizes: { Small: 975, Large: 1500 },
    },
    f.id,
  );
  assert.equal(updated.id, "burger");
  assert.equal(JSON.stringify(updated.recipe), recipe);
  assert.equal(JSON.stringify(s.orders), history);
  assert.equal(quote(updated, defaultConfig(updated)).price, 975);
  assert.equal(foodImage(updated), "data:image/png;base64,YWJj");
  upsertFood(
    s,
    {
      name: updated.name,
      description: updated.description,
      category: updated.category,
      image: "burger",
      photo: null,
      sizes: updated.sizes,
    },
    f.id,
  );
  assert.equal(foodImage(s.menu.find((i) => i.id === "burger")), "assets/burger.jpg");
});
test("invalid menu edits fail without changing existing menu data", () => {
  const s = seedState(),
    base = { name: "Muffin", description: "", category: "Bakery", image: "bakery", sizes: { Single: 300 } },
    before = JSON.stringify(s.menu);
  for (const invalid of [
    { name: "" },
    { category: "" },
    { sizes: { Single: -1 } },
    { sizes: { Single: 2.5 } },
    { image: "unknown" },
    { photo: "data:text/html;base64,YWJj" },
    { photo: "data:image/webp;base64," + "a".repeat(800001) },
    { stockId: "missing", stockQty: 1 },
  ])
    assert.throws(() => upsertFood(s, { ...base, ...invalid }));
  assert.equal(JSON.stringify(s.menu), before);
});
test("all supplied fried rice prices are used for each recipe and portion", () => {
  const s = seedState(),
    f = s.menu.find((i) => i.id === "friedrice");
  for (const [type, prices] of Object.entries({
    chicken: [800, 1600],
    seafood: [900, 1800],
    sausage: [700, 1400],
    egg: [600, 1200],
  }))
    for (const [i, size] of ["Regular", "Full"].entries())
      assert.equal(quote(f, { ...defaultConfig(f), type, size }).price, prices[i]);
  const egg = quote(f, { ...defaultConfig(f), type: "egg" }).recipe;
  assert.equal(egg.chicken, undefined);
  assert.equal(egg.eggs, 2);
  const before = s.stock.find((i) => i.id === "seafood").qty,
    o = placeOrder(
      s,
      [{ menuId: f.id, qty: 1, config: { ...defaultConfig(f), type: "seafood", size: "Full" } }],
      details,
    );
  assert.equal(o.total, 1800);
  assert.ok(Math.abs(s.stock.find((i) => i.id === "seafood").qty - (before - 0.225)) < 1e-8);
});
test("version four migration preserves photos, custom items, historical records and other prices", () => {
  const s = seedState();
  s.version = 4;
  s.menu[0].photo = "data:image/png;base64,YWJj";
  s.menu[0].sizes.Small = 1100;
  upsertFood(s, {
    name: "New pastry",
    description: "",
    category: "Bakery",
    image: "bakery",
    sizes: { Single: 200 },
  });
  const history = JSON.stringify(s.orders),
    next = migrateState(s);
  assert.equal(next.version, 5);
  assert.equal(JSON.stringify(next.orders), history);
  assert.equal(next.menu[0].sizes.Small, 1100);
  assert.equal(next.menu[0].photo, "data:image/png;base64,YWJj");
  assert.ok(next.menu.find((f) => f.name === "New pastry"));
  assert.equal(next.menu.find((f) => f.id === "friedrice").variantPrices.sausage.Full, 1400);
});
