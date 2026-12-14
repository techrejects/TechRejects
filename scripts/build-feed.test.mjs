import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { parseXml } from "@rgrove/parse-xml";

for (const [when, now, expected] of [
  ["one second before release", "2026-12-18T17:59:59Z", ["Pilot"]],
  ["at release", "2026-12-18T18:00:00Z", ["Follow-up", "Pilot"]],
  ["the next day", "2026-12-19T09:00:00Z", ["Follow-up", "Pilot"]],
]) {
  test(`published episodes ${when}`, async (t) => {
    const root = await mkdtemp(path.join(tmpdir(), "podcast-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const episodes = path.join(root, "episodes");
    await mkdir(episodes);

    for (const [title, date] of [
      ["Pilot", "2026-12-11T18:00:00Z"],
      ["Follow-up", "2026-12-18T18:00:00Z"],
    ]) {
      await writeFile(path.join(root, `${title}.mp3`), "audio");
      await writeFile(
        path.join(episodes, `${title}.md`),
        `---\ntitle: ${title}\ndate: ${date}\naudio: ${title}.mp3\n---\nShow notes.\n`,
      );
    }

    const options = {
      cwd: root,
      env: { ...process.env, EPISODES_DIR: episodes, FEED_NOW: now },
      stdio: "pipe",
    };
    const preview = path.join(root, "preview.xml");
    execFileSync(
      process.execPath,
      [path.join(import.meta.dirname, "build-feed.mjs"), preview],
      options,
    );
    execFileSync(
      process.execPath,
      [path.join(import.meta.dirname, "check-feed.mjs"), "--write"],
      options,
    );

    const published = await readFile(path.join(root, "feed.xml"), "utf8");
    assert.equal(published, await readFile(preview, "utf8"));
    const feed = parseXml(published);
    const channel = feed.root.children.find((node) => node.name === "channel");
    const titles = channel.children
      .filter((node) => node.name === "item")
      .map((item) => item.children.find((node) => node.name === "title").text);
    assert.deepEqual(titles, expected);
  });
}
