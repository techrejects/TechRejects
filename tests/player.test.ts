import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { JSDOM } from "jsdom";
import ts from "typescript";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const source = await readFile(new URL("../player.ts", import.meta.url), "utf8");
const code = ts.transpile(source, { target: ts.ScriptTarget.ES2022 });
const youtube = "https://www.youtube.com/watch?v=R763D6Z2B-8";
const feed = (links: Array<string | undefined>) =>
  `<rss xmlns:atom="http://www.w3.org/2005/Atom"><channel>${links
    .map(
      (link, index) =>
        `<item><title>Episode ${index + 1}</title><enclosure url="https://example.com/${index}.mp3" />${link === undefined ? "" : `<atom:link rel="alternate" type="text/html" href="${link}" />`}</item>`,
    )
    .join("")}</channel></rss>`;

async function setup(xml: string, canShare: boolean | null = true, phone = false) {
  const dom = new JSDOM(html, { url: "http://localhost:8000/", runScripts: "outside-only" });
  const { window } = dom;
  const shared: ShareData[] = [];
  const events: Array<{ name: string; props: Record<string, unknown> }> = [];
  Object.defineProperty(window, "plausible", {
    value: (name: string, options: { props: Record<string, unknown> }) =>
      events.push({ name, props: { ...options.props } }),
  });
  Object.defineProperty(window, "fetch", { value: async () => ({ text: async () => xml }) });
  window.matchMedia = (query) =>
    ({ matches: query.includes("prefers-reduced-motion") || phone }) as MediaQueryList;
  if (canShare !== null) {
    Object.defineProperty(window.navigator, "canShare", { value: () => canShare });
    Object.defineProperty(window.navigator, "share", {
      value: async (data: ShareData) => {
        shared.push(data);
      },
    });
  }
  const audio = window.document.querySelector("audio")!;
  let paused = true;
  Object.defineProperty(audio, "paused", { get: () => paused });
  audio.play = async () => {
    paused = false;
    audio.dispatchEvent(new window.Event("play"));
  };
  audio.pause = () => {
    paused = true;
    audio.dispatchEvent(new window.Event("pause"));
  };
  window.eval(code);
  await new Promise<void>((resolve) => setImmediate(resolve));
  const get = <T extends Element>(selector: string): T => {
    const element = window.document.querySelector<T>(selector);
    assert.ok(element, `Missing ${selector}`);
    return element;
  };
  return { dom, window, audio, shared, events, get };
}

test("scrolls only overflowing episode titles and recalculates on resize", async (t) => {
  const app = await setup(feed([youtube, undefined]));
  t.after(() => app.dom.window.close());
  const title = app.get<HTMLElement>(".player-title");
  const text = app.get<HTMLElement>(".player-title-text");
  let width = 100;
  Object.defineProperty(title, "clientWidth", { get: () => width });
  Object.defineProperty(text, "scrollWidth", { value: 250 });
  app.window.dispatchEvent(new app.window.Event("resize"));
  assert.ok(title.classList.contains("is-overflowing"));
  assert.equal(title.style.getPropertyValue("--title-distance"), "150px");
  width = 300;
  app.window.dispatchEvent(new app.window.Event("resize"));
  assert.equal(title.classList.contains("is-overflowing"), false);
  width = 125;
  app.get<HTMLButtonElement>(".next-btn").click();
  assert.equal(text.textContent, "Episode 2");
  assert.equal(title.style.getPropertyValue("--title-distance"), "125px");
});

test("starts minimised on phone layouts and can be expanded", async (t) => {
  const app = await setup(feed([youtube]), true, true);
  t.after(() => app.dom.window.close());
  const player = app.get("#audio-player");
  const button = app.get<HTMLButtonElement>(".player-minimise-btn");
  assert.ok(player.classList.contains("minimised"));
  assert.equal(button.getAttribute("aria-label"), "Expand player");
  assert.equal(
    app.events.some((event) => event.name === "EpisodePlayerMinimised"),
    false,
  );
  button.click();
  assert.equal(player.classList.contains("minimised"), false);
  assert.equal(button.getAttribute("aria-label"), "Minimise player");
});

test("announces progress and playback speed as they change", async (t) => {
  const app = await setup(feed([youtube, undefined]));
  t.after(() => app.dom.window.close());
  const progress = app.get<HTMLInputElement>(".progress-bar");
  const speed = app.get<HTMLButtonElement>(".speed-btn");
  assert.equal(progress.getAttribute("aria-label"), "Episode progress");
  assert.equal(progress.getAttribute("aria-valuetext"), "0 seconds; duration unknown");
  assert.equal(speed.getAttribute("aria-label"), "Playback speed, 1 times");
  Object.defineProperty(app.audio, "duration", { value: 180, configurable: true });
  app.audio.dispatchEvent(new app.window.Event("loadedmetadata"));
  assert.equal(progress.getAttribute("aria-valuetext"), "0 seconds of 3 minutes");
  app.audio.currentTime = 75;
  app.audio.dispatchEvent(new app.window.Event("timeupdate"));
  assert.equal(progress.getAttribute("aria-valuetext"), "1 minute 15 seconds of 3 minutes");
  assert.equal(progress.style.getPropertyValue("--fill"), `${progress.value}%`);
  progress.value = "50";
  progress.dispatchEvent(new app.window.Event("input"));
  assert.equal(progress.getAttribute("aria-valuetext"), "1 minute 30 seconds of 3 minutes");
  assert.equal(progress.style.getPropertyValue("--fill"), "50%");
  speed.click();
  assert.equal(speed.getAttribute("aria-label"), "Playback speed, 1.25 times");
  app.get<HTMLButtonElement>(".next-btn").click();
  assert.equal(progress.getAttribute("aria-valuetext"), "0 seconds; duration unknown");
  assert.equal(progress.style.getPropertyValue("--fill"), "0%");
});

test("reports playback actions with the active episode and event properties", async (t) => {
  const app = await setup(feed([youtube, undefined]));
  t.after(() => app.dom.window.close());
  const first = { title: "Episode 1", url: "https://example.com/0.mp3" };
  const second = { title: "Episode 2", url: "https://example.com/1.mp3" };
  app.get<HTMLButtonElement>(".play-pause-btn").click();
  app.get<HTMLButtonElement>(".play-pause-btn").click();
  Object.defineProperty(app.audio, "duration", { value: 200 });
  app.audio.currentTime = 20;
  const progress = app.get<HTMLInputElement>(".progress-bar");
  progress.value = "50";
  progress.dispatchEvent(new app.window.Event("input"));
  progress.dispatchEvent(new app.window.Event("change"));
  await new Promise((resolve) => setTimeout(resolve, 550));
  app.get<HTMLButtonElement>(".speed-btn").click();
  const minimise = app.get<HTMLButtonElement>(".player-minimise-btn");
  minimise.click();
  minimise.click();
  app.get<HTMLButtonElement>(".next-btn").click();
  app.audio.dispatchEvent(new app.window.Event("ended"));
  app.get<HTMLButtonElement>(".prev-btn").click();
  app.get<HTMLButtonElement>(".player-close-btn").click();
  assert.deepEqual(app.events, [
    { name: "EpisodePlay", props: first },
    { name: "EpisodePaused", props: first },
    { name: "EpisodeScrub", props: { ...first, existingTime: 20, newTime: 100 } },
    { name: "EpisodeSpeedChange", props: { ...first, speed: 1.25 } },
    { name: "EpisodePlayerMinimised", props: { ...first, minimised: true } },
    { name: "EpisodePlayerMinimised", props: { ...first, minimised: false } },
    { name: "EpisodeSkipped", props: { ...first, via: "next", listened: "50%" } },
    { name: "EpisodePlay", props: second },
    { name: "EpisodeEnded", props: { ...second, lastEpisode: true } },
    { name: "EpisodeSkipped", props: { ...second, via: "previous", listened: "50%" } },
    { name: "EpisodePlay", props: first },
    { name: "EpisodePlayerClosed", props: first },
  ]);
});

test("shares the current episode only when its YouTube URL is shareable", async (t) => {
  const app = await setup(feed([youtube, undefined]));
  t.after(() => app.dom.window.close());
  const share = app.get<HTMLButtonElement>(".player-share-btn");
  assert.equal(share.hidden, false);
  share.click();
  assert.equal(app.shared.length, 1);
  assert.ok(app.shared[0]);
  assert.equal(app.shared[0].title, "Episode 1");
  assert.equal(app.shared[0].url, youtube);
  app.get<HTMLButtonElement>(".next-btn").click();
  assert.equal(share.hidden, true);
  app.get<HTMLButtonElement>(".prev-btn").click();
  assert.equal(share.hidden, false);
});

test("hides sharing for invalid URLs and unsupported or rejecting browsers", async (t) => {
  for (const [url, support] of [
    ["https://example.com/video", true],
    [youtube, false],
    [youtube, null],
  ] as const) {
    const app = await setup(feed([url]), support);
    t.after(() => app.dom.window.close());
    assert.equal(app.get<HTMLButtonElement>(".player-share-btn").hidden, true);
  }
});

test("volume controls reflect thresholds and restore the last nonzero level", async (t) => {
  const app = await setup(feed([youtube]));
  t.after(() => app.dom.window.close());
  const slider = app.get<HTMLInputElement>(".volume-slider");
  const button = app.get<HTMLButtonElement>(".volume-btn");
  const icon = button.querySelector(".player-icon")!;
  slider.value = "50";
  slider.dispatchEvent(new app.window.Event("input"));
  assert.equal(app.audio.volume, 0.5);
  assert.ok(icon.classList.contains("icon-volume-low"));
  button.click();
  assert.equal(app.audio.muted, true);
  assert.equal(slider.value, "0");
  assert.equal(slider.style.getPropertyValue("--fill"), "0%");
  assert.equal(button.getAttribute("aria-label"), "Unmute");
  assert.ok(icon.classList.contains("icon-volume-muted"));
  button.click();
  assert.equal(app.audio.muted, false);
  assert.equal(slider.value, "50");
  assert.equal(app.audio.volume, 0.5);
  slider.value = "0";
  slider.dispatchEvent(new app.window.Event("input"));
  button.click();
  assert.equal(app.audio.volume, 0.5);
  slider.value = "51";
  slider.dispatchEvent(new app.window.Event("input"));
  assert.ok(icon.classList.contains("icon-volume"));
});

test("playback, episode navigation and minimising update accessible controls", async (t) => {
  const app = await setup(feed([youtube, undefined]));
  t.after(() => app.dom.window.close());
  const play = app.get<HTMLButtonElement>(".play-pause-btn");
  const prev = app.get<HTMLButtonElement>(".prev-btn");
  const next = app.get<HTMLButtonElement>(".next-btn");
  assert.equal(prev.disabled, true);
  play.click();
  assert.equal(play.getAttribute("aria-label"), "Pause");
  play.click();
  assert.equal(play.getAttribute("aria-label"), "Play");
  next.click();
  assert.equal(app.get(".player-title-text").textContent, "Episode 2");
  assert.equal(next.disabled, true);
  assert.equal(prev.disabled, false);
  const minimise = app.get<HTMLButtonElement>(".player-minimise-btn");
  minimise.click();
  assert.ok(app.get("#audio-player").classList.contains("minimised"));
  assert.equal(minimise.getAttribute("aria-label"), "Expand player");
  minimise.click();
  assert.equal(minimise.getAttribute("aria-label"), "Minimise player");
});
