import { writeFile } from "node:fs/promises";
import { parseXml } from "@rgrove/parse-xml";
import { buildFeed } from "./build-feed.mjs";

try {
  const { feed, count } = await buildFeed();
  validateFeed(feed, count);
  if (process.argv.includes("--write")) {
    await writeFile("feed.xml", feed);
  }
  console.log("The podcast feed is valid.");
} catch (error) {
  console.error(`Feed check failed: ${error.message}`);
  process.exitCode = 1;
}

function required(parent, name) {
  const matches = parent.children.filter((child) => child.name === name);
  if (matches.length !== 1) throw new Error(`Expected one <${name}> in <${parent.name}>.`);
  return matches[0];
}

function requiredText(parent, name) {
  const text = required(parent, name).text.trim();
  if (!text || text === "undefined" || text === "null") {
    throw new Error(`Missing <${name}> text in <${parent.name}>.`);
  }
  return text;
}

function checkUrl(value, field) {
  if (!["https:", "http:"].includes(URL.parse(value)?.protocol)) {
    throw new Error(`Invalid ${field} URL: ${value}`);
  }
}

function validateFeed(feed, count) {
  const { root } = parseXml(feed);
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
  const categories = channel.children.filter((child) => child.name === "itunes:category");
  if (!categories.length || categories.some((category) => !category.attributes.text?.trim())) {
    throw new Error("Missing podcast category.");
  }
  if (!["true", "false"].includes(requiredText(channel, "itunes:explicit"))) {
    throw new Error("Expected true or false for <itunes:explicit>.");
  }

  const items = channel.children.filter((child) => child.name === "item");
  if (!items.length) throw new Error("The feed has no published episodes.");
  if (items.length !== count) {
    throw new Error(`Expected ${count} episodes in the feed, found ${items.length}.`);
  }

  const guids = new Set();
  const urls = new Set();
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
    if (!/^[1-9]\d*$/.test(length) || !/^audio\/.+/.test(type)) {
      throw new Error(`${title}: expected a positive enclosure length and an audio MIME type.`);
    }
  }
}
