// Builds the podcast RSS feed (feed.xml) from the episode files in episodes/.
//
// Each episodes/*.md file is one episode: a block of details between "---" lines,
// then the show notes in Markdown. Files whose names start with "_" are ignored.
//
//   ---
//   title: Hype, hardware and other rejects
//   date: 2026-12-18T09:00:00Z
//   audio: audio/2026-12-18-hype-and-hardware.mp3
//   youtube: https://www.youtube.com/watch?v=example (optional)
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
// Usage: npm run build:feed -- [output path]
// Env:   EPISODES_DIR  read episodes from another folder (for testing)
//        FEED_NOW      override the current UTC time (for testing)

import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

interface PodcastShow {
  author: string;
  categories: Array<{ name: string; sub?: string }>;
  copyright: string;
  description: string;
  explicit: boolean;
  feedUrl: string;
  image: string;
  language: string;
  ownerEmail?: string;
  ownerName: string;
  siteUrl: string;
  title: string;
  type: string;
}

interface Episode {
  youtube?: string;
  duration?: string;
  episode?: string;
  explicit?: boolean;
  guid: string;
  notes: string;
  published: Date;
  season?: string;
  size: number;
  title: string;
  type: string;
  url: string;
}

type EpisodeDetails = Record<string, string>;

const AUDIO_TYPES: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/x-m4a",
  aac: "audio/aac",
  ogg: "audio/ogg",
  opus: "audio/opus",
  wav: "audio/wav",
};

const repoRoot = path.resolve(import.meta.dirname, "..");
export function parsePodcastShow(value: unknown): PodcastShow {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("podcast.json must contain a show object.");
  }
  const fields: Record<string, unknown> = Object.fromEntries(Object.entries(value));
  const requiredString = (name: string): string => {
    const field: unknown = fields[name];
    if (typeof field !== "string" || !field.trim()) {
      throw new Error(`podcast.json: ${name} must be a non-empty string.`);
    }
    return field;
  };
  if (typeof fields.explicit !== "boolean")
    throw new Error("podcast.json: explicit must be a boolean.");
  if (fields.ownerEmail !== undefined && typeof fields.ownerEmail !== "string") {
    throw new Error("podcast.json: ownerEmail must be a string.");
  }
  if (!Array.isArray(fields.categories))
    throw new Error("podcast.json: categories must be an array.");
  const categories: PodcastShow["categories"] = fields.categories.map((category: unknown) => {
    if (typeof category !== "object" || category === null || Array.isArray(category)) {
      throw new Error("podcast.json: each category must be an object.");
    }
    const entry: Record<string, unknown> = Object.fromEntries(Object.entries(category));
    if (
      typeof entry.name !== "string" ||
      !entry.name.trim() ||
      (entry.sub !== undefined && typeof entry.sub !== "string")
    ) {
      throw new Error(
        "podcast.json: each category needs a name and an optional string subcategory.",
      );
    }
    return { name: entry.name, sub: entry.sub };
  });
  return {
    author: requiredString("author"),
    categories,
    copyright: requiredString("copyright"),
    description: requiredString("description"),
    explicit: fields.explicit,
    feedUrl: requiredString("feedUrl"),
    image: requiredString("image"),
    language: requiredString("language"),
    ownerEmail: fields.ownerEmail,
    ownerName: requiredString("ownerName"),
    siteUrl: requiredString("siteUrl"),
    title: requiredString("title"),
    type: requiredString("type"),
  };
}
const show: PodcastShow = parsePodcastShow(
  JSON.parse(await readFile(path.join(repoRoot, "podcast.json"), "utf8")) as unknown,
);
const episodesDir = process.env.EPISODES_DIR ?? path.join(repoRoot, "episodes");
// Audio paths are relative to the folder above episodes/, which is the repository root.
const siteRoot = path.dirname(path.resolve(episodesDir));

if (import.meta.main) {
  const outputPath = process.argv[2] ?? "feed.xml";
  const { feed, count } = await buildFeed();
  await writeFile(outputPath, feed);
  console.log(`Wrote ${outputPath} with ${count} episode(s).`);
  if (!show.ownerEmail) {
    console.warn(
      "Warning: podcast.json has no ownerEmail; Apple and Spotify need it to verify the show.",
    );
  }
}

export async function buildFeed(): Promise<{ feed: string; count: number }> {
  const now = new Date(process.env.FEED_NOW ?? Date.now());
  if (Number.isNaN(now.getTime())) throw new Error("FEED_NOW must be a valid date.");
  const episodes: Episode[] = [];
  const guids = new Map<string, string>();
  const enclosures = new Map<string, string>();
  for (const file of await episodeFiles(episodesDir)) {
    const episode = await readEpisode(path.join(episodesDir, file));

    // Check scheduled episodes now so conflicts surface before release day.
    checkUnique(guids, episode.guid, "GUID", file);
    checkUnique(enclosures, episode.url, "enclosure URL", file);

    if (episode.published > now) {
      console.log(
        `Skipping ${file}: dated ${episode.published.toISOString()}, which is in the future.`,
      );
      continue;
    }
    episodes.push(episode);
  }
  episodes.sort((a, b) => b.published.getTime() - a.published.getTime());
  return { feed: renderFeed(show, episodes), count: episodes.length };
}

async function episodeFiles(dir: string): Promise<string[]> {
  return (await readdir(dir))
    .filter((name) => name.endsWith(".md") && !name.startsWith("_"))
    .sort();
}

async function readEpisode(file: string): Promise<Episode> {
  const name = path.basename(file);
  const { details, notes } = parseEpisodeFile(await readFile(file, "utf8"), name);

  for (const field of ["title", "date", "audio"] as const) {
    if (!details[field]) throw new Error(`${name}: "${field}" is missing.`);
  }
  const { title, date, audio: audioPath } = details;
  if (!title || !date || !audioPath) throw new Error(`${name}: missing required details.`);
  const published = new Date(date);
  // Date can silently roll an impossible day into the next month.
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(date) ||
    Number.isNaN(published.getTime()) ||
    published.toISOString().slice(0, 10) !== date.slice(0, 10)
  ) {
    throw new Error(
      `${name}: date "${details.date}" is not a valid UTC date; use a form like 2026-12-18T09:00:00Z.`,
    );
  }

  const audio = await audioDetails(audioPath, name);
  if (details.youtube) {
    try {
      const url = new URL(details.youtube);
      if (
        url.protocol !== "https:" ||
        !["youtube.com", "www.youtube.com", "youtu.be"].includes(url.hostname)
      ) {
        throw new Error("Invalid YouTube URL");
      }
    } catch {
      throw new Error(`${name}: youtube must be a valid HTTPS YouTube URL.`);
    }
  }
  return {
    youtube: details.youtube || undefined,
    guid: `techrejects-${details.id ?? name.replace(/\.md$/, "")}`,
    title,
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

function parseEpisodeFile(text: string, name: string): { details: EpisodeDetails; notes: string } {
  const match = text.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match?.[1] || match[2] === undefined)
    throw new Error(`${name}: must start with a block of details between "---" lines.`);

  const details: EpisodeDetails = {};
  for (const line of match[1].split("\n")) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const field = line.match(/^([A-Za-z]+):\s*(.*?)\s*$/);
    if (!field?.[1] || field[2] === undefined)
      throw new Error(`${name}: cannot read the line "${line}"; expected "name: value".`);
    details[field[1].toLowerCase()] = field[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return { details, notes: match[2].trim() };
}

async function audioDetails(
  audioPath: string,
  name: string,
): Promise<{ url: string; size: number; type: string }> {
  if (
    /^[a-z]+:/i.test(audioPath) ||
    path.isAbsolute(audioPath) ||
    audioPath.split(/[\\/]/).includes("..")
  ) {
    throw new Error(
      `${name}: audio must be a path in this repository, such as audio/episode.mp3, not "${audioPath}".`,
    );
  }

  let size: number;
  try {
    size = (await stat(path.join(siteRoot, audioPath))).size;
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT")
      throw new Error(`${name}: the audio file ${audioPath} does not exist; is it committed?`);
    throw error;
  }

  const extension = audioPath.split(".").pop()?.toLowerCase() ?? "";
  const type = AUDIO_TYPES[extension];
  if (!type)
    throw new Error(
      `${name}: "${extension}" is not a supported audio type (${Object.keys(AUDIO_TYPES).join(", ")}).`,
    );
  return { url: new URL(audioPath, show.siteUrl).href, size, type };
}

function checkUnique(seen: Map<string, string>, value: string, field: string, file: string): void {
  if (seen.has(value)) {
    throw new Error(`${file} and ${seen.get(value)} share the same ${field}: ${value}`);
  }
  seen.set(value, file);
}

function renderFeed(show: PodcastShow, episodes: Episode[]): string {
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

function renderEpisode(show: PodcastShow, episode: Episode): string {
  const optional = [
    episode.youtube &&
      `      <atom:link rel="alternate" type="text/html" href="${xml(episode.youtube)}" />`,
    episode.duration && `      <itunes:duration>${xml(episode.duration)}</itunes:duration>`,
    episode.season && `      <itunes:season>${xml(episode.season)}</itunes:season>`,
    episode.episode && `      <itunes:episode>${xml(episode.episode)}</itunes:episode>`,
    episode.explicit !== undefined &&
      `      <itunes:explicit>${episode.explicit ? "true" : "false"}</itunes:explicit>`,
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
function notesToHtml(notes: string): string {
  return notes
    .split(/\n{2,}/)
    .filter((paragraph) => paragraph.trim())
    .map((paragraph) => `<p>${linkify(xml(paragraph.trim())).replace(/\n/g, "<br />")}</p>`)
    .join("\n");
}

function linkify(escaped: string): string {
  const tokens: string[] = [];
  const withMarkdownLinks = escaped.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_match, text: string, url: string) => {
      tokens.push(`<a href="${url}">${text}</a>`);
      return `\u0000${tokens.length - 1}\u0000`;
    },
  );
  return (
    withMarkdownLinks
      .replace(/https?:\/\/[^\s<]*[^\s<.,;:!?)]/g, (url: string) => `<a href="${url}">${url}</a>`)
      // NUL characters delimit placeholders created above, not user-provided text.
      .replace(
        // oxlint-disable-next-line no-control-regex
        /\u0000(\d+)\u0000/g,
        (match: string, index: string): string => tokens[Number(index)] ?? match,
      )
  );
}

function xml(value: unknown): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function cdata(value: string): string {
  return `<![CDATA[${value.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
}
