// Original voxel outfits. Hair profiles are 8-pixel front silhouettes.
const outfit = (
  name,
  skin,
  hair,
  shirt,
  trousers,
  accent,
  fringe,
  clothing,
  face,
) => ({
  name,
  skin,
  hair,
  shirt,
  trousers,
  accent,
  fringe,
  clothing,
  face,
  collection: "Mob Psycho 100",
});
export const PSYCHIC_SKINS = {
  mob_school: outfit(
    "Mob · School Uniform",
    "#dfb497",
    "#23222b",
    "#282537",
    "#222233",
    "#e3bc60",
    "33333333",
    "uniform",
  ),
  mob_casual: outfit(
    "Mob · Casual",
    "#dfb497",
    "#23222b",
    "#528859",
    "#443d50",
    "#d8deb0",
    "33333333",
    "crew",
  ),
  mob_awakened: outfit(
    "Mob · 100%",
    "#e8bcab",
    "#272335",
    "#302a3a",
    "#272330",
    "#f4d593",
    "43113324",
    "uniform",
    "awakened",
  ),
  mob_unknown: outfit(
    "Mob · ???%",
    "#231b31",
    "#14111f",
    "#22182c",
    "#21172c",
    "#dbb6ff",
    "32112324",
    "uniform",
    "unknown",
  ),
  reigen: outfit(
    "Arataka Reigen",
    "#dfad8f",
    "#c8925b",
    "#727381",
    "#5d6172",
    "#de729d",
    "34432212",
    "suit",
  ),
  ritsu: outfit(
    "Ritsu Kageyama",
    "#d9ac95",
    "#303042",
    "#323044",
    "#252537",
    "#ceb681",
    "34322233",
    "uniform",
  ),
  teru: outfit(
    "Teruki · School Uniform",
    "#e3b397",
    "#d9ac57",
    "#316599",
    "#42455b",
    "#e5c772",
    "43231434",
    "suit",
  ),
  teru_short: outfit(
    "Teruki · Short Hair",
    "#e3b397",
    "#d9ac57",
    "#a2b96d",
    "#474951",
    "#f2db9e",
    "21233212",
    "crew",
  ),
  dimple: outfit(
    "Dimple",
    "#75ce55",
    "#4ea33f",
    "#65b149",
    "#4f9244",
    "#e8db64",
    "21222212",
    "crew",
    "dimple",
  ),
  sho: outfit(
    "Shō Suzuki",
    "#e7ae91",
    "#a43f38",
    "#c9b65d",
    "#484560",
    "#e2d587",
    "41233413",
    "jacket",
  ),
  toichiro: outfit(
    "Tōichirō Suzuki",
    "#d9a589",
    "#b36d43",
    "#eee1c6",
    "#514654",
    "#993b37",
    "43221123",
    "suit",
  ),
  serizawa: outfit(
    "Katsuya Serizawa",
    "#c89378",
    "#322934",
    "#6d595e",
    "#53434d",
    "#cc9d87",
    "33434344",
    "jacket",
  ),
  mogami: outfit(
    "Keiji Mogami",
    "#bb9b92",
    "#231c27",
    "#534547",
    "#403539",
    "#b19786",
    "43224334",
    "suit",
    "spirit",
  ),
  musashi: outfit(
    "Musashi Goda",
    "#c89676",
    "#604330",
    "#e0d3b8",
    "#3c5674",
    "#c76c58",
    "32222223",
    "club",
  ),
};

export function paintPsychicSkin(s, part, face, x, y, w) {
  const front = face === 5;
  if (part === "head") {
    if (
      face === 2 ||
      (face === 4 && y < 7) ||
      (!front && face !== 3 && y < 3) ||
      (front && y < Number(s.fringe[x]))
    )
      return s.hair;
    if (!front) return s.skin;
    if (y === 4 && [1, 2, 5, 6].includes(x)) {
      if (s.face === "unknown") return "#f8edff";
      if (s.face === "spirit" || s.face === "awakened")
        return [2, 5].includes(x) ? "#ab3950" : "#fff6e4";
      return [2, 5].includes(x) ? "#312933" : "#fff5e8";
    }
    if (s.face === "dimple" && y === 5 && [0, 7].includes(x)) return "#e97574";
    if (y === 6 && [3, 4].includes(x))
      return s.face === "unknown" ? s.skin : "#965d54";
    return s.skin;
  }
  if (part === "arm") {
    if (face === 3 || y >= (s.clothing === "club" ? 4 : 10)) return s.skin;
    return y === 9 && s.clothing === "suit" ? "#eee7dd" : s.shirt;
  }
  if (part === "leg") {
    if (face === 3 || y >= 10)
      return s.clothing === "uniform" ? "#2c2531" : "#464048";
    return y === 0 ? "#3a3240" : s.trousers;
  }
  if (!front) return s.shirt;
  const center = Math.abs(x - (w - 1) / 2);
  if (s.clothing === "uniform" && x === 4 && [2, 5, 8, 11].includes(y))
    return s.accent;
  if (s.clothing === "suit") {
    if (center < (7 - y) * 0.47) return x === 4 && y > 1 ? s.accent : "#efe8d8";
    if (y === 7 && x === 4) return s.accent;
  }
  if (s.clothing === "jacket" && center < 1) return "#514954";
  if (s.clothing === "crew" && y >= 5 && y <= 6 && center < 3) return s.accent;
  if (s.clothing === "club" && (y === 6 || (x === y - 2 && y > 2 && y < 8)))
    return s.accent;
  return y === 0 && center < 1.5 ? s.skin : s.shirt;
}
