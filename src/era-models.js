import * as T from "three";
import { ERA_MOBS } from "./era-data.js";
export function buildEraModel(e, { g, head, box, limb, material }) {
  const info = ERA_MOBS[e.type];
  if (!info) return false;
  g.userData.arms ||= [];
  g.userData.flying = !!info.flying;
  const robot = info.era === "future",
    rig = (g.userData.eraRig = {
      type: e.type,
      robot,
      rotors: [],
      lights: [],
      jaw: null,
      body: null,
    });
  const palette = {
    triceratops: ["#738854", "#b0ba71"],
    stegosaurus: ["#6e8b60", "#b97e43"],
    brachiosaurus: ["#84985a", "#d0c58b"],
    velociraptor: ["#ae854b", "#dbc18d"],
    tyrannosaurus: ["#586d47", "#a9b285"],
    pteranodon: ["#ad815d", "#d1b080"],
    mammoth: ["#65503e", "#aa8971"],
    saber_cat: ["#ba965c", "#e3cf9c"],
  };
  const mat = (color) =>
    robot
      ? new T.MeshStandardMaterial({ color, metalness: 0.82, roughness: 0.28 })
      : material(color, "storybook");
  const skin = mat(robot ? "#8ba8b7" : palette[e.type][0]),
    pale = mat(robot ? "#d3e9f1" : palette[e.type][1]),
    dark = mat(robot ? "#253441" : "#2b362b");
  const glow = (color) => {
    const m = new T.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.2,
      roughness: 0.25,
      metalness: 0.3,
    });
    m.userData.restEmissive = m.emissive.clone();
    return m;
  };
  const cyan = robot
    ? glow(
        e.type === "chrome_sentinel" || e.type === "security_drone"
          ? "#f05eae"
          : "#65e7df",
      )
    : dark;
  g.userData.eraMaterials = [skin, pale, dark, cyan];
  const part = (parent, size, at, m = skin) => box(parent, ...size, ...at, m);
  const joint = (parent, at) => {
    const j = new T.Group();
    j.position.set(...at);
    parent.add(j);
    return j;
  };
  const leg = (x, z, h, w = 0.22) => {
    const l = limb(w, h, w, x, h, z, skin);
    part(l, [w + 0.08, 0.12, w + 0.2], [0, -h + 0.06, -0.08], dark);
    g.userData.legs.push(l);
    return l;
  };
  const tail = (at, length, h = 0.24) => {
    let parent = g;
    const joints = [];
    for (let i = 0; i < 5; i++) {
      const j = joint(parent, i ? [0, 0, length / 5] : at);
      part(
        j,
        [h * (1 - i * 0.13), h * (1 - i * 0.13), length / 5],
        [0, 0, length / 10],
        skin,
      );
      joints.push(j);
      parent = j;
    }
    g.userData.tailSegments = joints;
  };
  const eye = (x, y, z) => {
    part(head, [0.07, 0.08, 0.035], [x, y, z], robot ? cyan : dark);
  };
  if (robot) {
    const drone = e.type.includes("drone"),
      hound = e.type === "scrap_hound",
      sentinel = e.type === "chrome_sentinel";
    if (drone) {
      part(g, [0.62, 0.28, 0.65], [0, 0.55, 0], skin);
      head.position.set(0, 0.56, -0.27);
      part(head, [0.45, 0.2, 0.2], [0, 0, 0], dark);
      part(head, [0.28, 0.08, 0.03], [0, 0, -0.12], cyan);
      for (const x of [-0.52, 0.52])
        for (const z of [-0.42, 0.42]) {
          part(g, [0.45, 0.06, 0.08], [x * 0.6, 0.65, z], pale);
          const rotor = joint(g, [x, 0.7, z]);
          part(rotor, [0.48, 0.025, 0.07], [0, 0, 0], dark);
          part(rotor, [0.07, 0.025, 0.48], [0, 0, 0], dark);
          rig.rotors.push(rotor);
        }
      if (e.type === "security_drone")
        part(g, [0.18, 0.13, 0.45], [0, 0.32, -0.2], dark);
    } else if (hound) {
      part(g, [0.55, 0.4, 1], [0, 0.58, 0], skin);
      head.position.set(0, 0.68, -0.57);
      part(head, [0.43, 0.35, 0.45], [0, 0, -0.04], pale);
      part(head, [0.31, 0.1, 0.2], [0, -0.12, -0.29], dark);
      eye(-0.12, 0.04, -0.28);
      eye(0.12, 0.04, -0.28);
      for (const x of [-0.26, 0.26])
        for (const z of [-0.35, 0.35]) leg(x, z, 0.43, 0.13);
      tail([0, 0.7, 0.5], 0.6, 0.13);
    } else {
      const scale = sentinel ? 1.25 : 1,
        lh = sentinel ? 0.95 : 0.72;
      part(
        g,
        [0.66 * scale, 0.8 * scale, 0.42 * scale],
        [0, lh + 0.4 * scale, 0],
        skin,
      );
      part(g, [0.42 * scale, 0.12, 0.04], [0, lh + 0.52, -0.24 * scale], cyan);
      head.position.set(0, lh + 0.98 * scale, 0);
      part(head, [0.54 * scale, 0.44 * scale, 0.44 * scale], [0, 0, 0], pale);
      part(head, [0.4 * scale, 0.12, 0.03], [0, 0.02, -0.24 * scale], dark);
      eye(-0.11 * scale, 0.02, -0.26 * scale);
      eye(0.11 * scale, 0.02, -0.26 * scale);
      for (const x of [-0.2, 0.2]) leg(x * scale, 0, lh, 0.2 * scale);
      for (const sign of [-1, 1]) {
        const a = limb(
          0.2 * scale,
          0.75 * scale,
          0.2 * scale,
          sign * 0.46 * scale,
          lh + 0.72,
          0,
          skin,
        );
        part(a, [0.26 * scale, 0.23, 0.27], [0, -0.71 * scale, 0], dark);
        g.userData.arms.push(a);
      }
      if (e.type === "courier_bot")
        part(g, [0.58, 0.58, 0.35], [0, lh + 0.35, 0.35], dark);
      if (e.type === "neon_citizen") {
        part(head, [0.62, 0.1, 0.58], [0, 0.25, 0], cyan);
        part(g, [0.12, 0.7, 0.05], [-0.2, lh + 0.35, -0.25], cyan);
      }
      if (sentinel) {
        part(g, [1.18, 0.26, 0.6], [0, lh + 0.65, 0], dark);
        part(g, [0.36, 0.28, 0.06], [0, lh + 0.25, -0.3], cyan);
      }
    }
  } else if (e.type === "pteranodon") {
    part(g, [0.4, 0.38, 0.75], [0, 0.5, 0], skin);
    head.position.set(0, 0.7, -0.48);
    part(head, [0.22, 0.23, 0.3], [0, 0, -0.07], skin);
    part(head, [0.16, 0.1, 0.62], [0, -0.04, -0.46], pale);
    part(head, [0.12, 0.35, 0.28], [0, 0.12, 0.12], skin);
    eye(-0.12, 0.05, -0.19);
    eye(0.12, 0.05, -0.19);
    g.userData.wings = [];
    for (const sign of [-1, 1]) {
      const wing = joint(g, [sign * 0.18, 0.58, 0.05]);
      const geom = new T.BufferGeometry();
      geom.setAttribute(
        "position",
        new T.Float32BufferAttribute(
          [0, 0, -0.35, sign * 1.65, 0, 0.38, sign * 0.35, 0, 0.65],
          3,
        ),
      );
      geom.setIndex([0, 1, 2]);
      geom.computeVertexNormals();
      const wm = skin.clone();
      wm.side = T.DoubleSide;
      g.userData.eraMaterials.push(wm);
      wing.add(new T.Mesh(geom, wm));
      g.userData.wings.push(wing);
      part(g, [0.08, 0.3, 0.08], [sign * 0.12, 0.2, 0.25], dark);
    }
    tail([0, 0.5, 0.35], 0.6, 0.1);
  } else {
    const brachio = e.type === "brachiosaurus",
      rex = e.type === "tyrannosaurus",
      raptor = e.type === "velociraptor",
      mammoth = e.type === "mammoth",
      cat = e.type === "saber_cat",
      stego = e.type === "stegosaurus",
      tri = e.type === "triceratops";
    const bip = rex || raptor,
      legH = brachio ? 1.3 : mammoth ? 1.05 : rex ? 1.35 : raptor ? 0.65 : 0.65,
      bodyY = brachio
        ? 2
        : mammoth
          ? 1.8
          : rex
            ? 2.1
            : raptor
              ? 0.9
              : cat
                ? 0.75
                : 1.1;
    const width = brachio
        ? 1.75
        : mammoth
          ? 1.55
          : rex
            ? 1.4
            : raptor
              ? 0.55
              : cat
                ? 0.72
                : 1.3,
      length = brachio
        ? 2.8
        : mammoth
          ? 2.25
          : rex
            ? 2.3
            : raptor
              ? 1.2
              : cat
                ? 1.45
                : 2.3;
    rig.body = joint(g, [0, bodyY, 0]);
    rig.body.userData.restY = bodyY;
    part(
      rig.body,
      [
        width,
        brachio
          ? 1.2
          : mammoth
            ? 1.4
            : rex
              ? 1.25
              : raptor
                ? 0.5
                : cat
                  ? 0.55
                  : 0.85,
        length,
      ],
      [0, 0, 0],
      skin,
    );
    if (bip)
      for (const x of [-width * 0.35, width * 0.35]) {
        const l = leg(x, 0.3, legH, raptor ? 0.15 : 0.38);
        part(
          l,
          [raptor ? 0.16 : 0.3, 0.22, raptor ? 0.45 : 0.7],
          [0, -legH + 0.12, -0.22],
          pale,
        );
      }
    else
      for (const x of [-width * 0.38, width * 0.38])
        for (const z of [-length * 0.32, length * 0.32])
          leg(x, z, legH, mammoth ? 0.34 : brachio ? 0.32 : cat ? 0.16 : 0.25);
    let hy = bodyY + 0.12,
      hz = -length * 0.56;
    if (brachio) {
      part(g, [0.6, 2.1, 0.58], [0, 3.25, -1.1], skin);
      part(g, [0.85, 0.55, 0.75], [0, 2.7, -0.9], pale);
      hy = 4.35;
      hz = -1.25;
    }
    head.position.set(0, hy, hz);
    const hw = brachio
        ? 0.65
        : rex
          ? 1
          : raptor
            ? 0.48
            : mammoth
              ? 0.95
              : cat
                ? 0.58
                : 0.85,
      hh = mammoth ? 1.1 : rex ? 0.8 : raptor ? 0.38 : 0.5,
      hd = mammoth
        ? 0.7
        : rex
          ? 1.35
          : raptor
            ? 0.65
            : cat
              ? 0.64
              : tri
                ? 0.85
                : 0.6;
    part(head, [hw, hh, hd], [0, 0, -hd * 0.25], skin);
    eye(-hw * 0.51, hh * 0.2, -hd * 0.28);
    eye(hw * 0.51, hh * 0.2, -hd * 0.28);
    if (rex || raptor) {
      rig.jaw = joint(head, [0, -hh * 0.35, -hd * 0.1]);
      part(
        rig.jaw,
        [hw * 0.9, hh * 0.27, hd * 0.9],
        [0, -hh * 0.08, -hd * 0.21],
        pale,
      );
      for (const side of [-1, 1])
        for (let i = 0; i < 4; i++)
          part(
            head,
            [0.05, 0.13, 0.05],
            [side * hw * 0.35, -hh * 0.45, -hd * 0.1 - i * hd * 0.17],
            dark,
          );
      for (const sign of [-1, 1]) {
        const arm = limb(
          raptor ? 0.1 : 0.16,
          raptor ? 0.38 : 0.45,
          0.1,
          sign * width * 0.55,
          bodyY + 0.1,
          -length * 0.25,
          skin,
        );
        g.userData.arms.push(arm);
      }
    }
    if (tri) {
      part(head, [1.25, 0.95, 0.2], [0, 0.25, 0.25], pale);
      for (const sign of [-1, 1]) {
        const horn = new T.Mesh(new T.ConeGeometry(0.12, 0.7, 5), pale);
        horn.position.set(sign * 0.29, 0.37, -0.27);
        horn.rotation.x = -0.8;
        head.add(horn);
      }
      part(head, [0.13, 0.28, 0.13], [0, 0.14, -0.65], pale);
    }
    if (stego)
      for (let i = 0; i < 7; i++) {
        const plate = new T.Mesh(new T.ConeGeometry(0.27, 0.85, 4), pale);
        plate.position.set(i % 2 ? -0.15 : 0.15, bodyY + 0.76, (i - 3) * 0.34);
        g.add(plate);
      }
    if (mammoth) {
      part(head, [0.35, 1, 0.35], [0, -0.55, -0.46], skin);
      for (const sign of [-1, 1]) {
        part(head, [0.18, 0.65, 0.17], [sign * 0.31, -0.6, -0.42], pale);
        part(head, [0.17, 0.18, 0.5], [sign * 0.31, -0.88, -0.65], pale);
        part(head, [0.16, 0.35, 0.16], [sign * 0.31, -0.72, -0.88], pale);
        part(head, [0.38, 0.75, 0.17], [sign * 0.6, 0, 0.05], skin);
      }
    }
    if (cat) {
      for (const sign of [-1, 1]) {
        part(head, [0.08, 0.38, 0.09], [sign * 0.2, -0.28, -0.43], pale);
        part(head, [0.14, 0.2, 0.15], [sign * 0.23, 0.3, 0.08], skin);
      }
    }
    tail(
      [0, bodyY, length * 0.48],
      rex
        ? 2.4
        : brachio
          ? 2.5
          : raptor
            ? 1.5
            : stego
              ? 1.7
              : mammoth
                ? 0.6
                : 1.1,
      brachio ? 0.36 : rex ? 0.4 : 0.2,
    );
  }
  g.userData.eraStyle = info.name;
  return true;
}
export function animateEraModel(model, e, time, dt, enabled) {
  const u = model.userData,
    r = u.eraRig;
  if (!r) return;
  const moving = enabled && Math.hypot(e.vx || 0, e.vz || 0) > 0.08;
  if (r.jaw)
    r.jaw.rotation.x = e.attack > 0 ? -0.45 : Math.sin(time * 0.9) * 0.025;
  for (const rotor of r.rotors) rotor.rotation.y = time * 35;
  if (r.body && enabled)
    r.body.position.y =
      r.body.userData.restY +
      (moving
        ? Math.sin(time * (r.type === "brachiosaurus" ? 2.5 : 4)) * 0.015
        : Math.sin(time * 1.4) * 0.008);
  if (r.robot && u.head && enabled)
    u.head.rotation.z = Math.sin(time * 0.7 + e.x) * 0.025;
}
