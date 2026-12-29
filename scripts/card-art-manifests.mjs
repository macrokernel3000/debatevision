import { existsSync, readFileSync, readdirSync } from "node:fs";

const illustrations = new URL("../assets/illustrations/", import.meta.url);

// The renderer and the coverage report must count the same cells, including gaps.
export function* cardArtManifests() {
  const files = ["locations/atlas.json", "roles/atlas.json", "roles/legacy-atlas.json"];
  for (const group of ["items", "celebrities", "worlds"]) {
    const directory = new URL(group + "/", illustrations);
    if (!existsSync(directory)) continue;
    for (const file of readdirSync(directory).sort()) {
      if (/^atlas-\d+\.json$/.test(file)) files.push(group + "/" + file);
    }
  }
  const keys = new Set();
  for (const file of files) {
    const url = new URL(file, illustrations);
    const { deckId, cards, columns, rows, image, scale = 1, heroFocusY = {} } = JSON.parse(readFileSync(url, "utf8"));
    if (deckId !== file.split("/")[0] || ![columns, rows].every(n => Number.isInteger(n) && n > 0)
      || !Array.isArray(cards) || !cards.length || cards.length > columns * rows) throw new Error("Invalid atlas: " + file);
    if (!Number.isFinite(scale) || scale < 1 || scale > 1.4) throw new Error("Invalid atlas scale: " + file);
    if (!image || !existsSync(new URL(image, url))) throw new Error("Missing atlas image: " + file);
    for (const [index, name] of cards.entries()) {
      if (name === null) continue;
      if (typeof name !== "string" || !name.trim()) throw new Error(`Invalid card: ${file} [${index}]`);
      const key = deckId + ":" + name;
      if (keys.has(key)) throw new Error("Duplicate atlas card: " + key);
      keys.add(key);
    }
    if (Object.entries(heroFocusY).some(([name, value]) => !cards.includes(name) || !Number.isFinite(value) || value < 0 || value > 100)) throw new Error("Invalid hero focus: " + file);
    yield { deckId, cards, columns, rows, image, scale, heroFocusY };
  }
}
