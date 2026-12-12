import { ATLAS_COLS, BLOCKS } from "./data.js";

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i,i+2),16));
export function paintFarmAtlas(canvas) {
  const ctx = canvas.getContext("2d");
  for (const b of BLOCKS) {
    if (!b.farmArt && !b.crop && !b.automation) continue;
    for (let face = 0; face < 3; face++) {
      const image = ctx.createImageData(16,16);
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++) {
          const base = farmPixel(b,face,x,y);
          if (!base) continue;
          const variation = 0.9 + ((x*5 ^ y*11) & 15) / 75;
          image.data.set([...rgb(base).map(v => Math.round(v*variation)),255], (x+y*16)*4);
        }
      const tile = b.artTile+face;
      ctx.putImageData(image,(tile % ATLAS_COLS)*16,Math.floor(tile/ATLAS_COLS)*16);
    }
  }
}
function farmPixel(b,face,x,y) {
  if (b.shape === "wire") {
    const c = b.signal === 0 ? "#6a2b29" : b.signal < 6 ? "#a63932" : b.signal < 12 ? "#d14237" : "#eb563b";
    return x>=6 && x<=9 || y>=6 && y<=9 ? c : null;
  }
  if (b.signalLamp) {
    if (x<2 || x>13 || y<2 || y>13 || x===7 || y===7) return "#533f32";
    return b.light ? ((x+y)%4===0 ? "#ffe0a5" : "#f8ba6b") : "#926442";
  }
  if (b.shape === "ender_chest") {
    if (face === 1 && y>=6 && y<10 && x>=6 && x<10) return x===6 || y===6 ? "#cee988" : "#8cae66";
    if (x===0 || x===15 || y===0 || y===15 || y===9) return "#203840";
    return (x*3+y)%7<2 ? "#4c7469" : "#345552";
  }
  if (b.shape === "hopper") return face === 0 && x>1 && x<14 && y>1 && y<14 ?
    "#383e44" : x%5===0 ? "#78828b" : "#5b656e";
  if (b.shape === "lever") return y<9 ? "#a87f56" : b.switchPowered ? "#ad5e4b" : "#737273";
  if (b.crop) {
    const {age,item} = b.crop;
    if (y < 12 - age * 3 || x < 2 || x > 13) return null;
    if (item === "sweet_berries") {
      if (age >= 2 && ((x+2*y)%7===3) && y > 8-age) return "#c13b4b";
      return (x+y)%5 < 3 ? "#587c38" : null;
    }
    if (b.crop.fruit) {
      if (x >= 7 && x <= 8) return age === 3 ? "#b5a240" : "#6b9439";
      return y > 9 && (x+y)%6 < 2 ? "#779d45" : null;
    }
    if (age === 3 && y >= 10 && (x+y)%7 < 3)
      return item === "carrot" ? "#d67435" : item === "potato" ? "#bd9b53" : "#a94a59";
    return (x + y % 3) % 4 < 2 ? (item === "beetroot_seeds" ? "#548449" : "#7c9f46") : null;
  }
  if (b.shape === "farmland")
    return face === 0 && y % 4 < 2 ? "#4f3129" : "#73503d";
  if (b.shape === "composter") {
    if (face === 0 && b.compostLevel && x > 1 && x < 14 && y > 1 && y < 14)
      return b.compostLevel === 8 ? ((x+2*y)%5 < 2 ? "#e1d7aa" : "#675140") : "#65513a";
    return face === 1 && (y === 2 || y === 12) ? "#66523e" : x % 4 === 0 ? "#89613f" : b.color;
  }
  if (b.shape === "cake") {
    if (face === 0 && (x*5+y*3)%13 < 2) return "#ae3845";
    return face === 0 || (face === 1 && y < 10) ? "#e8dbbc" : "#ae7947";
  }
  if (b.shape === "cocoa") return x%4===0 ? (b.cocoaAge === 2 ? "#78462e" : "#77823d") : b.color;
  return face === 0 && (x===3 || x===12 || y===3 || y===12) ? "#d5a365" :
    (x+Math.floor(y/3))%5 === 0 ? "#63442e" : b.color;
}
