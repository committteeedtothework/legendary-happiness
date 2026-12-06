// The common item output contract. Existing 16px art remains exact; legacy
// curves, resampled pack images and rendered model icons use the same grid.
export const PIXEL_STYLE = Object.freeze({
  itemPixels: 16,
  modelIconPixels: 32,
  maxColors: 32,
  alphaThreshold: 128,
  creaturePixels: 16,
});
function paletteFor(colors, limit) {
  let boxes = [colors];
  const spread = (b) => {
    const min = [255, 255, 255],
      max = [0, 0, 0];
    for (const c of b)
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], c[k]);
        max[k] = Math.max(max[k], c[k]);
      }
    const ranges = max.map((v, k) => v - min[k]);
    return {
      range: Math.max(...ranges),
      axis: ranges.indexOf(Math.max(...ranges)),
    };
  };
  while (boxes.length < limit) {
    let choice = -1,
      range = 0;
    for (let i = 0; i < boxes.length; i++) {
      const s = spread(boxes[i]);
      if (boxes[i].length > 1 && s.range > range) {
        choice = i;
        range = s.range;
      }
    }
    if (choice < 0) break;
    const b = boxes.splice(choice, 1)[0],
      axis = spread(b).axis;
    b.sort((a, c) => a[axis] - c[axis]);
    const total = b.reduce((n, c) => n + c[3], 0);
    let n = 0,
      split = 1;
    for (let i = 0; i < b.length - 1; i++) {
      n += b[i][3];
      split = i + 1;
      if (n >= total / 2) break;
    }
    boxes.push(b.slice(0, split), b.slice(split));
  }
  return boxes.map((b) => {
    const weight = b.reduce((n, c) => n + c[3], 0);
    return [0, 1, 2].map((k) =>
      Math.round(b.reduce((n, c) => n + c[k] * c[3], 0) / weight),
    );
  });
}
export function enforcePixelData(
  data,
  {
    maxColors = PIXEL_STYLE.maxColors,
    alphaThreshold = PIXEL_STYLE.alphaThreshold,
  } = {},
) {
  const histogram = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < alphaThreshold) {
      data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
      continue;
    }
    data[i + 3] = 255;
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    const old = histogram.get(key);
    if (old) old[3]++;
    else histogram.set(key, [data[i], data[i + 1], data[i + 2], 1]);
  }
  if (histogram.size <= maxColors) return data;
  const palette = paletteFor([...histogram.values()], maxColors),
    mapped = new Map();
  for (const [key, c] of histogram) {
    let best = palette[0],
      distance = Infinity;
    for (const p of palette) {
      const d = (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2 + (c[2] - p[2]) ** 2;
      if (d < distance) {
        distance = d;
        best = p;
      }
    }
    mapped.set(key, best);
  }
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3]) {
      const c = mapped.get((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
    }
  return data;
}
export function pixelIconCanvas(source, size = PIXEL_STYLE.itemPixels) {
  const small = document.createElement("canvas");
  small.width = small.height = size;
  const c = small.getContext("2d");
  c.imageSmoothingEnabled = false;
  c.drawImage(source, 0, 0, size, size);
  const image = c.getImageData(0, 0, size, size);
  enforcePixelData(image.data);
  c.putImageData(image, 0, 0);
  const result = document.createElement("canvas");
  result.width = result.height = 32;
  const r = result.getContext("2d");
  r.imageSmoothingEnabled = false;
  r.drawImage(small, 0, 0, 32, 32);
  return result;
}
