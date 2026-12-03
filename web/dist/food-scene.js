import * as THREE from "./assets/vendor/three.module.js";
import { RoomEnvironment } from "./assets/vendor/RoomEnvironment.js";
import {
  createFoodMaterials,
  organicGeometry,
  ruffledLeafGeometry,
  meltedCheeseGeometry,
} from "./food-materials.js";
import { burgerLayers, CURRIES, SUB_FILLINGS, KOTTU_TYPES } from "./engine.js";

// Procedural, genuine WebGL models. No remote model or texture downloads.
const TAU = Math.PI * 2;
export function createFoodModel(foodId, config = {}) {
  const root = new THREE.Group(),
    library = createFoodMaterials(),
    materials = library.materials;
  let seed = 25;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const surface = (color) =>
    [0xfaf6e9, 0xd5bc8f].includes(color)
      ? "ceramic"
      : [0xd99f4f, 0xe0b269, 0xd49b4f, 0xd49a50].includes(color)
        ? "bread"
        : [0xf0ca82, 0xf7d89d, 0xfbe5b2].includes(color)
          ? "crumb"
          : [
                0x8e4c29, 0xbc773e, 0x9d5d30, 0x623e28, 0xaa412f, 0x99502c, 0xba4b2f, 0xb47a2e, 0xb43d2e,
              ].includes(color)
            ? "meat"
            : [0xa95e30, 0xca8445, 0x8f623b, 0x65472c].includes(color)
              ? "chicken"
              : [0x6c9b40, 0x88af4d, 0x7fa74a, 0x54883a, 0x5e8b3d, 0x6b8b40, 0x4c8537].includes(color)
                ? "leaf"
                : [0xc85232, 0xe6894c, 0xce593a, 0xe98e57].includes(color)
                  ? "tomato"
                  : [0xf0c254, 0xf3d482, 0xf7dc83, 0xe3bd63].includes(color)
                    ? "cheese"
                    : [0xf5edcf, 0xe5bf56, 0xad7954, 0xd7ac61].includes(color)
                      ? "rice"
                      : [0xe6c58f, 0xd7b277, 0xb13f2d, 0xf7e8c5].includes(color)
                        ? "sauce"
                        : color === 0xd6b373
                          ? "roti"
                          : "vegetable";
  const material = (color) => library.material(surface(color), color);

  const mesh = (geometry, color, parent = root, x = 0, y = 0, z = 0, scale = null) => {
    const m = new THREE.Mesh(geometry, material(color));
    m.position.set(x, y, z);
    if (scale) m.scale.set(...scale);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const sphere = (color, parent, x, y, z, scale) =>
    mesh(organicGeometry(new THREE.SphereGeometry(1, 24, 16), 0.028), color, parent, x, y, z, scale);
  const disk = (r, h, color, parent, y, x = 0, z = 0) =>
    mesh(new THREE.CylinderGeometry(r, r * 0.97, h, 48), color, parent, x, y, z);
  const role = (group, name) => {
    group.userData.role = name;
    return group;
  };
  function plate(radius = 1.8) {
    const profile = [
      [0, 0.01],
      [radius * 0.7, 0.01],
      [radius * 0.8, 0.04],
      [radius * 0.91, 0.14],
      [radius, 0.17],
      [radius, 0.12],
      [radius * 0.91, 0.09],
      [radius * 0.8, -0.04],
      [0, -0.04],
    ]
      .reverse()
      .map(([r, y]) => new THREE.Vector2(r, y));
    mesh(new THREE.LatheGeometry(profile, 64), 0xfaf6e9);
    const ring = mesh(new THREE.TorusGeometry(radius * 0.94, 0.016, 8, 64), 0xd5bc8f, root, 0, 0.155, 0);
    ring.rotation.x = Math.PI / 2;
  }
  function chicken(parent, x, y, z) {
    const chunk = mesh(
      organicGeometry(new THREE.IcosahedronGeometry(1, 2), 0.12),
      0xa95e30,
      parent,
      x,
      y + 0.1,
      z,
      [0.24, 0.145, 0.18],
    );
    chunk.rotation.y = random() * 3;
    for (let i = 0; i < 3; i++) {
      const fibre = mesh(
        new THREE.CapsuleGeometry(0.007, 0.1, 3, 6),
        0xcda675,
        parent,
        x + (i - 1) * 0.025,
        y + 0.22,
        z,
      );
      fibre.rotation.z = 1.2;
      fibre.rotation.y = 0.5;
    }
  }
  function mainPortion(type, parent, x, y, z) {
    if (type === "chicken") {
      chicken(parent, x - 0.1, y, z);
      chicken(parent, x + 0.13, y + 0.04, z + 0.08);
    }
    if (type === "fish") {
      const f = sphere(0x8f623b, parent, x, y + 0.12, z, [0.36, 0.16, 0.2]);
      f.rotation.y = -0.5;
      for (let i = 0; i < 3; i++) {
        const stripe = mesh(
          new THREE.BoxGeometry(0.035, 0.02, 0.3),
          0x65472c,
          parent,
          x - 0.12 + i * 0.1,
          y + 0.267,
          z,
        );
        stripe.rotation.y = -0.5;
      }
    }
    if (type === "sausage")
      for (let i = 0; i < 2; i++) {
        const s = mesh(
          new THREE.CapsuleGeometry(0.08, 0.37, 5, 12),
          0xbd6740,
          parent,
          x - 0.1 + i * 0.2,
          y + 0.1,
          z,
        );
        s.rotation.z = Math.PI / 2;
        s.rotation.y = 0.7;
      }
    if (type === "egg") {
      const white = mesh(
        organicGeometry(new THREE.SphereGeometry(1, 32, 16), 0.06),
        0xfff6d4,
        parent,
        x,
        y + 0.07,
        z,
        [0.3, 0.085, 0.23],
      );
      white.material = library.material("cheese", 0xfff5d4);
      const yolk = sphere(0xf0b531, parent, x, y + 0.15, z, [0.13, 0.05, 0.12]);
      yolk.material = library.material("sauce", 0xeeb332);
    }
  }
  function sidePortion(id, parent, x, y, z, index) {
    const side = CURRIES[id];
    if (!side) return;
    const group = role(new THREE.Group(), "side-" + id);
    group.position.set(x, y, z);
    group.userData.serveKey = "side-" + id + "-" + index;
    parent.add(group);
    const gravy = disk(0.28, 0.035, side.color, group, 0.025);
    gravy.material = library.material("sauce", side.color);
    if (id === "dhal") {
      const lentils = new THREE.InstancedMesh(
          organicGeometry(new THREE.SphereGeometry(1, 8, 6), 0.07),
          library.material("vegetable", 0xd9af42),
          65,
        ),
        dummy = new THREE.Object3D(),
        tint = new THREE.Color();
      for (let i = 0; i < 65; i++) {
        const a = random() * TAU,
          r = Math.sqrt(random()) * 0.25;
        dummy.position.set(Math.cos(a) * r, 0.055 + random() * 0.045, Math.sin(a) * r);
        dummy.scale.set(0.025, 0.014, 0.02);
        dummy.rotation.set(random(), random() * TAU, random());
        dummy.updateMatrix();
        lentils.setMatrixAt(i, dummy.matrix);
        const n = 0.8 + random() * 0.2;
        tint.setRGB(n, n, 0.85 * n);
        lentils.setColorAt(i, tint);
      }
      lentils.castShadow = true;
      lentils.receiveShadow = true;
      group.add(lentils);
    } else if (id === "greens") {
      for (let i = 0; i < 10; i++) {
        const a = random() * TAU,
          r = random() * 0.18,
          leaf = new THREE.Mesh(
            ruffledLeafGeometry(),
            library.material("leaf", i % 2 ? 0x537b35 : 0x72994a, true),
          );
        leaf.material.side = THREE.DoubleSide;
        leaf.scale.setScalar(0.22);
        leaf.position.set(Math.cos(a) * r, 0.06 + random() * 0.05, Math.sin(a) * r);
        leaf.rotation.y = a;
        leaf.castShadow = true;
        group.add(leaf);
      }
    } else if (id === "beans") {
      for (let i = 0; i < 15; i++) {
        const a = random() * TAU,
          r = random() * 0.2,
          bean = mesh(
            organicGeometry(new THREE.CapsuleGeometry(0.025, 0.12, 4, 10), 0.06),
            side.color,
            group,
            Math.cos(a) * r,
            0.07 + random() * 0.055,
            Math.sin(a) * r,
          );
        bean.rotation.z = 1.2;
        bean.rotation.y = a;
      }
    } else if (id === "cabbage") {
      for (let i = 0; i < 16; i++) {
        const a = random() * TAU,
          r = random() * 0.2,
          strip = mesh(
            organicGeometry(new THREE.BoxGeometry(0.12, 0.018, 0.04, 3, 1, 2), 0.09),
            i % 2 ? 0xb5bd80 : 0xd4cd99,
            group,
            Math.cos(a) * r,
            0.07 + random() * 0.055,
            Math.sin(a) * r,
          );
        strip.rotation.set(random() * 0.4, a, random() * 0.3);
      }
    } else {
      for (let i = 0; i < 8; i++) {
        const a = random() * TAU,
          r = random() * 0.2,
          vegetable = mesh(
            organicGeometry(new THREE.BoxGeometry(1, 1, 1, 3, 2, 3), 0.09),
            side.color,
            group,
            Math.cos(a) * r,
            0.09 + random() * 0.03,
            Math.sin(a) * r,
            id === "brinjal" ? [0.08, 0.05, 0.16] : [0.11, 0.08, 0.09],
          );
        vegetable.material = library.material("vegetable", side.color);
        vegetable.rotation.set(random() * 0.3, a, random() * 0.2);
      }
    }
    return group;
  }

  function riceGrains(parent, radius, height, count, color, baseY) {
    const grains = new THREE.InstancedMesh(
        new THREE.CapsuleGeometry(0.011, 0.041, 3, 6),
        library.material("rice", color),
        count,
      ),
      dummy = new THREE.Object3D(),
      tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const angle = random() * TAU,
        r = Math.sqrt(random()) * radius;
      dummy.position.set(
        Math.cos(angle) * r,
        baseY + Math.sqrt(Math.max(0, 1 - (r * r) / (radius * radius))) * height + random() * 0.025,
        Math.sin(angle) * r * 0.94,
      );
      dummy.rotation.set((random() - 0.5) * 0.5, random() * TAU, Math.PI / 2 + (random() - 0.5) * 0.5);
      const scale = 0.8 + random() * 0.4;
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      grains.setMatrixAt(i, dummy.matrix);
      const shade = 0.84 + random() * 0.16;
      tint.setRGB(shade, shade * 0.99, shade * 0.94);
      grains.setColorAt(i, tint);
    }
    grains.userData.role = "individual-rice-grains";
    grains.castShadow = true;
    grains.receiveShadow = true;
    parent.add(grains);
    return grains;
  }
  function friedRice() {
    plate(1.85);
    const group = role(new THREE.Group(), "friedrice-" + (config.type || "chicken"));
    root.add(group);
    sphere(0xc9ad75, group, 0, 0.17, 0, [1.12, 0.34, 1.04]);
    riceGrains(group, 1.12, 0.34, 2400, 0xe1c99a, 0.14);
    for (let i = 0; i < 80; i++) {
      const angle = random() * TAU,
        r = Math.sqrt(random()) * 1.06;
      const veg = mesh(
        organicGeometry(new THREE.BoxGeometry(0.045, 0.035, 0.055), 0.08),
        i % 3 ? 0x6c8941 : 0xcc843c,
        group,
        Math.cos(angle) * r,
        0.2 + Math.sqrt(1 - (r * r) / 1.3) * 0.34,
        Math.sin(angle) * r * 0.94,
      );
      veg.rotation.y = random() * TAU;
    }
    const type = config.type || "chicken";
    if (type === "chicken")
      for (let i = 0; i < 8; i++) {
        const a = i * 2.4;
        chicken(group, Math.cos(a) * 0.75, 0.43, Math.sin(a) * 0.65);
      }
    if (type === "seafood")
      for (let i = 0; i < 8; i++) {
        const a = i * 2.3,
          shrimp = mesh(
            new THREE.TorusGeometry(0.115, 0.045, 10, 20, Math.PI * 1.6),
            0xe5a48c,
            group,
            Math.cos(a) * 0.76,
            0.55,
            Math.sin(a) * 0.65,
          );
        shrimp.rotation.x = Math.PI / 2;
        shrimp.rotation.z = a;
      }
    if (type === "sausage")
      for (let i = 0; i < 12; i++) {
        const a = i * 2.3,
          r = 0.4 + random() * 0.4;
        const slice = mesh(
          new THREE.CylinderGeometry(0.105, 0.105, 0.09, 24),
          0xa9513b,
          group,
          Math.cos(a) * r,
          0.54,
          Math.sin(a) * r,
        );
        slice.rotation.z = 0.2;
        disk(0.075, 0.012, 0xd08f6f, group, 0.594, Math.cos(a) * r, Math.sin(a) * r);
      }
    for (let i = 0; i < (type === "egg" ? 35 : 15); i++) {
      const a = random() * TAU,
        r = random();
      mesh(
        organicGeometry(new THREE.IcosahedronGeometry(1, 1), 0.13),
        0xe9cc83,
        group,
        Math.cos(a) * r,
        0.55,
        Math.sin(a) * r * 0.9,
        [0.05, 0.027, 0.04],
      );
    }
    if (config.extras?.includes("patty"))
      for (let i = 0; i < 4; i++) chicken(group, (random() - 0.5) * 1.3, 0.52, (random() - 0.5) * 1.3);
    if (config.extras?.includes("egg")) mainPortion("egg", group, 0, 0.56, 0);
    if (config.size === "Full") group.scale.set(1.12, 1.14, 1.12);
    root.userData.targetY = 0.24;
  }

  function rice() {
    plate();
    const riceColor =
      config.rice === "yellowrice" ? 0xe5bf56 : config.rice === "redrice" ? 0xad7954 : 0xf5edcf;
    sphere(riceColor, root, 0, 0.16, 0, [0.64, 0.29, 0.64]);
    riceGrains(root, 0.64, 0.27, 1400, riceColor, 0.13);

    const sides = config.curries || [];
    sides.forEach((id, i) => {
      const a = (i / (sides.length || 1)) * TAU + 0.4;
      sidePortion(id, root, Math.cos(a) * 1.05, 0.04, Math.sin(a) * 1.05, 0);
    });
    if (config.main && config.main !== "veg") {
      const group = role(new THREE.Group(), "main-" + config.main);
      group.userData.serveKey = "main-" + config.main;
      root.add(group);
      mainPortion(config.main, group, 0, 0.38, 0);
    }
    let n = 0;
    for (const [id, qty] of Object.entries(config.mainExtras || {}))
      for (let i = 0; i < Math.min(qty, 8); i++) {
        const a = n++ * 1.9;
        const group = role(new THREE.Group(), "extra-main-" + id);
        group.userData.serveKey = "extra-main-" + id + "-" + i;
        root.add(group);
        mainPortion(id, group, Math.cos(a) * 0.7, 0.18, Math.sin(a) * 0.7);
      }
    n = 0;
    for (const [id, qty] of Object.entries(config.sideExtras || {}))
      for (let i = 0; i < Math.min(qty, 8); i++) {
        const a = n++ * 1.7;
        sidePortion(id, root, Math.cos(a) * 1.4, 0.09, Math.sin(a) * 1.4, i + 1);
      }
    root.userData.targetY = 0.1;
  }
  function burger() {
    plate(1.65);
    let height = 0.15;
    for (const layer of burgerLayers(config)) {
      const group = role(new THREE.Group(), layer);
      group.position.y = height;
      root.add(group);
      if (layer === "bun-bottom" || layer === "bun-middle") {
        disk(0.88, layer === "bun-middle" ? 0.17 : 0.24, 0xd49b4f, group, 0.1);
        disk(0.83, 0.035, 0xf0ca82, group, 0.23);
        height += layer === "bun-middle" ? 0.23 : 0.28;
      }
      if (layer === "bun-top") {
        mesh(
          organicGeometry(new THREE.SphereGeometry(1, 48, 24, 0, TAU, 0, Math.PI / 2), 0.025),
          0xd99f4f,
          group,
          0,
          0.035,
          0,
          [0.9, 0.47, 0.9],
        );
        disk(0.87, 0.07, 0xe0b269, group, 0.025);
        for (let i = 0; i < 35; i++) {
          const a = random() * TAU,
            r = Math.sqrt(random()) * 0.79;
          const y = 0.035 + Math.sqrt(1 - (r * r) / 0.81) * 0.47;
          const seedMesh = sphere(
            0xffe8aa,
            group,
            Math.cos(a) * r,
            y,
            Math.sin(a) * r,
            [0.017, 0.012, 0.045],
          );
          seedMesh.rotation.y = random() * TAU;
        }
        height += 0.48;
      }
      if (layer === "patty") {
        mesh(
          organicGeometry(new THREE.CylinderGeometry(0.87, 0.85, 0.23, 64, 3), 0.045),
          0x8e4c29,
          group,
          0,
          0.11,
          0,
        );
        for (let i = 0; i < 15; i++) {
          const a = random() * TAU,
            r = 0.8 + random() * 0.07;
          sphere(
            i % 2 ? 0xbc773e : 0x9d5d30,
            group,
            Math.cos(a) * r,
            0.08 + random() * 0.12,
            Math.sin(a) * r,
            [0.07, 0.06, 0.07],
          );
        }
        height += 0.27;
      }
      if (layer === "lettuce") {
        for (let i = 0; i < 8; i++) {
          const angle = (i / 8) * TAU,
            leaf = new THREE.Mesh(
              ruffledLeafGeometry(),
              library.material("leaf", i % 2 ? 0x65903e : 0x7c9f45, true),
            );
          leaf.material.side = THREE.DoubleSide;
          leaf.position.set(Math.cos(angle) * 0.55, 0.035, Math.sin(angle) * 0.55);
          leaf.rotation.y = -angle;
          leaf.castShadow = true;
          leaf.receiveShadow = true;
          group.add(leaf);
          const vein = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 0.04, 0),
            new THREE.Vector3(0.25, 0.065, 0),
            new THREE.Vector3(0.44, 0.06, 0),
          ]);
          const line = new THREE.Mesh(
            new THREE.TubeGeometry(vein, 10, 0.006, 4, false),
            library.material("leaf", 0xa9bb6d),
          );
          leaf.add(line);
        }
        height += 0.12;
      }

      if (layer === "tomato") {
        disk(0.84, 0.075, 0xc85232, group, 0.04);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          const slice = sphere(
            0xe6894c,
            group,
            Math.cos(a) * 0.45,
            0.082,
            Math.sin(a) * 0.45,
            [0.19, 0.012, 0.1],
          );
          slice.rotation.y = -a;
        }
        height += 0.105;
      }
      if (layer === "cheese") {
        const cheese = new THREE.Mesh(meltedCheeseGeometry(), library.material("cheese", 0xeab955));
        cheese.material.side = THREE.DoubleSide;
        cheese.position.y = 0.025;
        cheese.rotation.y = 0.25;
        cheese.castShadow = true;
        group.add(cheese);
        height += 0.07;
      }

      if (layer === "sauce") {
        disk(0.79, 0.035, 0xe6c58f, group, 0.02);
        height += 0.04;
      }
      if (layer === "egg") {
        sphere(0xfff5db, group, 0, 0.025, 0, [0.83, 0.05, 0.66]);
        sphere(0xf5bd41, group, 0.12, 0.08, 0, [0.32, 0.07, 0.29]);
        height += 0.13;
      }
    }
    root.userData.targetY = height * 0.43;
    root.userData.height = height;
    root.rotation.y = 0.2;
  }
  function submarine() {
    const filling = SUB_FILLINGS[config.filling] || SUB_FILLINGS.bbq;
    const plateStart = root.children.length;
    plate(1.9);
    const platter = new THREE.Group();
    root.children.slice(plateStart).forEach((o) => platter.add(o));
    platter.scale.set(1.23, 1, 0.72);
    root.add(platter);

    function bread(parent, top) {
      const geometry = organicGeometry(new THREE.CapsuleGeometry(0.47, 2.25, 16, 48), 0.015);
      geometry.rotateZ(Math.PI / 2);
      geometry.scale(1, 0.48, 1);
      const positions = geometry.attributes.position,
        colors = [];
      const toast = new THREE.Color(0xc88b3f),
        light = new THREE.Color(0xf0cf8c);
      for (let i = 0; i < positions.count; i++) {
        const y = positions.getY(i),
          shade = Math.min(1, Math.max(0, 0.48 + y * 0.8 + (random() - 0.5) * 0.17));
        const color = toast.clone().lerp(light, shade);
        colors.push(color.r, color.g, color.b);
      }
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      const crust = library.material("bread", 0xffffff, true);
      const roll = new THREE.Mesh(geometry, crust);
      roll.castShadow = true;
      roll.receiveShadow = true;
      parent.add(roll);
      if (top) {
        for (let i = 0; i < 5; i++) {
          const x = -0.95 + i * 0.47;
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(x - 0.08, 0.11, -0.34),
            new THREE.Vector3(x, 0.22, 0),
            new THREE.Vector3(x + 0.08, 0.11, 0.34),
          ]);
          mesh(new THREE.TubeGeometry(curve, 12, 0.018, 6, false), 0xf7d89d, parent);
        }
        for (let i = 0; i < 42; i++) {
          const x = (random() - 0.5) * 2.75,
            z = (random() - 0.5) * 0.55;
          const sesame = sphere(0xfbe5b2, parent, x, 0.218 - Math.abs(z) * 0.18, z, [0.023, 0.01, 0.045]);
          sesame.rotation.y = random() * TAU;
        }
      }
    }
    const bottom = role(new THREE.Group(), "sub-bread-bottom");
    bottom.position.y = 0.31;
    root.add(bottom);
    bread(bottom, false);
    const contents = role(new THREE.Group(), "sub-filling-" + (config.filling || "bbq"));
    contents.position.y = 0.55;
    contents.userData.serveKey = "sub-filling-" + (config.filling || "bbq");
    root.add(contents);
    for (let i = 0; i < 10; i++) {
      const x = -1.25 + i * 0.275;
      const leaf = sphere(i % 2 ? 0x7fa74a : 0x54883a, contents, x, 0.01, 0.12, [0.24, 0.04, 0.32]);
      leaf.rotation.y = i * 0.9;
    }
    for (let i = 0; i < 5; i++) {
      const tomato = disk(0.24, 0.05, 0xce593a, contents, 0.075, -1 + i * 0.5, 0.25);
      tomato.rotation.x = 0.15;
      disk(0.17, 0.013, 0xe98e57, contents, 0.107, -1 + i * 0.5, 0.25);
    }
    if (["bbq", "tandoori", "masala"].includes(config.filling || "bbq"))
      for (let i = 0; i < 16; i++) {
        const x = -1.25 + (i % 8) * 0.35,
          z = i < 8 ? 0.2 : -0.16;
        const piece = mesh(
          new THREE.CapsuleGeometry(0.09, 0.19 + random() * 0.1, 6, 12),
          filling.color,
          contents,
          x,
          0.16 + random() * 0.04,
          z,
        );
        piece.rotation.z = 0.8 + random();
        piece.rotation.y = random() * 2;
        for (let j = 0; j < 2; j++)
          sphere(
            0x623e28,
            contents,
            x + (random() - 0.5) * 0.15,
            0.23,
            z + (random() - 0.5) * 0.1,
            [0.018, 0.008, 0.07],
          );
      }
    if (config.filling === "sausage")
      for (let i = 0; i < 12; i++) {
        const x = -1.18 + (i % 6) * 0.46,
          z = i < 6 ? 0.2 : -0.16;
        const slice = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.15, 20), 0xaa412f, contents, x, 0.14, z);
        slice.rotation.z = 0.35;
        const centre = disk(0.09, 0.01, 0xd77c51, contents, 0.225, x, z);
        centre.rotation.z = 0.35;
      }
    if (config.filling === "veg")
      for (let i = 0; i < 15; i++) {
        const x = -1.25 + (i % 8) * 0.35,
          z = i < 8 ? 0.19 : -0.19;
        if (i % 3 === 0) {
          sphere(0xc8b394, contents, x, 0.15, z, [0.17, 0.08, 0.15]);
          disk(0.055, 0.11, 0xe7d5b8, contents, 0.075, x, z);
        } else {
          const vegetable = mesh(
            new THREE.BoxGeometry(0.24, 0.065, 0.09),
            i % 2 ? 0xb76948 : 0x6b913c,
            contents,
            x,
            0.14,
            z,
          );
          vegetable.rotation.y = i * 0.7;
        }
      }
    for (let i = 0; i < 5; i++) {
      const onion = mesh(
        new THREE.TorusGeometry(0.12, 0.018, 6, 18),
        0xdbc6cf,
        contents,
        -1 + i * 0.5,
        0.23,
        0.31,
      );
      onion.rotation.x = Math.PI / 2;
      onion.rotation.y = 0.2;
    }
    const glazePoints = Array.from(
      { length: 19 },
      (_, i) => new THREE.Vector3(-1.3 + i * 0.145, 0.27, Math.sin(i * 1.2) * 0.24),
    );
    mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(glazePoints), 56, 0.018, 6, false),
      config.filling === "sausage" ? 0xb13f2d : 0xd7b277,
      contents,
    );
    const top = role(new THREE.Group(), "sub-bread-top");
    top.position.set(0, 0.94, -0.17);
    top.rotation.x = -0.32;
    top.userData.serveKey = "sub-bread-top";
    root.add(top);
    bread(top, true);
    root.rotation.y = -0.04;
    if (config.size === "Large") root.scale.x = 1.12;
    root.userData.targetY = 0.5;
  }
  function kottu() {
    plate(1.85);
    sphere(0xb58c50, root, 0, 0.16, 0, [1.18, 0.23, 1.05]);
    const group = role(new THREE.Group(), "kottu-" + (config.type || "chicken"));
    root.add(group);
    const roti = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material(0xd6b373), 260),
      dummy = new THREE.Object3D();
    for (let i = 0; i < 260; i++) {
      const angle = random() * TAU,
        r = Math.sqrt(random()) * 1.12;
      dummy.position.set(
        Math.cos(angle) * r,
        0.16 + Math.sqrt(Math.max(0, 1 - (r * r) / 1.3)) * 0.26 + random() * 0.07,
        Math.sin(angle) * r * 0.9,
      );
      dummy.rotation.set((random() - 0.5) * 0.6, random() * TAU, (random() - 0.5) * 0.4);
      dummy.scale.set(0.12 + random() * 0.11, 0.018, 0.04 + random() * 0.06);
      dummy.updateMatrix();
      roti.setMatrixAt(i, dummy.matrix);
    }
    roti.castShadow = true;
    roti.receiveShadow = true;
    group.add(roti);
    for (let i = 0; i < 55; i++) {
      const angle = random() * TAU,
        r = Math.sqrt(random()) * 1.06;
      const veg = mesh(
        new THREE.BoxGeometry(0.11, 0.025, 0.035),
        i % 3 === 0 ? 0xd68b3c : 0x6b8b40,
        group,
        Math.cos(angle) * r,
        0.36 + random() * 0.07,
        Math.sin(angle) * r * 0.9,
      );
      veg.rotation.y = random() * TAU;
    }
    const type = config.type || "chicken",
      family = KOTTU_TYPES[type]?.family || type,
      protein = type.includes("-") ? type.split("-")[1] : type;
    if (protein === "chicken")
      for (let i = 0; i < 7; i++) {
        const angle = i * 2.4;
        chicken(group, Math.cos(angle) * 0.75, 0.38, Math.sin(angle) * 0.65);
      }
    if (protein !== "veg")
      for (let i = 0; i < 14; i++) {
        const angle = random() * TAU,
          r = random();
        sphere(0xf1d380, group, Math.cos(angle) * r, 0.44, Math.sin(angle) * r * 0.9, [0.06, 0.035, 0.045]);
      }
    if (protein === "seafood")
      for (let i = 0; i < 7; i++) {
        const angle = i * 2.3;
        const prawn = mesh(
          new THREE.TorusGeometry(0.12, 0.05, 8, 16, Math.PI * 1.55),
          0xe8a28a,
          group,
          Math.cos(angle) * 0.8,
          0.49,
          Math.sin(angle) * 0.68,
        );
        prawn.rotation.x = Math.PI / 2;
        prawn.rotation.z = angle;
      }
    if (family === "dolphin" || family === "cheese")
      for (let i = 0; i < 5; i++) {
        const z = -0.7 + i * 0.33;
        const curve = new THREE.CatmullRomCurve3(
          Array.from(
            { length: 9 },
            (_, j) =>
              new THREE.Vector3(-0.8 + j * 0.2, 0.49 + Math.sin(j * 0.6) * 0.025, z + Math.sin(j) * 0.07),
          ),
        );
        mesh(
          new THREE.TubeGeometry(curve, 24, family === "cheese" ? 0.025 : 0.018, 5, false),
          family === "cheese" ? 0xf3d482 : 0xf7e8c5,
          group,
        );
      }
    root.userData.targetY = 0.2;
  }
  function pizza() {
    plate(1.75);
    disk(1.43, 0.17, 0xd49a50, root, 0.15);
    disk(1.3, 0.025, 0xb95132, root, 0.25);
    disk(1.23, 0.04, 0xe3bd63, root, 0.28);
    for (let i = 0; i < 15; i++) {
      const a = random() * TAU,
        r = Math.sqrt(random()) * 1.12;
      chicken(root, Math.cos(a) * r, 0.29, Math.sin(a) * r);
    }
    for (let i = 0; i < 10; i++) {
      const a = random() * TAU,
        r = Math.sqrt(random()) * 1.15;
      sphere(0x5e8b3d, root, Math.cos(a) * r, 0.37, Math.sin(a) * r, [0.08, 0.02, 0.05]);
    }
    if (config.extras?.includes("cheese"))
      for (let i = 0; i < 12; i++)
        mesh(
          new THREE.BoxGeometry(0.15, 0.025, 0.07),
          0xf7dc83,
          root,
          (random() - 0.5) * 1.8,
          0.5,
          (random() - 0.5) * 1.8,
        );
    if (config.extras?.includes("mushrooms"))
      for (let i = 0; i < 7; i++) {
        const x = (random() - 0.5) * 1.8,
          z = (random() - 0.5) * 1.8;
        disk(0.12, 0.07, 0xc5b49b, root, 0.52, x, z);
      }
    if (config.extras?.includes("patty"))
      for (let i = 0; i < 8; i++) chicken(root, (random() - 0.5) * 1.7, 0.48, (random() - 0.5) * 1.7);
    root.userData.targetY = 0.15;
  }
  function bowl() {
    plate();
    sphere(0xd7ac61, root, 0, 0.15, 0, [1.1, 0.33, 1]);
    for (let i = 0; i < 24; i++) {
      const a = random() * TAU,
        r = random();
      sphere(
        i % 3 ? 0x5e8c44 : 0xc17136,
        root,
        Math.cos(a) * r,
        0.28 + random() * 0.15,
        Math.sin(a) * r,
        [0.06, 0.045, 0.05],
      );
    }
    if (config.extras?.includes("egg")) mainPortion("egg", root, 0, 0.48, 0);
    root.userData.targetY = 0.2;
  }
  if (foodId === "rice") rice();
  else if (foodId === "burger") burger();
  else if (foodId === "sub") submarine();
  else if (foodId === "kottu") kottu();
  else if (foodId === "friedrice") friedRice();
  else if (foodId === "pizza") pizza();
  else bowl();
  root.userData.materials = materials;
  return root;
}
export function disposeModel(model) {
  const geometries = new Set(),
    materials = new Set(),
    textures = new Set();
  model.traverse((o) => {
    if (o.geometry) geometries.add(o.geometry);
    if (o.material) {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        materials.add(m);
        for (const key of ["map", "bumpMap", "normalMap", "roughnessMap"]) if (m[key]) textures.add(m[key]);
      }
    }
    if (o.isInstancedMesh) o.dispose();
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  textures.forEach((t) => t.dispose());
}
const scenes = new Map();
class FoodScene {
  constructor(host) {
    this.host = host;
    this.scene = new THREE.Scene();
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.quality = "balanced";
    const room = new RoomEnvironment(this.renderer),
      pmrem = new THREE.PMREMGenerator(this.renderer);
    this.environment = pmrem.fromScene(room, 0.05);
    this.scene.environment = this.environment.texture;
    room.dispose();
    pmrem.dispose();
    const canvas = this.renderer.domElement;
    canvas.className = "food-canvas";
    canvas.tabIndex = 0;
    canvas.setAttribute("role", "img");
    canvas.setAttribute(
      "aria-label",
      "Interactive 3D food preview. Drag or use arrow keys to rotate; plus and minus to zoom.",
    );
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
    this.scene.add(new THREE.HemisphereLight(0xfff8df, 0x747d5a, 1.8));
    const light = new THREE.DirectionalLight(0xffe1af, 3.5);
    light.position.set(-3, 6, 4);
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    Object.assign(light.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 15 });
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.bias = -0.0004;
    light.shadow.normalBias = 0.02;
    this.keyLight = light;
    this.scene.add(light);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 12),
      new THREE.ShadowMaterial({ opacity: 0.16 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.075;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.shadowFloor = floor;
    const fill = new THREE.DirectionalLight(0xffffff, 1.25);
    fill.position.set(3, 2, -3);
    this.scene.add(fill);
    this.yaw = 0.45;
    this.polar = 1.05;
    this.radius = 6.5;
    this.target = new THREE.Vector3(0, 0.8, 0);
    this.pointer = null;
    this.raf = 0;
    this.view = { yaw: this.yaw, polar: this.polar, radius: this.radius };
    this.reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.attach(host);
    canvas.addEventListener("pointerdown", (e) => {
      this.pointer = { x: e.clientX, y: e.clientY, id: e.pointerId };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!this.pointer || e.pointerId !== this.pointer.id) return;
      this.yaw -= (e.clientX - this.pointer.x) * 0.009;
      this.polar = Math.max(0.22, Math.min(1.42, this.polar + (e.clientY - this.pointer.y) * 0.006));
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.draw();
    });
    const release = () => {
      this.pointer = null;
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
    canvas.addEventListener(
      "wheel",
      (e) => {
        if (document.activeElement !== canvas && !e.ctrlKey) return;
        e.preventDefault();
        this.radius = Math.max(4, Math.min(10, this.radius + e.deltaY * 0.006));
        this.draw();
      },
      { passive: false },
    );
    canvas.addEventListener("keydown", (e) => {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-", "0"].includes(e.key)) {
        e.preventDefault();
        this.control(
          e.key === "ArrowLeft"
            ? "left"
            : e.key === "ArrowRight"
              ? "right"
              : e.key === "ArrowUp"
                ? "up"
                : e.key === "ArrowDown"
                  ? "down"
                  : e.key === "-"
                    ? "out"
                    : e.key === "0"
                      ? "reset"
                      : "in",
        );
      }
    });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
  }
  attach(host) {
    if (this.host !== host) {
      this.resizeObserver?.disconnect();
      this.host = host;
      this.resizeObserver?.observe(host);
    }
    host.appendChild(this.renderer.domElement);
    host.classList.add("scene-ready");
    this.reflectQuality();
    this.resize();
  }
  resize() {
    const rect = this.host.getBoundingClientRect();
    const w = Math.max(1, rect.width),
      h = Math.max(1, rect.height);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.draw();
  }
  update(foodId, config) {
    const signature = foodId + JSON.stringify(config);
    if (this.signature === signature) {
      this.draw();
      return;
    }
    const previous = new Set();
    this.model?.traverse((o) => {
      if (o.userData.serveKey) previous.add(o.userData.serveKey);
    });
    const first = !this.model;
    if (this.model) {
      this.scene.remove(this.model);
      disposeModel(this.model);
    }
    this.model = createFoodModel(foodId, config);
    this.scene.add(this.model);
    this.target.y = this.model.userData.targetY ?? 0.5;
    if (first || this.foodId !== foodId) {
      this.polar = ["rice", "pizza", "friedrice", "kottu"].includes(foodId) ? 0.56 : 1.05;
      this.radius = foodId === "sub" ? 7.6 : foodId === "burger" ? 6.8 : 6.2;
      this.yaw = 0.45;
      this.view = { yaw: this.yaw, polar: this.polar, radius: this.radius };
    }
    this.foodId = foodId;
    this.signature = signature;
    this.serving = [];
    if (!this.reduced && ["rice", "sub"].includes(foodId)) {
      this.model.traverse((o) => {
        if (o.userData.serveKey && !previous.has(o.userData.serveKey)) {
          this.serving.push({ object: o, y: o.position.y });
          o.position.y += 0.6;
        }
      });
    }
    this.spoon = null;
    if (this.serving.length && foodId === "rice") {
      this.spoon = new THREE.Group();
      const metal = new THREE.MeshStandardMaterial({ color: 0xd3d6cd, metalness: 0.7, roughness: 0.25 });
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), metal);
      bowl.scale.set(0.17, 0.035, 0.24);
      this.spoon.add(bowl);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.8), metal);
      handle.position.z = 0.55;
      this.spoon.add(handle);
      this.spoon.rotation.z = -0.3;
      this.model.add(this.spoon);
      this.spoonTarget = this.serving.at(-1).object.position.clone();
    }
    this.started = performance.now();
    this.draw();
  }
  reflectQuality() {
    const button = this.host.querySelector('[data-value="quality"]');
    if (button) {
      button.textContent = this.quality === "high" ? "HD✓" : "HD";
      button.setAttribute("aria-pressed", String(this.quality === "high"));
      button.title =
        this.quality === "high" ? "HD quality on — tap for balanced" : "Enable sharper HD rendering";
    }
  }
  setQuality(value) {
    this.quality = value;
    this.renderer.setPixelRatio(
      value === "high"
        ? Math.min(2.5, Math.max(2, window.devicePixelRatio || 1))
        : Math.min(window.devicePixelRatio || 1, 1.6),
    );
    this.keyLight.shadow.map?.dispose();
    this.keyLight.shadow.map = null;
    this.keyLight.shadow.mapSize.set(value === "high" ? 1024 : 512, value === "high" ? 1024 : 512);
    this.renderer.shadowMap.needsUpdate = true;
    this.reflectQuality();
    this.resize();
  }
  control(action) {
    if (action === "quality") {
      this.setQuality(this.quality === "high" ? "balanced" : "high");
      return;
    }
    if (action === "left") this.yaw += 0.3;
    if (action === "right") this.yaw -= 0.3;
    if (action === "up") this.polar = Math.max(0.22, this.polar - 0.15);
    if (action === "down") this.polar = Math.min(1.42, this.polar + 0.15);
    if (action === "in") this.radius = Math.max(4, this.radius - 0.6);
    if (action === "out") this.radius = Math.min(10, this.radius + 0.6);
    if (action === "reset") {
      this.yaw = 0.45;
      this.polar = ["rice", "pizza", "friedrice", "kottu"].includes(this.foodId) ? 0.56 : 1.05;
      this.radius = this.foodId === "sub" ? 7.6 : 6.5;
    }
    this.draw();
  }
  draw() {
    if (!this.renderer) return;
    const progress = Math.min(1, (performance.now() - (this.started || 0)) / 700);
    for (const s of this.serving || []) s.object.position.y = s.y + (1 - progress) ** 4 * 0.6;
    if (this.spoon) {
      const arc = Math.sin(progress * Math.PI);
      this.spoon.visible = progress < 1;
      this.spoon.position.set(
        this.spoonTarget.x + (1 - arc) * 1.3,
        0.25 + (1 - arc) * 1.2,
        this.spoonTarget.z,
      );
      this.spoon.rotation.x = -arc * 0.4;
    }
    const blend = this.reduced ? 1 : 0.23;
    for (const key of ["yaw", "polar", "radius"]) this.view[key] += (this[key] - this.view[key]) * blend;
    const cameraMoving =
      Math.abs(this.yaw - this.view.yaw) +
        Math.abs(this.polar - this.view.polar) +
        Math.abs(this.radius - this.view.radius) >
      0.0006;
    const distance = this.view.radius * Math.max(1, 0.8 / this.camera.aspect);
    this.camera.position.set(
      this.target.x + distance * Math.sin(this.view.polar) * Math.sin(this.view.yaw),
      this.target.y + distance * Math.cos(this.view.polar),
      this.target.z + distance * Math.sin(this.view.polar) * Math.cos(this.view.yaw),
    );
    this.camera.lookAt(this.target);
    this.renderer.render(this.scene, this.camera);
    if ((cameraMoving || (progress < 1 && this.serving?.length)) && !this.raf)
      this.raf = requestAnimationFrame(() => {
        this.raf = 0;
        this.draw();
      });
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.resizeObserver?.disconnect();
    if (this.model) disposeModel(this.model);
    this.shadowFloor.geometry.dispose();
    this.shadowFloor.material.dispose();
    this.keyLight.shadow.map?.dispose();
    this.environment.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.renderer = null;
  }
}
export function syncFoodScenes() {
  if (typeof document.querySelectorAll !== "function") return;
  const active = new Set();
  for (const host of document.querySelectorAll("[data-food-scene]")) {
    if (host.closest("dialog") && !host.closest("dialog").open) continue;
    const id = host.dataset.sceneId;
    active.add(id);
    try {
      let scene = scenes.get(id);
      if (!scene) {
        scene = new FoodScene(host);
        scenes.set(id, scene);
      } else scene.attach(host);
      scene.update(host.dataset.foodScene, JSON.parse(host.dataset.config || "{}"));
    } catch {
      host.classList.add("scene-fallback");
      host.querySelector(".scene-instruction").textContent =
        "3D is unavailable on this device · Meal preview";
      host.querySelector(".scene-badge").textContent = "MEAL PREVIEW";
    }
  }
  for (const [id, scene] of scenes)
    if (!active.has(id)) {
      scene.destroy();
      scenes.delete(id);
    }
}
export function sceneControl(id, action) {
  scenes.get(id)?.control(action);
}
