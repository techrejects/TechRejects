// Builds the podcast RSS feed (feed.xml) from the episode files in episodes/.
//
// Each episodes/*.md file is one episode: a block of details between "---" lines,
// then the show notes in Markdown. Files whose names start with "_" are ignored.
//
//   ---
//   title: Hype, hardware and other rejects
//   date: 2026-12-18T09:00:00Z
//   audio: audio/2026-12-18-hype-and-hardware.mp3
//   duration: 52:14        (optional)
//   season: 1              (optional)
//   episode: 3             (optional)
//   explicit: no           (optional, defaults to the show's setting)
//   id: ep-003             (optional, defaults to the file name)
//   ---
//   Show notes...
//
// The id is the episode's permanent ID in podcast apps: never change it once published.
// The audio is a file committed to this repository, given as a path from the repository
// root; the feed links to it on the website. Episodes dated in the future are left out
// until a build runs after that time.
//
// Usage: node scripts/build-feed.mjs [output path]
// Env:   EPISODES_DIR  read episodes from another folder (for testing)

import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const AUDIO_TYPES = {
  mp3: "audio/mpeg",
  m4a: "audio/x-m4a",
  aac: "audio/aac",
  ogg: "audio/ogg",
  opus: "audio/opus",
  wav: "audio/wav",
};

const repoRoot = new URL("..", import.meta.url).pathname;
const show = JSON.parse(await readFile(path.join(repoRoot, "podcast.json"), "utf8"));
const episodesDir = process.env.EPISODES_DIR ?? path.join(repoRoot, "episodes");
// Audio paths are relative to the folder above episodes/, which is the repository root.
const siteRoot = path.dirname(path.resolve(episodesDir));
const outputPath = process.argv[2] ?? "feed.xml";

const now = new Date();
const episodes = [];
for (const file of await episodeFiles(episodesDir)) {
  const episode = await readEpisode(path.join(episodesDir, file));
  if (episode.published > now) {
    console.log(`Skipping ${file}: dated ${episode.published.toISOString()}, which is in the future.`);
    continue;
  }
  episodes.push(episode);
}
episodes.sort((a, b) => b.published - a.published);
checkUniqueIds(episodes);

await writeFile(outputPath, renderFeed(show, episodes));
console.log(`Wrote ${outputPath} with ${episodes.length} episode(s).`);
if (!show.ownerEmail) {
  console.warn("Warning: podcast.json has no ownerEmail; Apple and Spotify need it to verify the show.");
}

async function episodeFiles(dir) {
  try {
    return (await readdir(dir)).filter((name) => name.endsWith(".md") && !name.startsWith("_")).sort();
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

async function readEpisode(file) {
  const name = path.basename(file);
  const { details, notes } = parseEpisodeFile(await readFile(file, "utf8"), name);

  for (const field of ["title", "date", "audio"]) {
    if (!details[field]) throw new Error(`${name}: "${field}" is missing.`);
  }
  const published = new Date(details.date);
  if (Number.isNaN(published.getTime())) {
    throw new Error(`${name}: date "${details.date}" is not a valid date; use a form like 2026-12-18T09:00:00Z.`);
  }

  const audio = await audioDetails(details.audio, name);
  return {
    guid: `techrejects-${details.id ?? name.replace(/\.md$/, "")}`,
    title: details.title,
    notes,
    published,
    url: audio.url,
    size: audio.size,
    type: audio.type,
    duration: details.duration,
    episode: details.episode,
    season: details.season,
    explicit: details.explicit === undefined ? undefined : /^(y|yes|true)$/i.test(details.explicit),
  };
}

function parseEpisodeFile(text, name) {
  const match = text.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) throw new Error(`${name}: must start with a block of details between "---" lines.`);

  const details = {};
  for (const line of match[1].split("\n")) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const field = line.match(/^([A-Za-z]+):\s*(.*?)\s*$/);
    if (!field) throw new Error(`${name}: cannot read the line "${line}"; expected "name: value".`);
    details[field[1].toLowerCase()] = field[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return { details, notes: match[2].trim() };
}

async function audioDetails(audioPath, name) {
  if (/^[a-z]+:/i.test(audioPath) || path.isAbsolute(audioPath) || audioPath.split(/[\\/]/).includes("..")) {
    throw new Error(`${name}: audio must be a path in this repository, such as audio/episode.mp3, not "${audioPath}".`);
  }

  let size;
  try {
    size = (await stat(path.join(siteRoot, audioPath))).size;
  } catch (error) {
    if (error.code === "ENOENT") throw new Error(`${name}: the audio file ${audioPath} does not exist; is it committed?`);
    throw error;
  }

  const extension = audioPath.split(".").pop().toLowerCase();
  const type = AUDIO_TYPES[extension];
  if (!type) throw new Error(`${name}: "${extension}" is not a supported audio type (${Object.keys(AUDIO_TYPES).join(", ")}).`);
  return { url: new URL(audioPath, show.siteUrl).href, size, type };
}

function checkUniqueIds(episodes) {
  const seen = new Set();
  for (const { guid } of episodes) {
    if (seen.has(guid)) throw new Error(`Two episodes have the id "${guid}".`);
    seen.add(guid);
  }
}

function renderFeed(show, episodes) {
  const categories = show.categories
    .map(({ name, sub }) =>
      sub
        ? `    <itunes:category text="${xml(name)}">\n      <itunes:category text="${xml(sub)}" />\n    </itunes:category>`
        : `    <itunes:category text="${xml(name)}" />`,
    )
    .join("\n");

  const owner = show.ownerEmail
    ? `    <itunes:owner>\n      <itunes:name>${xml(show.ownerName)}</itunes:name>\n      <itunes:email>${xml(show.ownerEmail)}</itunes:email>\n    </itunes:owner>\n`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"
  xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"
  xmlns:content="http://purl.org/rss/1.0/modules/content/"
  xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(show.title)}</title>
    <link>${xml(show.siteUrl)}</link>
    <atom:link href="${xml(show.feedUrl)}" rel="self" type="application/rss+xml" />
    <description>${xml(show.description)}</description>
    <language>${xml(show.language)}</language>
    <copyright>${xml(show.copyright)}</copyright>
    <image>
      <url>${xml(show.image)}</url>
      <title>${xml(show.title)}</title>
      <link>${xml(show.siteUrl)}</link>
    </image>
    <itunes:image href="${xml(show.image)}" />
    <itunes:author>${xml(show.author)}</itunes:author>
${owner}${categories}
    <itunes:explicit>${show.explicit ? "true" : "false"}</itunes:explicit>
    <itunes:type>${xml(show.type)}</itunes:type>
${episodes.map((episode) => renderEpisode(show, episode)).join("")}  </channel>
</rss>
`;
}

function renderEpisode(show, episode) {
  const optional = [
    episode.duration && `      <itunes:duration>${xml(episode.duration)}</itunes:duration>`,
    episode.season && `      <itunes:season>${xml(episode.season)}</itunes:season>`,
    episode.episode && `      <itunes:episode>${xml(episode.episode)}</itunes:episode>`,
    episode.explicit !== undefined && `      <itunes:explicit>${episode.explicit ? "true" : "false"}</itunes:explicit>`,
  ].filter(Boolean);

  return `    <item>
      <title>${xml(episode.title)}</title>
      <itunes:title>${xml(episode.title)}</itunes:title>
      <link>${xml(show.siteUrl)}</link>
      <guid isPermaLink="false">${xml(episode.guid)}</guid>
      <pubDate>${episode.published.toUTCString()}</pubDate>
      <description>${xml(episode.notes)}</description>
      <content:encoded>${cdata(notesToHtml(episode.notes))}</content:encoded>
      <enclosure url="${xml(episode.url)}" length="${episode.size}" type="${episode.type}" />
      <itunes:episodeType>full</itunes:episodeType>
${optional.map((line) => `${line}\n`).join("")}    </item>
`;
}

// Podcast apps get simple HTML from the Markdown show notes:
// paragraphs, line breaks, [text](url) links and bare URLs.
function notesToHtml(notes) {
  return notes
    .split(/\n{2,}/)
    .filter((paragraph) => paragraph.trim())
    .map((paragraph) => `<p>${linkify(xml(paragraph.trim())).replace(/\n/g, "<br />")}</p>`)
    .join("\n");
}

function linkify(escaped) {
  const tokens = [];
  const withMarkdownLinks = escaped.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, text, url) => {
    tokens.push(`<a href="${url}">${text}</a>`);
    return `\u0000${tokens.length - 1}\u0000`;
  });
  return withMarkdownLinks
    .replace(/https?:\/\/[^\s<]*[^\s<.,;:!?)]/g, (url) => `<a href="${url}">${url}</a>`)
    .replace(/\u0000(\d+)\u0000/g, (_, index) => tokens[index]);
}

function xml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function cdata(value) {
  return `<![CDATA[${value.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
}
