import { readFileSync } from "node:fs";
import path from "node:path";

const template = readFileSync(path.join(process.cwd(), "index.html"), "utf8");
const body = template.split("<body>")[1].split('<script src="script.js"></script>')[0];
const mainStart = body.indexOf('<main id="top">');
const mainEnd = body.indexOf("</main>") + "</main>".length;
const rootPaths = (html: string) =>
  html
    .replace(/href="#(about|watch|signal|hosts|feedback)"/g, 'href="/#$1"')
    .replace(/href="#top"/g, 'href="/#top"')
    .replace(/(src|href)="(assets\/|feed\.xml)/g, '$1="/$2');
export const header = rootPaths(body.slice(0, mainStart)).replace(
  '<a href="/#watch">Watch</a>',
  '<a href="/#watch">Watch</a><a href="/archive/">Archive</a>',
);
export const home = rootPaths(body.slice(mainStart, mainEnd));
export const footer = rootPaths(body.slice(mainEnd));
