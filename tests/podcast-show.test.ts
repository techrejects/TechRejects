import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parsePodcastShow } from "../scripts/build-feed.js";

test("validates podcast configuration at the JSON boundary", async () => {
  const source: unknown = JSON.parse(
    await readFile(new URL("../podcast.json", import.meta.url), "utf8"),
  );
  const show = parsePodcastShow(source);
  assert.equal(show.title, "Tech Rejects");
  assert.throws(() => parsePodcastShow(null), /show object/);
  assert.throws(
    () => parsePodcastShow({ ...show, explicit: "false" }),
    /explicit must be a boolean/,
  );
  assert.throws(() => parsePodcastShow({ ...show, categories: [{ name: 42 }] }), /each category/);
  assert.throws(() => parsePodcastShow({ ...show, title: "" }), /title must be a non-empty string/);
});
