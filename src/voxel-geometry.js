import * as T from "three";
// Bind-space surface voxelization. Every cell keeps one source UV and one skin
// influence set, so animation/bones stay intact and each texel moves as a block.
export function blockGeometry(source, resolution = 32) {
  const b = new T.Box3().setFromBufferAttribute(source.attributes.position),
    size = b.getSize(new T.Vector3()),
    max = Math.max(size.x, size.y, size.z);
  if (!max || !Number.isFinite(max)) return source.clone();
  const dims = size.toArray(),
    min = b.min.toArray(),
    step = max / Math.max(1, resolution),
    counts = dims.map((v) => Math.max(1, Math.ceil(v / step)));
  const axis = [0, 1, 2].sort((a, b) => dims[a] - dims[b]),
    r = axis[0],
    u = axis[1],
    v = axis[2];
  const pos = source.attributes.position,
    uv = source.attributes.uv,
    si = source.attributes.skinIndex,
    sw = source.attributes.skinWeight,
    vc = source.attributes.color,
    morphs = source.morphAttributes.position || [],
    index = source.index,
    columns = new Map();
  const length = index ? index.count : pos.count,
    point = (i) => [pos.getX(i), pos.getY(i), pos.getZ(i)];
  const component = (a, i, c) =>
    a.getComponent ? a.getComponent(i, c) : a.array[i * a.itemSize + c];
  for (let n = 0; n + 2 < length; n += 3) {
    const ids = [0, 1, 2].map((k) => (index ? index.getX(n + k) : n + k)),
      p = ids.map(point),
      den =
        (p[1][v] - p[2][v]) * (p[0][u] - p[2][u]) +
        (p[2][u] - p[1][u]) * (p[0][v] - p[2][v]);
    if (Math.abs(den) < 1e-12) continue;
    const loU = Math.max(
        0,
        Math.floor((Math.min(...p.map((q) => q[u])) - min[u]) / step),
      ),
      hiU = Math.min(
        counts[u] - 1,
        Math.ceil((Math.max(...p.map((q) => q[u])) - min[u]) / step),
      );
    const loV = Math.max(
        0,
        Math.floor((Math.min(...p.map((q) => q[v])) - min[v]) / step),
      ),
      hiV = Math.min(
        counts[v] - 1,
        Math.ceil((Math.max(...p.map((q) => q[v])) - min[v]) / step),
      );
    const group =
      source.groups.find((g) => n >= g.start && n < g.start + g.count)
        ?.materialIndex || 0;
    for (let j = loV; j <= hiV; j++)
      for (let i = loU; i <= hiU; i++) {
        const x =
            (min[u] +
              i * step +
              Math.min(b.max.getComponent(u), min[u] + (i + 1) * step)) /
            2,
          y =
            (min[v] +
              j * step +
              Math.min(b.max.getComponent(v), min[v] + (j + 1) * step)) /
            2;
        const A =
            ((p[1][v] - p[2][v]) * (x - p[2][u]) +
              (p[2][u] - p[1][u]) * (y - p[2][v])) /
            den,
          B =
            ((p[2][v] - p[0][v]) * (x - p[2][u]) +
              (p[0][u] - p[2][u]) * (y - p[2][v])) /
            den,
          C = 1 - A - B;
        if (A < -0.00001 || B < -0.00001 || C < -0.00001) continue;
        const weights = [A, B, C],
          near = ids[weights.indexOf(Math.max(...weights))],
          hit = {
            z: p[0][r] * A + p[1][r] * B + p[2][r] * C,
            uv: uv
              ? [
                  ids.reduce((s, k, a) => s + uv.getX(k) * weights[a], 0),
                  ids.reduce((s, k, a) => s + uv.getY(k) * weights[a], 0),
                ]
              : [0, 0],
            material: group,
            vertex: near,
          };
        if (si && sw) {
          hit.skinIndex = [0, 1, 2, 3].map((c) => component(si, near, c));
          hit.skinWeight = [0, 1, 2, 3].map((c) => component(sw, near, c));
        }
        const key = i + "," + j;
        if (!columns.has(key)) columns.set(key, []);
        columns.get(key).push(hit);
      }
  }
  const cells = new Map(),
    key = (q) => q.join(",");
  for (const [k, hits] of columns) {
    const [i, j] = k.split(",").map(Number),
      ordered = hits
        .sort((a, b) => a.z - b.z)
        .filter((h, n, a) => !n || Math.abs(h.z - a[n - 1].z) > step * 0.02);
    for (let a = 0; a < ordered.length; a += 2) {
      const first = ordered[a],
        last = ordered[a + 1] || first,
        start = Math.max(0, Math.floor((first.z - min[r]) / step)),
        end = Math.min(
          counts[r] - 1,
          Math.floor((last.z - min[r] - 0.000001) / step),
        );
      for (let z = start; z <= Math.max(start, end); z++) {
        const q = [];
        q[u] = i;
        q[v] = j;
        q[r] = z;
        cells.set(key(q), {
          q,
          sample:
            Math.abs(min[r] + (z + 0.5) * step - first.z) <
            Math.abs(min[r] + (z + 0.5) * step - last.z)
              ? first
              : last,
        });
      }
    }
  }
  if (!cells.size) {
    const g = source.clone();
    g.userData = { ...g.userData, voxelFallback: true };
    return g;
  }
  const faces = [
      [
        [1, 0, 0],
        [
          [1, 0, 1],
          [1, 0, 0],
          [1, 1, 0],
          [1, 1, 1],
        ],
      ],
      [
        [-1, 0, 0],
        [
          [0, 0, 0],
          [0, 0, 1],
          [0, 1, 1],
          [0, 1, 0],
        ],
      ],
      [
        [0, 1, 0],
        [
          [0, 1, 1],
          [1, 1, 1],
          [1, 1, 0],
          [0, 1, 0],
        ],
      ],
      [
        [0, -1, 0],
        [
          [0, 0, 0],
          [1, 0, 0],
          [1, 0, 1],
          [0, 0, 1],
        ],
      ],
      [
        [0, 0, 1],
        [
          [0, 0, 1],
          [1, 0, 1],
          [1, 1, 1],
          [0, 1, 1],
        ],
      ],
      [
        [0, 0, -1],
        [
          [1, 0, 0],
          [0, 0, 0],
          [0, 1, 0],
          [1, 1, 0],
        ],
      ],
    ],
    batches = new Map();
  for (const { q, sample } of cells.values())
    for (const [normal, verts] of faces) {
      if (cells.has(key(q.map((x, a) => x + normal[a])))) continue;
      let batch = batches.get(sample.material);
      if (!batch) {
        batch = {
          p: [],
          n: [],
          uv: [],
          si: [],
          sw: [],
          c: [],
          morphs: morphs.map(() => []),
        };
        batches.set(sample.material, batch);
      }
      for (const vi of [0, 1, 2, 0, 2, 3]) {
        batch.p.push(
          ...verts[vi].map((x, a) =>
            Math.min(b.max.getComponent(a), min[a] + (q[a] + x) * step),
          ),
        );
        batch.n.push(...normal);
        batch.uv.push(...sample.uv);
        if (si && sw) {
          batch.si.push(...sample.skinIndex);
          batch.sw.push(...sample.skinWeight);
        }
        if (vc)
          for (let a = 0; a < vc.itemSize; a++)
            batch.c.push(component(vc, sample.vertex, a));
        for (let k = 0; k < morphs.length; k++)
          for (let a = 0; a < 3; a++)
            batch.morphs[k].push(
              component(morphs[k], sample.vertex, a) -
                (source.morphTargetsRelative
                  ? 0
                  : component(pos, sample.vertex, a)),
            );
      }
    }
  const g = new T.BufferGeometry(),
    all = { p: [], n: [], uv: [], si: [], sw: [], c: [] };
  let start = 0;
  const allMorphs = morphs.map(() => []);
  for (const [mat, batch] of [...batches].sort((a, b) => a[0] - b[0])) {
    for (const k in all) batch[k].forEach((value) => all[k].push(value));
    for (let k = 0; k < morphs.length; k++)
      batch.morphs[k].forEach((value) => allMorphs[k].push(value));
    const count = batch.p.length / 3;
    g.addGroup(start, count, mat);
    start += count;
  }
  g.setAttribute("position", new T.Float32BufferAttribute(all.p, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(all.n, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(all.uv, 2));
  if (si && sw) {
    g.setAttribute("skinIndex", new T.Uint16BufferAttribute(all.si, 4));
    g.setAttribute("skinWeight", new T.Float32BufferAttribute(all.sw, 4));
  }
  if (vc)
    g.setAttribute("color", new T.Float32BufferAttribute(all.c, vc.itemSize));
  if (morphs.length) {
    g.morphTargetsRelative = true;
    g.morphAttributes.position = allMorphs.map((data, i) => {
      const a = new T.Float32BufferAttribute(data, 3);
      a.name = morphs[i].name;
      return a;
    });
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  g.userData = { voxel: true, cells: cells.size, step, shared: true };
  return g;
}
export function axisAlignedGeometry(g) {
  const n = g.attributes.normal;
  if (!n) return false;
  for (let i = 0; i < n.count; i++)
    if (
      Math.max(Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))) <
      0.9999
    )
      return false;
  return true;
}
