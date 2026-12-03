import * as THREE from "./assets/vendor/three.module.js";

const profiles = {
  bread: { rough: 0.68, coat: 0.08, bump: 0.025, tone: 0.23 },
  crumb: { rough: 0.9, coat: 0, bump: 0.035, tone: 0.12 },
  meat: { rough: 0.55, coat: 0.26, bump: 0.026, tone: 0.27 },
  chicken: { rough: 0.53, coat: 0.3, bump: 0.02, tone: 0.24 },
  leaf: { rough: 0.64, coat: 0.1, bump: 0.014, tone: 0.18 },
  tomato: { rough: 0.33, coat: 0.45, bump: 0.006, tone: 0.1 },
  cheese: { rough: 0.47, coat: 0.24, bump: 0.006, tone: 0.1 },
  rice: { rough: 0.57, coat: 0.12, bump: 0.004, tone: 0.055 },
  sauce: { rough: 0.23, coat: 0.6, bump: 0.003, tone: 0.1 },
  ceramic: { rough: 0.22, coat: 0.45, bump: 0.001, tone: 0.025 },
  vegetable: { rough: 0.57, coat: 0.16, bump: 0.014, tone: 0.18 },
  roti: { rough: 0.77, coat: 0.08, bump: 0.018, tone: 0.25 },
};
const hash = (x, y, seed) => {
  let n = Math.imul(x + seed, 374761393) + Math.imul(y + seed, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};
const smooth = (x) => x * x * (3 - 2 * x);
function noise(x, y, period, seed) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = smooth(x - ix),
    fy = smooth(y - iy);
  const h = (a, b) => hash((a + period) % period, (b + period) % period, seed);
  const a = h(ix, iy) * (1 - fx) + h(ix + 1, iy) * fx,
    b = h(ix, iy + 1) * (1 - fx) + h(ix + 1, iy + 1) * fx;
  return a * (1 - fy) + b * fy;
}
export function createFoodMaterials() {
  const textures = new Map(),
    materials = new Map();
  function maps(kind) {
    if (textures.has(kind)) return textures.get(kind);
    const profile = profiles[kind] || profiles.vegetable,
      size = 96,
      albedo = new Uint8Array(size * size * 4),
      bump = new Uint8Array(size * size * 4),
      roughness = new Uint8Array(size * size * 4);
    const seed = Object.keys(profiles).indexOf(kind) * 31 + 51;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const u = x / size,
          v = y / size,
          large = noise(u * 4, v * 4, 4, seed),
          medium = noise(u * 16, v * 16, 16, seed + 13),
          fine = hash(x, y, seed + 7),
          value = large * 0.5 + medium * 0.35 + fine * 0.15;
        let tone = 1 - profile.tone * 0.6 + value * profile.tone;
        if (["bread", "roti", "meat", "chicken"].includes(kind) && large > 0.66)
          tone -= Math.min(0.28, (large - 0.66) * 1.6);
        const pixel = (y * size + x) * 4,
          c = Math.round(Math.min(1, tone) * 255),
          h = Math.round((medium * 0.65 + fine * 0.35) * 255),
          r = Math.round((0.7 + value * 0.28) * 255);
        albedo.set([c, c, c, 255], pixel);
        bump.set([h, h, h, 255], pixel);
        roughness.set([r, r, r, 255], pixel);
      }
    const texture = (data, color = false) => {
      const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      if (color) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    };
    const result = { map: texture(albedo, true), bumpMap: texture(bump), roughnessMap: texture(roughness) };
    textures.set(kind, result);
    return result;
  }
  function material(kind, color, vertexColors = false) {
    const key = kind + ":" + color + ":" + vertexColors;
    if (materials.has(key)) return materials.get(key);
    const profile = profiles[kind] || profiles.vegetable;
    const result = new THREE.MeshPhysicalMaterial({
      color,
      ...maps(kind),
      roughness: profile.rough,
      metalness: 0,
      clearcoat: profile.coat,
      clearcoatRoughness: Math.max(0.12, profile.rough * 0.7),
      bumpScale: profile.bump,
      vertexColors,
      sheen: ["leaf", "bread", "crumb"].includes(kind) ? 0.12 : 0,
      sheenRoughness: 0.8,
      envMapIntensity: 0.48,
    });
    result.userData.foodSurface = kind;
    materials.set(key, result);
    return result;
  }
  return { material, textures, materials };
}
export function organicGeometry(geometry, amount = 0.025) {
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i),
      n =
        Math.sin(x * 8.3 + y * 5.2 + z * 3.1) * Math.sin(z * 7.1 - x * 4.8) +
        Math.sin(x * 17.3 + z * 13.1 + y * 9.2) * 0.25;
    const factor = 1 + amount * n;
    positions.setXYZ(i, x * factor, y * factor, z * factor);
  }
  positions.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}
export function ruffledLeafGeometry() {
  const rings = 8,
    segments = 32,
    vertices = [],
    uv = [],
    indices = [],
    colors = [];
  for (let r = 0; r <= rings; r++)
    for (let s = 0; s <= segments; s++) {
      const radius = r / rings,
        angle = (s / segments) * Math.PI * 2;
      vertices.push(
        Math.cos(angle) * radius * 0.48,
        Math.sin(angle * 7 + radius * 4) * radius ** 2 * 0.055 + radius * 0.035,
        Math.sin(angle) * radius * 0.3,
      );
      uv.push(s / segments, radius);
      const shade = 0.82 + 0.18 * radius;
      colors.push(shade, shade, shade);
      if (r < rings && s < segments) {
        const a = r * (segments + 1) + s,
          b = a + segments + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
export function meltedCheeseGeometry() {
  const segments = 12,
    vertices = [],
    uv = [],
    indices = [];
  for (let z = 0; z <= segments; z++)
    for (let x = 0; x <= segments; x++) {
      const px = (x / segments) * 1.66 - 0.83,
        pz = (z / segments) * 1.66 - 0.83,
        edge = Math.max(Math.abs(px), Math.abs(pz));
      vertices.push(px, -(Math.max(0, edge - 0.6) ** 2) * 2 + Math.sin(px * 5 + pz * 4) * 0.012, pz);
      uv.push(x / segments, z / segments);
      if (z < segments && x < segments) {
        const a = z * (segments + 1) + x,
          b = a + segments + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
