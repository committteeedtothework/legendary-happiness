import { B } from "./data.js";
import { hash } from "./random.js";

export const psychicSiteNames = {
  office: "Spirits and Such",
  haunting: "Haunted House",
  claw: "Claw Listening Post",
  shrine: "Divine Tree Shrine",
};

function office(put) {
  for (let z = -3; z <= 3; z++)
    for (let x = -4; x <= 4; x++) {
      const edge = Math.abs(x) === 4 || Math.abs(z) === 3;
      put(x, -1, z, Math.abs(x) <= 1 && z < 1 ? B.wool : B.planks);
      if (edge)
        for (let y = 0; y < 4; y++) {
          if (z === -3 && Math.abs(x) <= 1 && y < 3) continue;
          const window =
            y === 2 &&
            (Math.abs(x) === 4 ? Math.abs(z) === 1 : Math.abs(x) === 2);
          put(
            x,
            y,
            z,
            window
              ? B.glass
              : y === 0 || (Math.abs(x) === 4 && Math.abs(z) === 3)
                ? B.brick
                : B.diorite,
          );
        }
    }
  for (let x = -5; x <= 5; x++) {
    const roof = 4 + Math.floor((5 - Math.abs(x)) / 2);
    for (let z = -4; z <= 4; z++) put(x, roof, z, B.spruce_planks);
    for (const z of [-3, 3])
      for (let y = 4; y < roof; y++)
        put(x, y, z, x === 0 && y === 4 ? B.glass : B.diorite);
  }
  for (let x = -2; x <= 2; x++)
    put(x, 3, -4, Math.abs(x) === 2 || x === 0 ? B.brick : B.wool);
  for (let x = -1; x <= 1; x++) put(x, -1, -4, B.stone_bricks);
  for (const x of [-3, 3]) {
    put(x, 0, 2, B.bookshelf);
    put(x, 1, 2, B.torch);
  }
  put(-1, 0, 1, B.planks);
  put(0, 0, 1, B.bookshelf);
  put(1, 0, 1, B.planks);
}

function haunting(put, seed) {
  for (let z = -3; z <= 3; z++)
    for (let x = -4; x <= 4; x++) {
      const edge = Math.abs(x) === 4 || Math.abs(z) === 3;
      put(x, -1, z, edge ? B.mossy_stone_bricks : B.spruce_planks);
      if (edge)
        for (let y = 0; y < 3; y++) {
          if (z === -3 && x === 0 && y < 2) continue;
          if (y === 1 && (Math.abs(x) === 2 || (Math.abs(x) === 4 && z === 0)))
            continue;
          put(x, y, z, y === 0 ? B.cracked_stone_bricks : B.spruce_planks);
        }
      if (hash(x, 81, z, seed) > 0.13)
        put(x, 3 + Math.floor((4 - Math.abs(x)) / 2), z, B.spruce_planks);
    }
  for (let y = 0; y < 6; y++) put(3, y, 2, B.cracked_stone_bricks);
  put(-3, 0, 2, B.bookshelf);
  put(-3, 1, 2, B.torch);
  put(0, -1, -4, B.mossy_stone_bricks);
}

function claw(put) {
  for (let z = -3; z <= 3; z++)
    for (let x = -4; x <= 4; x++) {
      put(x, -1, z, x === 0 ? B.brick : B.smooth_stone);
      const edge = Math.abs(x) === 4 || Math.abs(z) === 3;
      if (edge)
        for (let y = 0; y < 4; y++) {
          if (z === -3 && Math.abs(x) <= 1 && y < 3) continue;
          const slit = Math.abs(x) === 4 && y === 2 && Math.abs(z) < 2;
          put(x, y, z, slit ? B.glass : y === 3 ? B.brick : B.stone_bricks);
        }
      put(x, 4, z, B.smooth_stone);
    }
  for (let y = 5; y <= 7; y++) put(-3, y, 2, B.stone_bricks);
  put(-4, 7, 2, B.smooth_stone);
  put(-2, 7, 2, B.smooth_stone);
  put(-3, 8, 2, B.torch);
  put(3, 0, 2, B.bookshelf);
  put(3, 1, 2, B.torch);
  put(-3, 0, 2, B.crafting_table);
  put(-3, 1, 2, B.torch);
  for (let x = -1; x <= 1; x++) put(x, -1, -4, B.smooth_stone);
}

function shrine(put) {
  for (let z = -4; z <= 4; z++)
    for (let x = -4; x <= 4; x++) {
      const radius = Math.hypot(x, z);
      if (radius > 4.9) continue;
      put(x, -1, z, radius >= 3 ? B.mossy_stone_bricks : B.stone_bricks);
      if (Math.abs(x) === 3 && Math.abs(z) === 3) {
        put(x, 0, z, B.mossy_stone_bricks);
        put(x, 1, z, B.torch);
      }
    }
  for (let y = 0; y <= 6; y++) put(0, y, 2, B.log);
  for (const sign of [-1, 1]) {
    put(sign, 0, 2, B.log);
    put(2 * sign, 0, 2, B.log);
    put(sign, 4, 2, B.log);
    put(2 * sign, 5, 2, B.log);
  }
  for (let z = 0; z <= 4; z++)
    for (let x = -3; x <= 3; x++) {
      if (Math.abs(x) + Math.abs(z - 2) <= 4) put(x, 6, z, B.leaves);
      if (Math.abs(x) + Math.abs(z - 2) <= 2) put(x, 7, z, B.leaves);
    }
  put(0, 6, 2, B.log);
}

const layouts = { office, haunting, claw, shrine };
export function psychicSiteLayout(kind, seed) {
  const blocks = new Map();
  layouts[kind](
    (x, y, z, id) => blocks.set(`${x},${y},${z}`, { x, y, z, id }),
    seed,
  );
  return [...blocks.values()];
}
