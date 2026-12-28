import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { formatDate, getVideos, renderVideo } from "../lib/videos";

test("published videos are ordered newest first and future or audio-only episodes are omitted", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "videos-"));
  try {
    const episode = (title: string, date: string, extra: string) =>
      `---\ntitle: ${title}\ndate: ${date}\n${extra}\n---\n`;
    writeFileSync(
      path.join(dir, "old.md"),
      episode("Old", "2026-12-01T12:00:00Z", "youtube: https://youtu.be/R763D6Z2B-8"),
    );
    writeFileSync(
      path.join(dir, "new.md"),
      episode(
        "New",
        "2026-12-23T12:00:00Z",
        "youtube: https://www.youtube.com/watch?v=R763D6Z2B-8\ntags: AI, technology",
      ),
    );
    writeFileSync(
      path.join(dir, "future.md"),
      episode("Future", "2026-12-25T12:00:00Z", "youtube: https://youtu.be/R763D6Z2B-8"),
    );
    writeFileSync(
      path.join(dir, "audio.md"),
      episode("Audio", "2026-12-23T12:00:00Z", "audio: audio.mp3"),
    );
    const videos = getVideos(new Date("2026-12-24T00:00:00Z"), dir);
    assert.deepEqual(
      videos.map((v) => v.title),
      ["New", "Old"],
    );
    assert.ok(videos[0]);
    assert.deepEqual(videos[0].tags, ["AI", "technology"]);
    assert.match(renderVideo(videos[0]), /23rd Dec 2026/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("dates use the correct ordinal and video metadata is escaped", () => {
  assert.equal(formatDate("2026-12-11T12:00:00Z"), "11th Dec 2026");
  assert.equal(formatDate("2026-12-22T12:00:00Z"), "22nd Dec 2026");
  const html = renderVideo({
    title: '<script>alert("x")</script>',
    date: "2026-12-23T00:00:00Z",
    id: "R763D6Z2B-8",
    tags: ["<tag>"],
  });
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;tag&gt;/);
});
