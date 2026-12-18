import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

test("keeps the existing feed if the episodes folder is missing", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "missing-episodes-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const feed = path.join(root, "feed.xml");
  await writeFile(feed, "existing feed");

  const { status, stderr } = spawnSync(
    process.execPath,
    [path.resolve(import.meta.dirname, "../.build/scripts/build-feed.js")],
    {
      cwd: root,
      env: { ...process.env, EPISODES_DIR: path.join(root, "episodes") },
      encoding: "utf8",
    },
  );
  assert.equal(status, 1);
  assert.match(stderr, /ENOENT.*episodes/);
  assert.equal(await readFile(feed, "utf8"), "existing feed");
});
