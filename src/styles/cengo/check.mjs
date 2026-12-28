// Bu klasördeki tasarım sistemi dosyaları elle değişmiş mi? Değiştiyse 1 ile çıkar.
// Projeye sync ile kopyalanır: node <klasör>/check.mjs
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const { version, files } = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
const bad = Object.entries(files).filter(([file, hash]) => !existsSync(join(dir, file)) || createHash("sha256").update(readFileSync(join(dir, file))).digest("hex") !== hash);
if (bad.length) {
  console.error(`cengo-design-system ${version} dosyaları değişmiş; değişikliği cengo-design-system reposunda yap:\n- ${bad.map(([file]) => file).join("\n- ")}`);
  process.exit(1);
}
console.log(`cengo-design-system ${version}: ${Object.keys(files).length} dosya aynı`);
