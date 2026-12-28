import { readFileSync } from "node:fs";
import path from "node:path";

const template = readFileSync(path.join(process.cwd(), "index.html"), "utf8");
const bodyMatch: RegExpMatchArray | null = template.match(
  /<body>([\s\S]*?)<script src="script\.js"><\/script>/,
);
if (!bodyMatch?.[1]) throw new Error("Site template is missing its body or scripts.");
const body: string = bodyMatch[1];
const mainStart = body.indexOf('<main id="top">');
const mainEnd = body.indexOf("</main>") + "</main>".length;
if (mainStart < 0 || mainEnd < "</main>".length)
  throw new Error("Site template is missing its main section.");
const rootPaths = (html: string): string =>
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
