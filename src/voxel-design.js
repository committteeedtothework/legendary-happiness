import * as T from "three";
import { voxelGraphics, canRestyleModel } from "./resource-packs.js";
import { blockGeometry, axisAlignedGeometry } from "./voxel-geometry.js";
const geometryCache = new WeakMap(),
  textureCache = new Map(),
  sampleCache = new WeakMap(),
  pixelMaps = new WeakMap();
const clamp = (n) => Math.max(0, Math.min(255, n));
function dominant(map, fallback) {
  if (!map?.image) return fallback;
  if (sampleCache.has(map)) return sampleCache.get(map);
  let rgb;
  try {
    const image = map.image;
    let data = image.data;
    if (!data) {
      const c = document.createElement("canvas");
      c.width = c.height = 16;
      c.getContext("2d").drawImage(image, 0, 0, 16, 16);
      data = c.getContext("2d").getImageData(0, 0, 16, 16).data;
    }
    const colors = new Map();
    for (let i = 0; i < data.length; i += 4)
      if (data[i + 3] > 128) {
        const key = [data[i] >> 4, data[i + 1] >> 4, data[i + 2] >> 4].join(
          ",",
        );
        colors.set(key, (colors.get(key) || 0) + 1);
      }
    const key = [...colors].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (key)
      rgb =
        "#" +
        key
          .split(",")
          .map((n) => (Number(n) * 16 + 8).toString(16).padStart(2, "0"))
          .join("");
  } catch {}
  sampleCache.set(map, rgb || fallback);
  return rgb || fallback;
}
function skinTexture(identity, base) {
  const key = identity + base;
  if (textureCache.has(key)) return textureCache.get(key);
  const c = new T.Color(base).convertLinearToSRGB(),
    rgb = [c.r, c.g, c.b].map((x) =>
      Math.round(T.MathUtils.clamp(x, 0, 1) * 255),
    );
  const data = new Uint8Array(16 * 16 * 4),
    robot = /drone|bot|sentinel|hound|titan|golem/.test(identity),
    fur = /mammoth|cat|tiger|bear|panda|koala|leopard/.test(identity);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      let shade = 0;
      if (robot)
        shade =
          x === 0 || y === 15
            ? -25
            : y === 0 || x === 15
              ? 10
              : (x === 2 || x === 13) && (y === 2 || y === 13)
                ? -32
                : 0;
      else if (/tiger|leopard|saber/.test(identity))
        shade =
          (x + (y >> 2) * 3) % 7 < 2 && y % 6 < 5
            ? -38
            : (x + y) % 9 === 0
              ? 8
              : 0;
      else if (fur)
        shade =
          x % 4 === 0 && y % 5 < 3 ? -11 : x % 4 === 1 && y % 5 === 1 ? 6 : 0;
      else shade = (x >> 1) + (y >> 1) * 3;
      shade =
        robot || fur || /tiger|leopard|saber/.test(identity)
          ? shade
          : shade % 11 === 0
            ? -12
            : shade % 7 === 0
              ? 7
              : 0;
      data.set([...rgb.map((n) => clamp(n + shade)), 255], (y * 16 + x) * 4);
    }
  const map = new T.DataTexture(data, 16, 16);
  map.colorSpace = T.SRGBColorSpace;
  map.minFilter = map.magFilter = T.NearestFilter;
  map.generateMipmaps = false;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.needsUpdate = true;
  map.userData.voxel = true;
  textureCache.set(key, map);
  return map;
}
function pixelMap(map) {
  if (!map?.image || map.image.data || map.userData.blockAtlas) return map;
  if (pixelMaps.has(map)) return pixelMaps.get(map);
  const c = document.createElement("canvas"),
    image = map.image;
  const ratio = Math.min(1, 128 / Math.max(image.width, image.height));
  c.width = Math.max(1, Math.round(image.width * ratio));
  c.height = Math.max(1, Math.round(image.height * ratio));
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0, c.width, c.height);
  const t = new T.CanvasTexture(c);
  t.colorSpace = map.colorSpace;
  t.wrapS = map.wrapS;
  t.wrapT = map.wrapT;
  t.flipY = map.flipY;
  t.repeat.copy(map.repeat);
  t.offset.copy(map.offset);
  t.center.copy(map.center);
  t.rotation = map.rotation;
  t.minFilter = t.magFilter = T.NearestFilter;
  t.generateMipmaps = false;
  t.userData.voxel = true;
  pixelMaps.set(map, t);
  return t;
}
export function finishVoxelObject(
  root,
  { identity = "object", kind = "object", preserveArt = false } = {},
) {
  if (
    !root ||
    !voxelGraphics() ||
    root.isScene ||
    kind === "environment" ||
    !canRestyleModel(identity) ||
    root.userData.resourcePack === "voxel"
  )
    return root;
  root.updateWorldMatrix(true, true);
  root.updateMatrixWorld(true);
  const worldStep = 1 / 16;
  const materials = new Map(),
    allMaterials = new Set();
  root.traverse((o) => {
    if (!o.isMesh || o.userData.voxel || !o.geometry?.attributes.position)
      return;
    let itemVisual = false;
    for (let node = o; node; node = node.parent) {
      if (node.userData.pixelProfile || node.userData.weaponModel) {
        itemVisual = true;
        break;
      }
      if (node === root) break;
    }
    const source = o.geometry;
    if (
      kind !== "environment" &&
      !source.userData.voxel &&
      !axisAlignedGeometry(source)
    ) {
      const size = new T.Box3()
          .setFromBufferAttribute(source.attributes.position)
          .getSize(new T.Vector3()),
        scale = o.getWorldScale(new T.Vector3());
      const resolution = Math.max(
        1,
        Math.min(
          96,
          Math.ceil(
            (Math.max(size.x, size.y, size.z) *
              Math.max(
                Math.abs(scale.x),
                Math.abs(scale.y),
                Math.abs(scale.z),
              )) /
              worldStep,
          ),
        ),
      );
      let choices = geometryCache.get(source);
      if (!choices) {
        choices = new Map();
        geometryCache.set(source, choices);
      }
      let g = choices.get(resolution);
      if (!g) {
        g = blockGeometry(source, resolution);
        choices.set(resolution, g);
      }
      o.geometry = g;
      if (o.isSkinnedMesh) {
        o.boundingBox = null;
        o.boundingSphere = null;
      }
    }
    const converted = (m) => {
      if (!m || m.isShaderMaterial) return m;
      if (materials.has(m)) return materials.get(m);
      const authored =
        itemVisual ||
        preserveArt ||
        o.isSkinnedMesh ||
        kind === "player" ||
        kind === "item" ||
        m.map?.userData.rects;
      const base =
        m.userData.paletteColor ||
        dominant(m.map, "#" + m.color.getHexString());
      let n;
      if (m.isMeshBasicMaterial) n = m.clone();
      else
        n = new T.MeshLambertMaterial({
          color: authored ? m.color : 0xffffff,
          map: authored
            ? pixelMap(m.map)
            : skinTexture(identity, m.vertexColors ? "#ffffff" : base),
          vertexColors: !!m.vertexColors,
          transparent: m.transparent,
          opacity: m.opacity,
          alphaTest: m.alphaTest || 0.5,
          side: m.side,
          depthWrite: m.depthWrite,
          emissive: m.emissive || 0,
          emissiveMap: authored ? pixelMap(m.emissiveMap) : null,
          emissiveIntensity: m.emissiveIntensity ?? 1,
        });
      n.name = m.name;
      n.flatShading = true;
      n.userData = {
        ...m.userData,
        sharedMap: true,
        voxel: true,
        restEmissive: n.emissive?.clone(),
      };
      materials.set(m, n);
      allMaterials.add(n);
      return n;
    };
    o.material = Array.isArray(o.material)
      ? o.material.map(converted)
      : converted(o.material);
    if (
      !itemVisual &&
      !preserveArt &&
      ["creature", "environment"].includes(kind) &&
      !o.isSkinnedMesh
    ) {
      const g = o.geometry.clone(),
        p = g.attributes.position,
        n = g.attributes.normal,
        uv = g.attributes.uv;
      if (uv && n)
        for (let i = 0; i < p.count; i++) {
          const normal = [
              Math.abs(n.getX(i)),
              Math.abs(n.getY(i)),
              Math.abs(n.getZ(i)),
            ],
            axis = normal.indexOf(Math.max(...normal));
          uv.setXY(
            i,
            axis === 0 ? p.getZ(i) : p.getX(i),
            axis === 1 ? p.getZ(i) : p.getY(i),
          );
        }
      g.userData = { ...g.userData, shared: false };
      o.geometry = g;
      if (o.isSkinnedMesh) {
        o.boundingBox = null;
        o.boundingSphere = null;
      }
    }
    o.userData.voxel = true;
  });
  const visited = new WeakSet();
  const remap = (value) => {
    if (!value || typeof value !== "object") return value;
    if (value.isMaterial) return materials.get(value) || value;
    if (
      value.isObject3D ||
      value.isTexture ||
      Object.isFrozen(value) ||
      visited.has(value)
    )
      return value;
    visited.add(value);
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) value[i] = remap(value[i]);
    } else if (value instanceof Map) {
      for (const [k, v] of value) value.set(k, remap(v));
    } else if (Object.getPrototypeOf(value) === Object.prototype)
      for (const k of Object.keys(value)) value[k] = remap(value[k]);
    return value;
  };
  root.traverse((o) => remap(o.userData));
  if (root.userData.materials) root.userData.materials = [...allMaterials];
  // Stored references used by charge/defeat effects must follow the new materials.
  root.userData.resourcePack = "voxel";
  root.userData.visualIdentity = identity;
  return root;
}
