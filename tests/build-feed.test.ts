import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { parseXml, XmlElement } from "@rgrove/parse-xml";

const publishScenarios: Array<[string, string, string[]]> = [
  ["one second before release", "2026-12-18T17:59:59Z", ["Pilot"]],
  ["at release", "2026-12-18T18:00:00Z", ["Follow-up", "Pilot"]],
  ["the next day", "2026-12-19T09:00:00Z", ["Follow-up", "Pilot"]],
];

test("includes optional YouTube links and rejects invalid ones", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "podcast-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const episodes = path.join(root, "episodes");
  await mkdir(episodes);
  await writeFile(path.join(root, "episode.mp3"), "audio");
  const episode = path.join(episodes, "episode.md");
  const input = (youtube: string) =>
    `---\ntitle: Test\ndate: 2026-01-01T00:00:00Z\naudio: episode.mp3\nyoutube: ${youtube}\n---\nNotes\n`;
  const run = () =>
    spawnSync(
      process.execPath,
      [path.resolve(import.meta.dirname, "../.build/scripts/build-feed.js")],
      {
        cwd: root,
        env: { ...process.env, EPISODES_DIR: episodes, FEED_NOW: "2026-12-19T00:00:00Z" },
        encoding: "utf8",
      },
    );
  await writeFile(episode, input("https://www.youtube.com/watch?v=abc&feature=share"));
  assert.equal(run().status, 0);
  assert.match(
    await readFile(path.join(root, "feed.xml"), "utf8"),
    /href="https:\/\/www\.youtube\.com\/watch\?v=abc&amp;feature=share"/,
  );
  await writeFile(episode, input("javascript:alert(1)"));
  assert.equal(run().status, 1);
  await writeFile(episode, input(""));
  assert.equal(run().status, 0);
  assert.doesNotMatch(await readFile(path.join(root, "feed.xml"), "utf8"), /rel="alternate"/);
});

for (const [when, now, expected] of publishScenarios) {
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

    execFileSync(
      process.execPath,
      [path.resolve(import.meta.dirname, "../.build/scripts/build-feed.js")],
      {
        cwd: root,
        env: { ...process.env, EPISODES_DIR: episodes, FEED_NOW: now },
        stdio: "pipe",
      },
    );

    const feed = parseXml(await readFile(path.join(root, "feed.xml"), "utf8"));
    if (!(feed.root instanceof XmlElement)) throw new Error("Expected an XML root element.");
    const channel = feed.root.children.find(
      (node): node is XmlElement => node instanceof XmlElement && node.name === "channel",
    );
    if (!channel) throw new Error("Expected a channel element.");
    const titles = channel.children
      .filter((node): node is XmlElement => node instanceof XmlElement)
      .filter((node) => node.name === "item")
      .map((item) => {
        const title = item.children.find(
          (node): node is XmlElement => node instanceof XmlElement && node.name === "title",
        );
        if (!title) throw new Error("Expected an item title.");
        return title.text;
      });
    assert.deepEqual(titles, expected);
  });
}

for (const [scenario, id, audio, now, expected] of [
  ["reused audio", "second", "pilot.mp3", "2026-12-19T00:00:00Z", "enclosure URL"],
  ["equivalent audio paths", "second", "./pilot.mp3", "2026-12-19T00:00:00Z", "enclosure URL"],
  ["reused ID", "pilot", "second.mp3", "2026-12-19T00:00:00Z", "GUID"],
  ["scheduled audio reuse", "second", "pilot.mp3", "2026-12-15T00:00:00Z", "enclosure URL"],
  ["scheduled ID reuse", "pilot", "second.mp3", "2026-12-15T00:00:00Z", "GUID"],
]) {
  test(`rejects ${scenario} without overwriting the feed`, async (t) => {
    const root = await mkdtemp(path.join(tmpdir(), "podcast-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const episodes = path.join(root, "episodes");
    await mkdir(episodes);
    await writeFile(path.join(root, "pilot.mp3"), "audio");
    await writeFile(path.join(root, "second.mp3"), "other audio");
    await writeFile(
      path.join(episodes, "pilot.md"),
      "---\ntitle: Pilot\ndate: 2026-12-11T18:00:00Z\naudio: pilot.mp3\n---\n",
    );
    await writeFile(
      path.join(episodes, "second.md"),
      `---\ntitle: Second\nid: ${id}\ndate: 2026-12-18T18:00:00Z\naudio: ${audio}\n---\n`,
    );
    const feed = path.join(root, "feed.xml");
    await writeFile(feed, "existing feed");

    const { status, stderr } = spawnSync(
      process.execPath,
      [path.resolve(import.meta.dirname, "../.build/scripts/build-feed.js")],
      {
        cwd: root,
        env: { ...process.env, EPISODES_DIR: episodes, FEED_NOW: now },
        encoding: "utf8",
      },
    );
    assert.equal(status, 1);
    assert.match(stderr, /pilot\.md/);
    assert.match(stderr, /second\.md/);
    assert.ok(expected !== undefined);
    assert.ok(stderr.includes(expected), stderr);
    assert.equal(await readFile(feed, "utf8"), "existing feed");
  });
}
