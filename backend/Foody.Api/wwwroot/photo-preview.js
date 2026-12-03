import { PHOTO_SPRITES } from "./photo-assets.js";
import { burgerLayers, CURRIES, MAINS, SUB_FILLINGS } from "./engine.js";

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const seen = new Map();
let clipSequence = 0;
export function photoSprite(name, label = "", className = "", attributes = "") {
  const asset = PHOTO_SPRITES[name];
  if (!asset) throw Error("Missing photo ingredient: " + name);
  const [x, y, w, h] = asset.rect,
    clipId = "photo-clip-" + ++clipSequence;
  return `<svg class="photo-sprite ${className}" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="xMidYMid meet" overflow="hidden" role="img" aria-label="${esc(label || name)}" ${attributes}><defs><clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath></defs><image clip-path="url(#${clipId})" href="${asset.file}" x="0" y="0" width="${asset.sheetWidth}" height="${asset.sheetHeight}"/></svg>`;
}
function stackLayout(items) {
  let height = 0;
  const parts = items.map((item, i) => {
    height += item.rise || 0;
    return { ...item, key: item.key || item.role + "-" + i, x: 50, center: height, z: i + 1 };
  });
  const extents = parts.flatMap((p) => {
    const a = PHOTO_SPRITES[p.sprite],
      h = (p.width * a.rect[3]) / a.rect[2];
    return [p.center - h / 2, p.center + h / 2];
  });
  const low = Math.min(...extents),
    high = Math.max(...extents),
    scale = Math.min(1, 86 / (high - low)),
    middle = (high + low) / 2;
  return parts.map((p) => ({ ...p, y: 50 - (p.center - middle) * scale, width: p.width * scale }));
}
export function burgerPhotoParts(config = {}) {
  const large = config.size === "Large",
    width = large ? 81 : 77,
    items = [];
  let patty = 0;
  for (const role of burgerLayers(config)) {
    if (role === "sauce") continue;
    const options = {
      "bun-bottom": {
        sprite: "burger-bottom",
        width: width * 0.97,
        rise: 0,
        label: "Bottom bun with house sauce",
      },
      patty: { sprite: "burger-patty", width: width * 1.02, rise: 9, label: "Crispy chicken patty" },
      "bun-middle": { sprite: "burger-bottom", width: width * 0.94, rise: 7, label: "Middle bun layer" },
      cheese: { sprite: "burger-cheese", width: width * 1.02, rise: 3, label: "Extra melted cheddar" },
      tomato: { sprite: "burger-tomato", width: width, rise: 5, label: "Fresh tomato slices" },
      lettuce: { sprite: "burger-lettuce", width: width * 1.04, rise: 5, label: "Fresh lettuce" },
      egg: { sprite: "fried-egg", width: width * 0.88, rise: 5, label: "Extra fried egg" },
      "bun-top": { sprite: "burger-top", width: width * 0.97, rise: 13, label: "Sesame top bun" },
    }[role];
    items.push({ ...options, role, key: role === "patty" ? "patty-" + ++patty : role });
  }
  return stackLayout(items);
}
export function subPhotoParts(config = {}) {
  const width = config.size === "Large" ? 93 : 84,
    filling = Object.hasOwn(SUB_FILLINGS, config.filling) ? config.filling : "bbq";
  return stackLayout([
    { role: "sub-bottom", sprite: "sub-bottom", width, rise: 0, label: "Long toasted submarine roll" },
    { role: "sub-greens", sprite: "sub-greens", width: width * 0.99, rise: 5, label: "Lettuce and tomatoes" },
    {
      role: "sub-filling",
      key: "filling-" + filling,
      sprite: "sub-" + filling,
      width: width * 0.98,
      rise: 8,
      label: SUB_FILLINGS[filling].name,
    },
    { role: "sub-top", sprite: "sub-top", width, rise: 13, label: "Golden submarine top roll" },
  ]);
}
export function ricePhotoParts(config = {}) {
  const rice =
    { rice: "rice-white", redrice: "rice-red", yellowrice: "rice-yellow" }[config.rice] || "rice-white";
  const parts = [
    {
      key: "plate",
      role: "plate",
      sprite: "plate",
      label: "White dinner plate",
      x: 50,
      y: 50,
      width: 96,
      z: 0,
    },
    {
      key: rice,
      role: "rice",
      sprite: rice,
      label:
        { rice: "White rice", redrice: "Red rice", yellowrice: "Yellow rice" }[config.rice] || "White rice",
      x: 46,
      y: 49,
      width: 47,
      z: 1,
    },
  ];
  if (config.main && config.main !== "veg" && MAINS[config.main])
    parts.push({
      key: "main-" + config.main,
      role: "main",
      sprite: "main-" + config.main,
      label: MAINS[config.main].name + " curry",
      x: 62,
      y: 72,
      width: 29,
      z: 4,
    });
  const positions = [
    [28, 28],
    [61, 26],
    [78, 47],
    [25, 65],
    [51, 78],
  ];
  (config.curries || [])
    .filter((id) => CURRIES[id])
    .forEach((id, i) => {
      const [x, y] = positions[i % 5];
      parts.push({
        key: "side-" + id,
        role: "side",
        sprite: "side-" + id,
        label: CURRIES[id].name,
        x,
        y,
        width: 26,
        z: 3,
      });
    });
  let index = 0;
  for (const [kind, entries] of [
    ["main", config.mainExtras || {}],
    ["side", config.sideExtras || {}],
  ])
    for (const [id, qty] of Object.entries(entries)) {
      if (qty < 1) continue;
      const x = 32 + (index % 4) * 14,
        y = 82 - Math.floor(index / 4) * 11;
      parts.push({
        key: "extra-" + kind + "-" + id,
        role: "extra",
        sprite: kind + "-" + id,
        label: "Extra " + (kind === "main" ? MAINS[id]?.name : CURRIES[id]?.name) + " ×" + qty,
        x,
        y,
        width: 18,
        z: 5,
        qty,
      });
      index++;
    }
  return parts;
}
export function pizzaPhotoParts(config = {}) {
  const width = { Regular: 74, Medium: 83, Large: 91 }[config.size] || 74;
  const parts = [
    {
      key: "pizza-base",
      role: "pizza",
      sprite: "pizza-base",
      label: "Chicken pizza",
      x: 50,
      y: 50,
      width,
      z: 1,
    },
  ];
  const toppings = { cheese: "pizza-cheese", mushrooms: "pizza-mushrooms", patty: "pizza-chicken" };
  for (const id of config.extras || []) {
    if (toppings[id])
      parts.push({
        key: "pizza-extra-" + id,
        role: "pizza-extra",
        sprite: toppings[id],
        label: "Extra " + id,
        x: 50,
        y: 50,
        width: width * 0.65,
        z: parts.length + 1,
      });
  }
  return parts;
}
export function photoParts(foodId, config) {
  return foodId === "burger"
    ? burgerPhotoParts(config)
    : foodId === "sub"
      ? subPhotoParts(config)
      : foodId === "rice"
        ? ricePhotoParts(config)
        : foodId === "pizza"
          ? pizzaPhotoParts(config)
          : [];
}
export function photoSceneMarkup(foodId, config = {}, sceneId = "builder", options = {}) {
  const parts = photoParts(foodId, config),
    compact = !!options.compact;
  const labels = parts
    .filter((p) => !["plate", "rice", "bun-top", "bun-bottom"].includes(p.key))
    .map((p) => p.label)
    .join(", ");
  const body = parts.length
    ? parts
        .map(
          (p) =>
            `<div class="photo-part ${p.role === "cheese" ? "cheese-layer" : ""}" data-photo-key="${p.key}" data-part="${p.role}" style="left:${p.x}%;top:${p.y}%;width:${p.width}%;z-index:${p.z}" aria-label="${esc(p.label)}">${photoSprite(p.sprite, p.label)}${p.qty > 1 ? `<span class="photo-quantity">×${p.qty}</span>` : ""}</div>`,
        )
        .join("")
    : `<img class="photo-whole-meal" src="${esc(options.src || "assets/friedrice.jpg")}" alt="${esc(options.label || "Food serving suggestion")}">`;
  const extras = parts.filter((p) => p.role === "extra");
  return `<div class="photo-scene photo-${foodId === "rice" ? "plate" : foodId === "sub" ? "submarine" : "burger"} ${compact ? "compact" : ""}" data-photo-scene="${esc(foodId)}" data-photo-id="${esc(sceneId)}" aria-label="${esc(options.label || "Your meal photo preview")}"><div class="photo-stage">${body}${foodId === "rice" && !compact ? '<span class="photo-serving-spoon" aria-hidden="true">🥄</span>' : ""}</div>${!compact ? `<span class="photo-preview-badge">PHOTO PREVIEW</span><p class="photo-preview-note">${foodId === "rice" ? "Choose your rice. Spoon in your curries." : "Your ingredients, brought together."}</p><small class="photo-serving-caption">Illustrative food photos · Portions follow your selections</small>` : ""}${foodId === "rice" && extras.length && !compact ? `<div class="photo-extra-list" aria-label="Paid extra portions">${extras.map((p) => `<span>${esc(p.label)}</span>`).join("")}</div>` : ""}<span class="sr-only">${esc(labels)}</span></div>`;
}
export function syncPhotoPreviews() {
  if (typeof document.querySelectorAll !== "function") return;
  const active = new Set();
  for (const host of document.querySelectorAll("[data-photo-scene]")) {
    if (host.closest("dialog") && !host.closest("dialog").open) continue;
    const id = host.dataset.photoId;
    active.add(id);
    const previous = seen.get(id) || new Set(),
      now = new Set();
    let serving = false;
    for (const part of host.querySelectorAll("[data-photo-key]")) {
      const key = part.dataset.photoKey;
      now.add(key);
      if (!previous.has(key)) {
        part.classList.add("ingredient-arriving");
        if (!["plate", "rice-white", "rice-red", "rice-yellow"].includes(key)) serving = true;
      }
    }
    if (serving) host.classList.add("is-serving");
    seen.set(id, now);
  }
  for (const key of seen.keys()) if (!active.has(key)) seen.delete(key);
}
