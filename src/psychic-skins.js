// Original 8-pixel faces and costumes for the shared player proportions.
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

// H/h are hair and highlight, E/W eyes, S skin shadow, L skin light,
// M mouth, and R spirit cheek marks.
const faces = {
  mob_school: [
    "HHhhhhHH",
    "HhhhhhhH",
    "HHHHHHHH",
    "HLLLLLLH",
    "S.E..E.S",
    "S...L..S",
    "S..MM..S",
    "SS....SS",
  ],
  mob_awakened: [
    "HHhHHhHH",
    "HhHLLhHH",
    "HHLLLLHH",
    "HLE..ELH",
    "S.W..W.S",
    "S..LL..S",
    "S..MM..S",
    "SSSSSSSS",
  ],
  mob_unknown: [
    "HhhHHhhH",
    "HHHLLHHH",
    "HHL..LHH",
    "HL....LH",
    "S.WW.WWS",
    "S......S",
    "SS....SS",
    "SSSSSSSS",
  ],
  reigen: [
    "HhhHHhhH",
    "hhHHhhhH",
    "HHhhh..H",
    "HHL.LL.E",
    "SWE..EWS",
    "S...S..S",
    "S...MMM.",
    "SS....SS",
  ],
  ritsu: [
    "HHhhhhHH",
    "HhhhhhHH",
    "HHhH.LHH",
    "HHEL.EHH",
    "H.WE.EWS",
    "S..L...S",
    "S...M..S",
    "SSS..SSS",
  ],
  teru: [
    "hhhHHhhH",
    "HhhHhhHH",
    "HHhHHLLH",
    "HHL.EL.H",
    "SWE..EWS",
    "S...L..S",
    "S..MMM.S",
    "SS....SS",
  ],
  teru_short: [
    "HHHhhHHH",
    "HHhhHhHH",
    "HHLLLLHH",
    "H.E..E.H",
    "SWE..EWS",
    "S...L..S",
    "S...MM.S",
    "SS....SS",
  ],
  dimple: [
    "SSLLSSSS",
    "SLLLLLLS",
    "LLLSLSLL",
    "L.E...EL",
    "LWW.SWWL",
    "RRR..RRR",
    "SR.MW.RS",
    "SSSLLSSS",
  ],
  sho: [
    "HhhHHhhH",
    "hHhHhhHH",
    "HHhLLhHH",
    "HSL..ELH",
    "SWE..EWS",
    "S.L.L..S",
    "S...MMM.",
    "SS....SS",
  ],
  toichiro: [
    "hhhHhhhh",
    "HhHhHHHH",
    "HhLLLLSH",
    "H.ESSE.H",
    "S.E..E.S",
    "SS..SS.S",
    "SS.MMM.S",
    "SSSSSSSS",
  ],
  serizawa: [
    "HHhHHhhH",
    "HhHHhhHH",
    "HHHhhHHH",
    "HHWLLWHH",
    "HWE..EWH",
    "S..LL..S",
    "SS.MMS.S",
    "SSSSSSSS",
  ],
  mogami: [
    "HHhHHhHH",
    "HhhhhhhH",
    "HHHhHHHH",
    "HHESS.HH",
    "HWE..EWH",
    "S.S..S.S",
    "SS.M..SS",
    "SSSSSSSS",
  ],
  musashi: [
    "HHhhhHHH",
    "HhhHhhHH",
    "HHLLLLHH",
    "H.EE.EEH",
    "S.WE.EWS",
    "S..LL..S",
    "S.MWWM.S",
    "SSSSSSSS",
  ],
};
const complexions = {
  mob_unknown: { W: "#f8edff", L: "#392849", S: "#191424", E: "#1a1126" },
  mob_awakened: { E: "#d04d63", W: "#fff7e6" },
  mogami: { E: "#a43851", W: "#fff0e4" },
  teru: { E: "#674528" },
  teru_short: { E: "#674528" },
  dimple: {
    L: "#b5f581",
    S: "#479d53",
    R: "#ed585f",
    M: "#194f34",
    E: "#173e2a",
  },
  toichiro: { E: "#793c30", S: "#a36650" },
};

// Shallow hair relief along the forehead, measured in texture pixels.
const crowns = {
  mob_school: [[0, 8, 0, 8, 0.32, 7]],
  mob_awakened: [
    [-2.4, 8, 0, 2, 0.85, 6],
    [0, 8, 1, 2.6, 1.35, 6],
    [2.2, 8, 0.8, 2, 0.65, 5],
  ],
  mob_unknown: [
    [-2.7, 8, 0.8, 1.8, 0.85, 5],
    [0, 8, 1, 2.8, 1.55, 6],
    [2.8, 8, 1.4, 1.6, 1, 4],
  ],
  reigen: [
    [-0.8, 8, -0.9, 6, 0.55, 4.8],
    [-1.8, 8, -1.9, 3.5, 0.35, 3.8],
  ],
  ritsu: [
    [0.8, 8, 0, 6, 0.52, 6.4],
    [1.7, 8, -2.2, 3.8, 0.5, 3.1],
  ],
  teru: [
    [-1.5, 8, -0.8, 4.8, 0.8, 5.8],
    [1.2, 8, 0.4, 4, 0.46, 6],
  ],
  teru_short: [[0, 8, 0.3, 6.8, 0.32, 6.4]],
  dimple: [
    [0.9, 8, 1, 3.4, 0.75, 3.8],
    [1.3, 8.75, 1.5, 1.6, 0.42, 2.4],
  ],
  sho: [
    [-2.3, 8, 0.55, 2.9, 0.84, 5.6],
    [0.1, 8, 0, 2.6, 1.4, 5.8],
    [2.7, 8, 1, 1.7, 0.65, 5.5],
  ],
  toichiro: [
    [0.5, 8, -0.6, 6.8, 0.65, 6.1],
    [2.1, 8, 0.8, 3, 0.45, 5],
  ],
  serizawa: [
    [-2.25, 8, 0.1, 3.2, 0.55, 6.3],
    [0.1, 8, -0.2, 3.9, 0.8, 6.8],
    [2.3, 8, 0.9, 2.9, 0.64, 5.1],
  ],
  mogami: [[0, 8, 0.9, 7.8, 0.35, 6]],
  musashi: [[0, 8, 0.8, 6.5, 0.63, 5.8]],
};
const identity = (s) => (s.style === "mob_casual" ? "mob_school" : s.style);
export const psychicHairPlates = (s) => crowns[identity(s)] || [];

const highlights = {
  mob_school: "#373644",
  mob_awakened: "#5a4269",
  mob_unknown: "#292038",
  reigen: "#f1bb75",
  ritsu: "#4c465f",
  teru: "#f2d277",
  teru_short: "#f4d683",
  dimple: "#95e365",
  sho: "#eb6850",
  toichiro: "#d99a60",
  serizawa: "#554653",
  mogami: "#3b2d44",
  musashi: "#815737",
};

export function paintPsychicSkin(s, part, face, x, y, w) {
  const front = face === 5;
  if (part === "head") {
    const id = identity(s);
    const highlight = highlights[id];
    const palette = {
      H: s.hair,
      h: highlight,
      E: "#2a2338",
      W: "#fff1dc",
      L: "#efc3a4",
      S: "#b77766",
      M: "#8b4d48",
      ...complexions[id],
    };
    if (front) return palette[faces[id]?.[y]?.[x]] || s.skin;
    if (s.face === "dimple") {
      if (face === 2 || y < 2) return highlight;
      if (y > 5 || x === 0) return palette.S;
      return s.skin;
    }
    if (face === 2)
      return (x + y * 2 + Number(s.fringe[x])) % 7 < 2 ? highlight : s.hair;
    if (face === 3) return palette.S;
    const hairline =
      face === 4 ? 6 : Number(s.fringe[face === 0 ? 7 - x : x]) + 1;
    if (y < hairline) return y === 1 && x % 3 === 1 ? highlight : s.hair;
    return y === 7 || (x === 0 && y > 4) ? palette.S : s.skin;
  }
  if (part === "arm") {
    if (face === 3 || y >= (s.clothing === "club" ? 4 : 10)) return s.skin;
    if (y === 9 && s.clothing === "suit") return "#eee7dd";
    if (
      y === 8 &&
      (s.clothing === "uniform" || s.clothing === "jacket") &&
      x === w - 1
    )
      return s.accent;
    return s.shirt;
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
  if (s.clothing === "jacket") {
    if (center < 1) return y < 4 ? s.accent : "#514954";
    if (y === 8 && center > 1 && center < 3.5) return s.accent;
  }
  if (s.style === "dimple")
    return x >= 2 && x <= 5 && y >= 1 && y + Math.abs(x - 3) < 10
      ? "#95db54"
      : s.shirt;
  if (s.clothing === "crew" && y >= 5 && y <= 6 && center < 3) return s.accent;
  if (s.clothing === "club" && (y === 6 || (x === y - 2 && y > 2 && y < 8)))
    return s.accent;
  return y === 0 && center < 1.5 ? s.skin : s.shirt;
}
