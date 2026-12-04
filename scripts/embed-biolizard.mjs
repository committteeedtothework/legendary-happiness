import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
for (const [path, file, key, extra] of [
  [
    "public/models/biolizard/biolizard-rigged.glb",
    "src/biolizard-model-data.js",
    "BIOLIZARD_GLB",
    {},
  ],
  [
    "public/audio/biolizard/boss-biolizard.mp3",
    "src/biolizard-music-data.js",
    "BIOLIZARD_MUSIC",
    { duration: 206.158367 },
  ],
]) {
  const bytes = await readFile(path),
    text =
      "// User-supplied Biolizard asset; see its public NOTICE.txt.\nexport const " +
      key +
      "=" +
      JSON.stringify({
        ...extra,
        base64: bytes.toString("base64"),
        bytes: bytes.length,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      }) +
      ";\n";
  let old;
  try {
    old = await readFile(file, "utf8");
  } catch {}
  if (text !== old) await writeFile(file, text);
  console.log("Embedded", path);
}
