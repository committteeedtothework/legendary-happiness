// Deterministic input policy; never edits health, stage, timer or position.
export function biolizardBotInput(s, targets, lastAttack = false) {
  const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  const p = s.player;
  let input = {};
  if (s.stage === "chase") {
    input = { x: 1, y: p.radius < 31 ? -0.5 : 0, boost: true };
    for (const q of s.projectiles) {
      if (Math.hypot(q.x - p.x, q.z - p.z) < 6) {
        if (q.y < 1) input.jump = true;
        else input.slide = true;
      }
    }
  } else if (s.stage === "barrage") {
    // Read the visible charge/expanding wave and press the required action.
    // Standing still avoids mixing a channel crossing with a wave dodge.
    const near = angleDelta(p.angle, Math.PI / 2),
      far = angleDelta(p.angle, -Math.PI / 2);
    const channel = Math.abs(near) < Math.abs(far) ? near : far;
    input = { x: Math.abs(channel) < 0.18 ? Math.sign(channel) || 1 : 0 };
    const threats = s.projectiles
      .filter((q) => q.kind === "pulse")
      .map((q) => ({
        high: q.high,
        eta: (p.radius - q.ringRadius) / q.speed,
        remains: q.ringRadius < p.radius + (q.high ? 2.4 : 1.55),
      }));
    if (s.volley)
      threats.push({
        high: s.volley.high,
        eta: 0.72 - s.volley.age + (p.radius - 18) / 20,
        remains: true,
      });
    for (const t of threats)
      if (t.remains) {
        if (t.high && t.eta < 0.45) input.slide = true;
        else if (!t.high && t.eta < 0.55 && t.eta > -0.05 && p.y < 0.1)
          input.jump = true;
      }
    for (const q of s.projectiles)
      if (q.kind !== "pulse" && Math.hypot(q.x - p.x, q.z - p.z) < 6) {
        if (q.high) input.slide = true;
        else input.jump = true;
      }
  } else if (s.stage === "exposed") {
    const a = angleDelta(s.bossYaw, p.angle);
    input = {
      x: Math.abs(a) > 0.04 ? Math.sign(a) : 0,
      y: Math.abs(a) < 0.2 && p.radius > 23 ? 1 : 0,
      boost: true,
    };
    if (Math.abs(a) < 0.2 && p.radius < 25 && p.y < 0.1) input.jump = true;
  } else if (["eggs", "gravity"].includes(s.stage)) {
    if (p.y < 0.1) input.jump = true;
    if (!targets.length) {
      const unused = s.eggs.filter((e) => !e.used);
      let target = unused.sort(
        (a, b) =>
          Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(p.x - b.x, p.z - b.z),
      )[0];
      if (target) {
        const a = angleDelta(Math.atan2(target.x, target.z), p.angle);
        input.x = Math.abs(a) > 0.1 ? Math.sign(a) : 0;
        input.y = 1;
      }
    }
  }
  // Crossing toward an exposed pipe still crosses the same water channels.
  const water = Math.min(
    Math.abs(angleDelta(p.angle, Math.PI / 2)),
    Math.abs(angleDelta(p.angle, -Math.PI / 2)),
  );
  if (
    ["chase", "exposed", "eggs"].includes(s.stage) &&
    water < 0.25 &&
    p.y < 0.1
  )
    input.jump = true;
  if (targets.length && !s.homing && !s.rail && !lastAttack)
    input.attack = true;
  return input;
}
