// Append-only additions; old block IDs and recipe indices do not move.
export function appendTimeBlocks(blocks) {
  const art = Math.max(...blocks.map((b, i) => (b.artTile ?? i * 3) + 3));
  for (const powered of [false, true])
    blocks.push({
      key: powered ? "powered_time_machine" : "time_machine",
      name: powered ? "Powered Time Machine" : "Time Machine",
      color: powered ? "#69ded9" : "#a3a9b2",
      hardness: 3,
      tool: "pickaxe",
      tier: 1,
      drop: powered ? "powered_time_machine" : "time_machine",
      solid: true,
      transparent: true,
      edition: true,
      shape: "time_machine",
      state: {},
      timeMachine: true,
      powered,
      light: powered ? 9 : 0,
      artTile: art + (powered ? 3 : 0),
      artOwner: false,
    });
}
export function appendTimeItems({ ITEMS, CREATIVE_ITEMS, shaped }) {
  ITEMS.time_stone = {
    key: "time_stone",
    name: "Time Stone",
    color: "#7be4e0",
    stack: 64,
    description:
      "Earned by defeating Giganto, Wyvern or Biolizard. Three power a Time Machine.",
  };
  ITEMS.time_machine.description =
    "Place and insert three Time Stones to activate.";
  ITEMS.powered_time_machine.description =
    "Fully built and powered. Ready for time travel.";
  for (let i = CREATIVE_ITEMS.length - 1; i >= 0; i--)
    if (["time_machine", "powered_time_machine"].includes(CREATIVE_ITEMS[i]))
      CREATIVE_ITEMS.splice(i, 1);
  CREATIVE_ITEMS.push("time_machine", "powered_time_machine", "time_stone");
  shaped("time_machine", "time_machine", 1, ["IGI", "CDC", "IRI"], {
    I: "iron_ingot",
    G: "glass",
    C: "copper_ingot",
    D: "diamond",
    R: "redstone",
  });
}
