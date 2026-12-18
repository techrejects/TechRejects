import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

for (const [date, valid] of [
  ["2024-02-29T18:00:00Z", true],
  ["2025-02-29T18:00:00Z", false],
  ["2024-02-29T18:00Z", false],
  ["2024-02-29T18:00:00+00:00", false],
]) {
  test(`${valid ? "accepts" : "rejects"} episode date ${date}`, async (t) => {
    const root = await mkdtemp(path.join(tmpdir(), "episode-date-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const episodes = path.join(root, "episodes");
    await mkdir(episodes);
    await writeFile(path.join(root, "pilot.mp3"), "audio");
    await writeFile(
      path.join(episodes, "pilot.md"),
      `---\ntitle: Pilot\ndate: ${date}\naudio: pilot.mp3\n---\nShow notes.\n`,
    );

    const { status, stderr } = spawnSync(
      process.execPath,
      [path.resolve(import.meta.dirname, "../.build/scripts/build-feed.js")],
      {
        cwd: root,
        env: { ...process.env, EPISODES_DIR: episodes },
        encoding: "utf8",
      },
    );
    assert.equal(status, valid ? 0 : 1, stderr);
    if (!valid) assert.match(stderr, /pilot\.md: .*UTC date/);
  });
}
