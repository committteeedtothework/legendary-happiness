import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const bytes = await readFile("public/models/shadow/shadow.glb");
const text =
  "// User-supplied Guilherme Navarro model, CC BY 4.0; see public/models/shadow/NOTICE.txt.\nexport const SHADOW_GLB=" +
  JSON.stringify({
    base64: bytes.toString("base64"),
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  }) +
  ";\n";
let old;
try {
  old = await readFile("src/shadow-model-data.js", "utf8");
} catch {}
if (old !== text) await writeFile("src/shadow-model-data.js", text);
console.log("Embedded supplied Shadow model.");
