import { test } from "node:test";
import assert from "node:assert/strict";
import { createFoodModel, disposeModel } from "../dist/food-scene.js";
import { seedState, readyRiceConfig } from "../dist/engine.js";
import { Box3, Vector3 } from "../dist/assets/vendor/three.module.js";
const roles = (model, role) => {
  let n = 0;
  model.traverse((o) => {
    if (o.userData.role === role) n++;
  });
  return n;
};
test("3D burger models contain the requested actual patty and bun meshes", () => {
  for (const [size, extras, count, middle] of [
    ["Small", [], 1, 0],
    ["Large", [], 2, 1],
    ["Large", ["patty", "cheese", "egg"], 3, 1],
  ]) {
    const model = createFoodModel("burger", { size, extras });
    assert.equal(roles(model, "patty"), count);
    assert.equal(roles(model, "bun-middle"), middle);
    assert.equal(roles(model, "bun-top"), 1);
    assert.equal(roles(model, "bun-bottom"), 1);
    disposeModel(model);
  }
});
test("3D rice plate includes selected main, sides, and separate paid extra portions", () => {
  const s = seedState(),
    food = s.menu.find((f) => f.id === "rice"),
    c = { ...readyRiceConfig(s, food, "fish"), mainExtras: { chicken: 1, egg: 2 }, sideExtras: { dhal: 1 } };
  const model = createFoodModel("rice", c);
  assert.equal(roles(model, "main-fish"), 1);
  assert.equal(roles(model, "extra-main-chicken"), 1);
  assert.equal(roles(model, "extra-main-egg"), 2);
  assert.equal(roles(model, "side-dhal"), 2);
  disposeModel(model);
  const veg = createFoodModel("rice", readyRiceConfig(s, food, "veg"));
  for (const id of ["chicken", "fish", "sausage", "egg"]) assert.equal(roles(veg, "main-" + id), 0);
  assert.equal(roles(veg, "side-pumpkin"), 1);
  disposeModel(veg);
});
test("all supported food models produce finite, bounded 3D geometry", () => {
  const state = seedState();
  for (const food of state.menu.filter((f) => !["fishbun", "eggbun"].includes(f.id))) {
    const config = food.id === "rice" ? readyRiceConfig(state, food) : { size: "Large", extras: food.extras };
    const model = createFoodModel(food.id, config);
    let meshes = 0;
    model.traverse((o) => {
      if (!o.isMesh) return;
      meshes++;
      o.geometry.computeBoundingBox();
      const bounds = o.geometry.boundingBox;
      for (const x of [...bounds.min.toArray(), ...bounds.max.toArray()])
        assert.ok(Number.isFinite(x) && Math.abs(x) < 20, food.id);
    });
    assert.ok(meshes > 5);
    disposeModel(model);
  }
});
test("every submarine filling has a long bread model and no burger patties or round buns", () => {
  for (const filling of ["bbq", "tandoori", "masala", "sausage", "veg"])
    for (const size of ["Small", "Large"]) {
      const model = createFoodModel("sub", { size, filling });
      assert.equal(roles(model, "sub-bread-top"), 1);
      assert.equal(roles(model, "sub-bread-bottom"), 1);
      assert.equal(roles(model, "sub-filling-" + filling), 1);
      assert.equal(roles(model, "patty"), 0);
      assert.equal(roles(model, "bun-top"), 0);
      assert.equal(roles(model, "bun-middle"), 0);
      let bread;
      model.traverse((o) => {
        if (o.userData.role === "sub-bread-top") bread = o;
      });
      model.updateMatrixWorld(true);
      const dimensions = new Box3().setFromObject(bread).getSize(new Vector3());
      assert.ok(dimensions.x > 2.5);
      assert.ok(dimensions.x / dimensions.z > 2.4);
      disposeModel(model);
    }
});
test("Dolphin and Cheese kottu models reflect their selected prepared recipe", () => {
  for (const type of [
    "chicken",
    "egg",
    "veg",
    "seafood",
    "dolphin-chicken",
    "dolphin-seafood",
    "cheese-chicken",
    "cheese-egg",
    "cheese-veg",
    "cheese-seafood",
  ]) {
    const model = createFoodModel("kottu", { type, size: "Regular" });
    assert.equal(roles(model, "kottu-" + type), 1);
    assert.equal(roles(model, "patty"), 0);
    disposeModel(model);
  }
});
test("fried rice recipes have distinct toppings and thousands of separate grains", () => {
  for (const type of ["chicken", "seafood", "sausage", "egg"]) {
    const model = createFoodModel("friedrice", { type, size: "Regular", extras: [] });
    assert.equal(roles(model, "friedrice-" + type), 1);
    let grains;
    model.traverse((o) => {
      if (o.userData.role === "individual-rice-grains") grains = o;
    });
    assert.ok(grains?.isInstancedMesh);
    assert.equal(grains.count, 2400);
    disposeModel(model);
  }
});
test("burger, submarine and rice use textured physical surfaces and organic shapes", () => {
  for (const [id, config] of [
    ["burger", { size: "Large", extras: ["cheese"] }],
    ["sub", { size: "Large", filling: "bbq" }],
    [
      "rice",
      readyRiceConfig(
        seedState(),
        seedState().menu.find((f) => f.id === "rice"),
      ),
    ],
  ]) {
    const model = createFoodModel(id, config);
    let physical = 0,
      maps = 0;
    model.traverse((o) => {
      if (o.material?.isMeshPhysicalMaterial) {
        physical++;
        if (o.material.map && o.material.bumpMap && o.material.roughnessMap) maps++;
      }
    });
    assert.ok(physical > 5, id);
    assert.ok(maps > 5, id);
    disposeModel(model);
  }
});
