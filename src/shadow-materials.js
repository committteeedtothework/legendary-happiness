// Three r180 removed KHR_materials_pbrSpecularGlossiness. Adapt the legacy
// material description in memory, retaining the supplied GLB and binary payload.
export function compatibleShadowGLB(source) {
  const bytes = source instanceof Uint8Array ? source : new Uint8Array(source),
    view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const length = view.getUint32(12, true),
    json = JSON.parse(
      new TextDecoder().decode(bytes.subarray(20, 20 + length)),
    );
  for (const material of json.materials || []) {
    const legacy = material.extensions?.KHR_materials_pbrSpecularGlossiness;
    if (!legacy) continue;
    material.pbrMetallicRoughness = {
      baseColorFactor: legacy.diffuseFactor || [1, 1, 1, 1],
      baseColorTexture: legacy.diffuseTexture,
      metallicFactor: material.name?.endsWith("_ring") ? 0.65 : 0,
      roughnessFactor: Math.max(0.35, 1 - (legacy.glossinessFactor || 0) * 0.6),
    };
    delete material.extensions.KHR_materials_pbrSpecularGlossiness;
  }
  for (const key of ["extensionsUsed", "extensionsRequired"])
    if (json[key])
      json[key] = json[key].filter(
        (n) => n !== "KHR_materials_pbrSpecularGlossiness",
      );
  const encoded = new TextEncoder().encode(JSON.stringify(json)),
    padded = Math.ceil(encoded.length / 4) * 4,
    tail = bytes.subarray(20 + length),
    result = new Uint8Array(20 + padded + tail.length),
    out = new DataView(result.buffer);
  result.set(bytes.subarray(0, 12));
  out.setUint32(8, result.length, true);
  out.setUint32(12, padded, true);
  out.setUint32(16, 0x4e4f534a, true);
  result.fill(32, 20, 20 + padded);
  result.set(encoded, 20);
  result.set(tail, 20 + padded);
  return result.buffer;
}
