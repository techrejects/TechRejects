import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export interface Video {
  title: string;
  date: string;
  id: string;
  tags: string[];
}

export function getVideos(
  now: Date = new Date(),
  directory: string = path.join(process.cwd(), "episodes"),
): Video[] {
  return readdirSync(directory)
    .filter((name) => name.endsWith(".md") && !name.startsWith("_"))
    .flatMap((name) => {
      const text = readFileSync(path.join(directory, name), "utf8");
      const frontmatter = text.replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---/);
      if (!frontmatter?.[1]) throw new Error(`${name}: missing episode metadata`);
      const fields: Record<string, string> = {};
      for (const line of frontmatter[1].split("\n")) {
        const field = line.match(/^([A-Za-z]+):\s*(.*?)\s*$/);
        if (field?.[1] !== undefined && field[2] !== undefined)
          fields[field[1].toLowerCase()] = field[2].replace(/^(["'])(.*)\1$/, "$2");
      }
      if (!fields.youtube) return [];
      if (!fields.title || !fields.date) {
        throw new Error(`${name}: a video needs a title and valid date`);
      }
      const date: Date = new Date(fields.date);
      if (Number.isNaN(date.getTime())) {
        throw new Error(`${name}: a video needs a title and valid date`);
      }
      const url = new URL(fields.youtube);
      const id = url.hostname === "youtu.be" ? url.pathname.slice(1) : url.searchParams.get("v");
      if (
        url.protocol !== "https:" ||
        !["youtube.com", "www.youtube.com", "youtu.be"].includes(url.hostname) ||
        !id ||
        !/^[\w-]{11}$/.test(id)
      ) {
        throw new Error(`${name}: youtube must link to a valid YouTube video`);
      }
      if (date > now) return [];
      return [
        {
          title: fields.title,
          date: fields.date,
          id,
          tags: (fields.tags || "")
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean),
        },
      ];
    })
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

export function formatDate(value: string): string {
  const date = new Date(value);
  const day = date.getUTCDate();
  const suffix =
    day % 100 >= 11 && day % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[day % 10] || "th";
  return `${day}${suffix} ${date.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })} ${date.getUTCFullYear()}`;
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
  );
}

export function renderVideo(video: Video): string {
  const title = escapeHtml(video.title);
  return `<article class="video-card"><div class="video-stage video-stage-player"><iframe src="https://www.youtube-nocookie.com/embed/${video.id}" title="${title}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen loading="lazy"></iframe></div><div class="video-details"><h3>${title}</h3><time datetime="${escapeHtml(video.date)}">${formatDate(video.date)}</time>${video.tags.length ? `<ul class="video-tags" aria-label="Topics">${video.tags.map((tag) => `<li>${escapeHtml(tag)}</li>`).join("")}</ul>` : ""}</div></article>`;
}
