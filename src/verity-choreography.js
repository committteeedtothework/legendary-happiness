import choreography from "./verity-choreography-data.json" with { type: "json" };

export const VERITY_CHOREOGRAPHY = Object.freeze({
  version: choreography.version,
  bpm: choreography.bpm,
  duration: choreography.duration,
  audioOffset: choreography.audioOffset,
});
const mix = (a, b, t) =>
  Array.isArray(a) ? a.map((value, i) => mix(value, b[i], t)) : a + (b - a) * t;

export function verityChoreography(time, track = "player") {
  const frames = choreography.frames;
  time = Math.max(0, Math.min(choreography.duration, Number(time) || 0));
  let lo = 0,
    hi = frames.length - 1;
  while (hi - lo > 1) {
    const middle = (lo + hi) >> 1;
    if (frames[middle].time <= time) lo = middle;
    else hi = middle;
  }
  const first = frames[lo],
    last = frames[hi];
  const t = Math.min(
    1,
    (time - first.time) / Math.max(0.00001, last.time - first.time),
  );
  return Object.fromEntries(
    Object.entries(first[track]).map(([key, value]) => [
      key,
      mix(value, last[track][key], t),
    ]),
  );
}

export function verityPhrase(time) {
  return (
    choreography.sections.find(
      (section) => time >= section.start && time < section.end,
    )?.player || "intro"
  );
}
