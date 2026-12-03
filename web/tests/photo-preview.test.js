import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PHOTO_SPRITES } from "../dist/photo-assets.js";
import {
  burgerPhotoParts,
  subPhotoParts,
  ricePhotoParts,
  pizzaPhotoParts,
  photoSceneMarkup,
} from "../dist/photo-preview.js";
import { seedState, readyRiceConfig } from "../dist/engine.js";
test("burger photo layers follow portion size and paid toppings", () => {
  const small = burgerPhotoParts({ size: "Small", extras: [] }),
    large = burgerPhotoParts({ size: "Large", extras: ["cheese", "egg", "patty"] });
  assert.equal(small.filter((p) => p.role === "patty").length, 1);
  assert.equal(small.filter((p) => p.role === "bun-middle").length, 0);
  assert.equal(large.filter((p) => p.role === "patty").length, 3);
  assert.equal(large.filter((p) => p.role === "bun-middle").length, 1);
  assert.ok(large.find((p) => p.sprite === "burger-cheese"));
  assert.ok(large.find((p) => p.sprite === "fried-egg"));
  for (const p of [...small, ...large]) {
    const asset = PHOTO_SPRITES[p.sprite],
      h = (p.width * asset.rect[3]) / asset.rect[2];
    assert.ok(p.y - h / 2 >= 0 && p.y + h / 2 <= 100);
  }
});
test("every submarine swaps its filling photo and keeps its long bread", () => {
  for (const filling of ["bbq", "tandoori", "masala", "sausage", "veg"]) {
    const parts = subPhotoParts({ size: "Large", filling });
    assert.equal(parts.find((p) => p.role === "sub-filling").sprite, "sub-" + filling);
    assert.ok(parts.find((p) => p.sprite === "sub-top"));
    assert.ok(parts.find((p) => p.sprite === "sub-bottom"));
    assert.equal(parts.filter((p) => p.sprite === "burger-patty").length, 0);
  }
  assert.ok(
    subPhotoParts({ size: "Large", filling: "bbq" })[0].width >
      subPhotoParts({ size: "Small", filling: "bbq" })[0].width,
  );
});
test("rice photos show actual rice, main, included sides and extra portion counts", () => {
  const state = seedState(),
    food = state.menu.find((f) => f.id === "rice"),
    config = {
      ...readyRiceConfig(state, food, "fish"),
      rice: "yellowrice",
      mainExtras: { egg: 2 },
      sideExtras: { dhal: 1 },
    };
  const parts = ricePhotoParts(config);
  assert.ok(parts.find((p) => p.sprite === "rice-yellow"));
  assert.ok(parts.find((p) => p.sprite === "main-fish"));
  assert.equal(parts.filter((p) => p.role === "side").length, 4);
  assert.equal(parts.find((p) => p.key === "extra-main-egg").qty, 2);
  assert.equal(parts.find((p) => p.key === "extra-side-dhal").qty, 1);
  const veg = ricePhotoParts(readyRiceConfig(state, food, "veg"));
  assert.equal(veg.filter((p) => p.role === "main").length, 0);
  assert.equal(veg.filter((p) => p.role === "side").length, 5);
});
test("photo preview labels are accurate and camera controls are absent", () => {
  const html = photoSceneMarkup("burger", { size: "Large", extras: ["cheese"] });
  assert.match(html, /PHOTO PREVIEW/);
  assert.match(html, /photo-food\/burger.png/);
  assert.match(html, /<clipPath/);
  assert.doesNotMatch(html, /LIVE 3D|Drag to rotate|scene-control|WebGL|HD/);
  const compact = photoSceneMarkup("sub", { size: "Small", filling: "veg" }, "menu-sub", { compact: true });
  assert.doesNotMatch(compact, /PHOTO PREVIEW/);
});
test("all photographic ingredient coordinates lie inside bundled PNG atlases", () => {
  assert.equal(Object.keys(PHOTO_SPRITES).length, 35);
  for (const [name, asset] of Object.entries(PHOTO_SPRITES)) {
    const [x, y, w, h] = asset.rect;
    assert.ok(
      x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= asset.sheetWidth && y + h <= asset.sheetHeight,
      name,
    );
    const local = new URL("../dist/" + asset.file, import.meta.url);
    const file = fs.readFileSync(
      fs.existsSync(local) ? local : new URL("../../mobile/" + asset.file, import.meta.url),
    );
    assert.equal(file.readUInt32BE(16), asset.sheetWidth);
    assert.equal(file.readUInt32BE(20), asset.sheetHeight);
    assert.equal(file[25], 6, "RGBA transparency for " + name);
  }
});

test("pizza photos grow with portion and add the selected toppings", () => {
  const small = pizzaPhotoParts({ size: "Regular", extras: [] }),
    large = pizzaPhotoParts({ size: "Large", extras: ["cheese", "mushrooms", "patty"] });
  assert.ok(large[0].width > small[0].width);
  assert.equal(large.length, 4);
  assert.ok(large.find((p) => p.sprite === "pizza-chicken"));
});
test("home hero uses a whole editorial food image", () => {
  const source = fs.readFileSync(new URL("../dist/app.js", import.meta.url), "utf8");
  assert.match(source, /assets\/hero-burger.png/);
  assert.doesNotMatch(source, /sceneMarkup\('burger',\{size:'Large',extras:\[\]\},'hero'\)/);
});
