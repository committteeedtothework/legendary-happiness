import { makeStack } from "./data.js";
export function rewardTimeStone(g, receipt) {
  const left = g.inventory.add(makeStack("time_stone", 1));
  if (left)
    g.drops.push({
      uid: `time-stone:${receipt}`,
      id: "time_stone",
      count: left,
      x: g.player.x,
      y: g.player.y + 0.4,
      z: g.player.z,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      delay: 10,
    });
  return left;
}
