import { cp, mkdir } from "node:fs/promises";

await mkdir("public", { recursive: true });
for (const entry of [
  "assets",
  "audio",
  "favicon.png",
  "feed.xml",
  "styles.css",
  "script.js",
  "player.js",
  "CNAME",
  ".nojekyll",
]) {
  await cp(entry, `public/${entry}`, { recursive: true });
}
