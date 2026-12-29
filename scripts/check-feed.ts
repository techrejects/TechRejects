import { readFile } from "node:fs/promises";
import { parseXml, XmlElement } from "@rgrove/parse-xml";
import { buildFeed } from "./build-feed.js";

try {
  const { feed, count } = await buildFeed();
  validateFeed(feed, count);
  const committed = await readFile(new URL("../feed.xml", import.meta.url), "utf8");
  if (feed !== committed) {
    throw new Error("feed.xml is out of date. Run `just feed` and commit the updated file.");
  }
  console.log("feed.xml is valid and up to date.");
} catch (error) {
  console.error(`Feed check failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}

function childElements(parent: XmlElement): XmlElement[] {
  return parent.children.filter((child): child is XmlElement => child instanceof XmlElement);
}

function required(parent: XmlElement, name: string): XmlElement {
  const matches = childElements(parent).filter((child) => child.name === name);
  if (matches.length !== 1) throw new Error(`Expected one <${name}> in <${parent.name}>.`);
  const match: XmlElement | undefined = matches[0];
  if (!match) throw new Error(`Missing <${name}> in <${parent.name}>.`);
  return match;
}

function requiredText(parent: XmlElement, name: string): string {
  const text = required(parent, name).text.trim();
  if (!text || text === "undefined" || text === "null") {
    throw new Error(`Missing <${name}> text in <${parent.name}>.`);
  }
  return text;
}

function checkUrl(value: string | undefined, field: string): asserts value is string {
  if (!value) throw new Error(`Invalid ${field} URL: ${value}`);
  const protocol = URL.parse(value)?.protocol;
  if (protocol !== "https:" && protocol !== "http:") {
    throw new Error(`Invalid ${field} URL: ${value}`);
  }
}

function validateFeed(feed: string, count: number): void {
  const { root } = parseXml(feed);
  if (!(root instanceof XmlElement)) throw new Error("Expected an RSS document.");
  if (root.name !== "rss" || root.attributes.version !== "2.0") {
    throw new Error("Expected an RSS 2.0 feed.");
  }
  if (root.attributes["xmlns:itunes"] !== "http://www.itunes.com/dtds/podcast-1.0.dtd") {
    throw new Error("Missing or invalid iTunes namespace.");
  }

  const channel = required(root, "channel");
  for (const name of ["title", "description", "language", "itunes:author"]) {
    requiredText(channel, name);
  }
  checkUrl(requiredText(channel, "link"), "website");
  checkUrl(required(channel, "atom:link").attributes.href, "feed");
  checkUrl(required(channel, "itunes:image").attributes.href, "artwork");
  const categories = childElements(channel).filter((child) => child.name === "itunes:category");
  if (!categories.length || categories.some((category) => !category.attributes.text?.trim())) {
    throw new Error("Missing podcast category.");
  }
  if (!["true", "false"].includes(requiredText(channel, "itunes:explicit"))) {
    throw new Error("Expected true or false for <itunes:explicit>.");
  }

  const items = childElements(channel).filter((child) => child.name === "item");
  if (!items.length) throw new Error("The feed has no published episodes.");
  if (items.length !== count) {
    throw new Error(`Expected ${count} episodes in the feed, found ${items.length}.`);
  }

  const guids = new Set<string>();
  const urls = new Set<string>();
  for (const item of items) {
    const title = requiredText(item, "title");
    const guid = requiredText(item, "guid");
    if (guids.has(guid)) throw new Error(`${title}: duplicate GUID ${guid}.`);
    guids.add(guid);
    if (Number.isNaN(Date.parse(requiredText(item, "pubDate")))) {
      throw new Error(`${title}: invalid publication date.`);
    }

    const { url, length, type } = required(item, "enclosure").attributes;
    checkUrl(url, `${title} enclosure`);
    if (urls.has(url)) throw new Error(`${title}: duplicate enclosure URL ${url}.`);
    urls.add(url);
    if (!length || !type || !/^[1-9]\d*$/.test(length) || !/^audio\/.+/.test(type)) {
      throw new Error(`${title}: expected a positive enclosure length and an audio MIME type.`);
    }
  }
}
