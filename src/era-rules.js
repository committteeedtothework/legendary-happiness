export function gameEra(g) {
  return g.timeMachine?.record?.era || g.world?.era || "present";
}
export function eraDimensionAllowed(g, to) {
  return to === "overworld" || to === "heaven" || gameEra(g) === "present";
}
export function requireEraDimension(g, to) {
  if (eraDimensionAllowed(g, to)) return true;
  if ((g.elapsed || 0) - (g.lastEraGateToast ?? -100) > 3) {
    g.lastEraGateToast = g.elapsed || 0;
    g.ui?.toast?.("Nether and End portals only work in the present timeline.");
  }
  g.portalCharge = 0;
  return false;
}
