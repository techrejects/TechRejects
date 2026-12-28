const RSS_URL = "https://www.techrejects.dev/feed.xml";

interface Episode {
  title: string;
  url: string;
  youtube?: string;
}

enum PlayerEvent {
  EpisodeError = "EpisodeError",
  EpisodeScrub = "EpisodeScrub",
  EpisodePlay = "EpisodePlay",
  EpisodePaused = "EpisodePaused",
  EpisodeSkipped = "EpisodeSkipped",
  EpisodeEnded = "EpisodeEnded",
  EpisodeSpeedChange = "EpisodeSpeedChange",
  EpisodePlayerClosed = "EpisodePlayerClosed",
  EpisodePlayerMinimised = "EpisodePlayerMinimised",
}

interface PlausibleWindow extends Window {
  plausible?: (eventName: string, options?: { props?: Record<string, unknown> }) => void;
}

const getElement = <T extends Element>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing required player element: ${selector}`);
  return element;
};

let episodes: Episode[] = [];
let currentIndex: number = 0;

const playerContainer = getElement<HTMLElement>("#audio-player");
const audioEl = getElement<HTMLAudioElement>("#rss-audio");
const footer = getElement<HTMLElement>("footer");
const titleEl = getElement<HTMLElement>(".player-title");
const titleText = getElement<HTMLElement>(".player-title-text");
const playPauseBtn = getElement<HTMLButtonElement>(".play-pause-btn");
const prevBtn = getElement<HTMLButtonElement>(".prev-btn");
const nextBtn = getElement<HTMLButtonElement>(".next-btn");
const progressBar = getElement<HTMLInputElement>(".progress-bar");
const currentTimeEl = getElement<HTMLElement>(".current-time");
const totalDurationEl = getElement<HTMLElement>(".total-duration");
const speedBtn = getElement<HTMLButtonElement>(".speed-btn");
const closeBtn = getElement<HTMLButtonElement>(".player-close-btn");
const minimiseBtn = getElement<HTMLButtonElement>(".player-minimise-btn");
const playIcon = getElement<HTMLElement>(".play-pause-btn .player-icon");
const volumeBtn = getElement<HTMLButtonElement>(".volume-btn");
const volumeSlider = getElement<HTMLInputElement>(".volume-slider");
const volumeIcon = getElement<HTMLElement>(".volume-btn .player-icon");
const shareBtn = getElement<HTMLButtonElement>(".player-share-btn");
let previousVolume = audioEl.volume || 1;

function updateTitleOverflow(): void {
  const distance = Math.max(0, titleText.scrollWidth - titleEl.clientWidth);
  titleEl.classList.toggle("is-overflowing", distance > 1);
  titleEl.style.setProperty("--title-distance", `${distance}px`);
  titleEl.style.setProperty("--title-duration", `${Math.max(6, distance / 25 + 3)}s`);
}

if (typeof ResizeObserver !== "undefined") {
  const titleObserver = new ResizeObserver(updateTitleOverflow);
  titleObserver.observe(titleEl);
  titleObserver.observe(titleText);
} else {
  window.addEventListener("resize", updateTitleOverflow);
}
void document.fonts?.ready.then(updateTitleOverflow);

const phoneLayout = "(max-width: 767px)";
if (window.matchMedia(phoneLayout).matches) {
  playerContainer.classList.add("minimised");
  minimiseBtn.setAttribute("aria-label", "Expand player");
  footer.style.marginBottom = "60px";
}

function shareData(): ShareData | undefined {
  const episode = episodes[currentIndex];
  if (!episode?.youtube) return undefined;
  try {
    const url = new URL(episode.youtube);
    if (
      url.protocol !== "https:" ||
      !["youtube.com", "www.youtube.com", "youtu.be"].includes(url.hostname)
    ) {
      return undefined;
    }
    return { title: episode.title, url: url.href };
  } catch {
    console.error(`Invalid YouTube URL for episode "${episode.title}": ${episode.youtube}`);
    return undefined;
  }
}

function updateShareControl(): void {
  const data = shareData();
  shareBtn.hidden = !data || !navigator.share || !navigator.canShare?.(data);
}

shareBtn.addEventListener("click", () => {
  const data = shareData();
  if (!data) return;
  void navigator.share(data).catch((error: unknown) => {
    if (!(error instanceof DOMException && error.name === "AbortError")) console.error(error);
  });
});

function updateVolumeControl(): void {
  const volume = audioEl.muted ? 0 : audioEl.volume;
  if (volume > 0) previousVolume = volume;
  volumeSlider.value = String(Math.round(volume * 100));
  volumeSlider.style.setProperty("--fill", `${volume * 100}%`);
  volumeIcon.classList.toggle("icon-volume", volume > 0.5);
  volumeIcon.classList.toggle("icon-volume-low", volume > 0 && volume <= 0.5);
  volumeIcon.classList.toggle("icon-volume-muted", volume === 0);
  volumeBtn.setAttribute("aria-label", volume === 0 ? "Unmute" : "Mute");
}

volumeBtn.addEventListener("click", () => {
  if (audioEl.muted || audioEl.volume === 0) {
    audioEl.volume = previousVolume;
    audioEl.muted = false;
  } else {
    previousVolume = audioEl.volume;
    audioEl.muted = true;
  }
  updateVolumeControl();
});
volumeSlider.addEventListener("input", () => {
  audioEl.volume = Number(volumeSlider.value) / 100;
  audioEl.muted = false;
  updateVolumeControl();
});
audioEl.addEventListener("volumechange", updateVolumeControl);
updateVolumeControl();

function updatePlaybackControl(): void {
  const playing = !audioEl.paused && !audioEl.ended;
  playIcon.classList.toggle("icon-pause", playing);
  playIcon.classList.toggle("icon-play", !playing);
  playPauseBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
}

audioEl.addEventListener("play", updatePlaybackControl);
audioEl.addEventListener("pause", updatePlaybackControl);
audioEl.addEventListener("ended", updatePlaybackControl);

// Helper to format seconds into M:SS or H:MM:SS
function formatTime(seconds: number): string {
  if (Number.isNaN(seconds) || !Number.isFinite(seconds)) return "0:00";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const paddedSecs = secs < 10 ? "0" + secs : secs;
  if (hrs > 0) {
    const paddedMins = mins < 10 ? "0" + mins : mins;
    return `${hrs}:${paddedMins}:${paddedSecs}`;
  }
  return `${mins}:${paddedSecs}`;
}

function spokenTime(seconds: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const parts = [
    [Math.floor(total / 3600), "hour"],
    [Math.floor((total % 3600) / 60), "minute"],
    [total % 60, "second"],
  ] as const;
  return (
    parts
      .filter(([value]) => value > 0)
      .map(([value, unit]) => `${value} ${unit}${value === 1 ? "" : "s"}`)
      .join(" ") || "0 seconds"
  );
}

function updateProgressFill(): void {
  progressBar.style.setProperty("--fill", `${progressBar.value}%`);
}

function updateProgressLabel(current: number, duration: number): void {
  const elapsed = spokenTime(current);
  progressBar.setAttribute(
    "aria-valuetext",
    Number.isFinite(duration) && duration > 0
      ? `${elapsed} of ${spokenTime(duration)}`
      : `${elapsed}; duration unknown`,
  );
}

async function initPlayer(): Promise<void> {
  try {
    const response = await fetch(RSS_URL);
    const xmlText = await response.text();
    const xml = new DOMParser().parseFromString(xmlText, "text/xml");
    const items = xml.querySelectorAll("item");

    items.forEach((item) => {
      const audioUrl = item.querySelector("enclosure")?.getAttribute("url");
      if (audioUrl) {
        episodes.push({
          title: item.querySelector("title")?.textContent || "Untitled Episode",
          url: audioUrl,
          youtube:
            Array.from(item.getElementsByTagNameNS("http://www.w3.org/2005/Atom", "link"))
              .find(
                (link) =>
                  link.getAttribute("rel") === "alternate" &&
                  link.getAttribute("type") === "text/html",
              )
              ?.getAttribute("href") ?? undefined,
        });
      }
    });

    if (episodes.length > 0) {
      loadEpisode(0, false);
    } else {
      titleText.textContent = "No audio episodes found.";
      updateTitleOverflow();
    }
  } catch (error) {
    titleText.textContent = "Error loading RSS feed.";
    updateTitleOverflow();
    const message = error instanceof Error ? error.message : String(error);
    trackEvent(PlayerEvent.EpisodeError, { error: message });
    console.error(error);
  }
}

function trackEvent(eventName: PlayerEvent, props: Record<string, unknown> = {}): void {
  const plausible = (window as PlausibleWindow).plausible;
  if (plausible) {
    plausible(eventName, {
      props: {
        title: episodes[currentIndex]?.title || "Unknown Episode",
        url: episodes[currentIndex]?.url || "Unknown URL",
        ...props,
      },
    });
  }
}

function loadEpisode(index: number, autoPlay: boolean = true): void {
  const episode: Episode | undefined = episodes[index];
  if (!episode) throw new Error(`No episode at index ${index}.`);
  currentIndex = index;
  updateShareControl();
  titleText.textContent = episode.title;
  updateTitleOverflow();
  audioEl.src = episode.url;

  // Reset progress and timestamps
  progressBar.value = "0";
  updateProgressFill();
  progressBar.disabled = false;
  currentTimeEl.textContent = "0:00";
  totalDurationEl.textContent = "0:00";
  updateProgressLabel(0, NaN);

  // Update button states
  prevBtn.disabled = currentIndex === 0;
  nextBtn.disabled = currentIndex === episodes.length - 1;
  playPauseBtn.disabled = false;

  if (autoPlay) {
    void audioEl.play();
  } else {
    updatePlaybackControl();
  }
}

// Load total duration once audio metadata is fetched
audioEl.addEventListener("loadedmetadata", () => {
  totalDurationEl.textContent = formatTime(audioEl.duration);
  updateProgressLabel(audioEl.currentTime, audioEl.duration);
});

// Update progress bar and elapsed time during playback
audioEl.addEventListener("timeupdate", () => {
  if (audioEl.duration) {
    const percent = (audioEl.currentTime / audioEl.duration) * 100;
    progressBar.value = String(percent);
    updateProgressFill();
    currentTimeEl.textContent = formatTime(audioEl.currentTime);
    updateProgressLabel(audioEl.currentTime, audioEl.duration);
  }
});

// Scrubbing / seeking when user drags or clicks the progress bar. "input" seeks
// live while dragging; "change" fires once when the drag ends. The event waits
// 500 ms so holding an arrow key sends one EpisodeScrub, from where the scrub
// started to where it ended, in whole seconds.
let scrubStartTime: number | null = null;
let scrubTimer: ReturnType<typeof setTimeout> | undefined;

progressBar.addEventListener("input", () => {
  updateProgressFill();
  if (scrubStartTime === null) scrubStartTime = audioEl.currentTime;
  if (audioEl.duration) {
    audioEl.currentTime = (Number(progressBar.value) / 100) * audioEl.duration;
    updateProgressLabel(audioEl.currentTime, audioEl.duration);
  }
});

progressBar.addEventListener("change", () => {
  const scrubEndTime = audioEl.currentTime;
  clearTimeout(scrubTimer);
  scrubTimer = setTimeout(() => {
    trackEvent(PlayerEvent.EpisodeScrub, {
      existingTime: Math.round(scrubStartTime ?? scrubEndTime),
      newTime: Math.round(scrubEndTime),
    });
    scrubStartTime = null;
  }, 500);
});

// Every start of playback, from the Play button or on its own after Next,
// Previous or the end of an episode, sends one EpisodePlay.
audioEl.addEventListener("play", () => {
  trackEvent(PlayerEvent.EpisodePlay);
});

// Play / Pause toggle
playPauseBtn.addEventListener("click", () => {
  if (audioEl.paused) {
    void audioEl.play();
  } else {
    audioEl.pause();

    trackEvent(PlayerEvent.EpisodePaused);
  }
});

// The episode playing now, to report on the episode that is left or ended.
function currentEpisodeProps(): Pick<Episode, "title" | "url"> {
  const episode: Episode | undefined = episodes[currentIndex];
  if (!episode) throw new Error(`No episode at index ${currentIndex}.`);
  const { title, url } = episode;
  return { title, url };
}

function listenedBucket(): string {
  if (!audioEl.duration) return "0%";
  const percent = (audioEl.currentTime / audioEl.duration) * 100;
  return `${Math.floor(percent / 25) * 25}%`;
}

function trackSkip(via: "next" | "previous"): void {
  const left = currentEpisodeProps();
  const listened = listenedBucket();
  trackEvent(PlayerEvent.EpisodeSkipped, { ...left, via, listened });
}

// Previous (newer episode)
prevBtn.addEventListener("click", () => {
  if (currentIndex > 0) {
    trackSkip("previous");
    loadEpisode(currentIndex - 1);
  }
});

// Next (older episode)
nextBtn.addEventListener("click", () => {
  if (currentIndex < episodes.length - 1) {
    trackSkip("next");
    loadEpisode(currentIndex + 1);
  }
});

// Auto-advance when episode ends
audioEl.addEventListener("ended", () => {
  const ended = currentEpisodeProps();
  const lastEpisode = currentIndex === episodes.length - 1;
  if (!lastEpisode) {
    loadEpisode(currentIndex + 1);
  } else {
    updatePlaybackControl();
  }
  trackEvent(PlayerEvent.EpisodeEnded, { ...ended, lastEpisode });
});

// playback speed control
speedBtn.addEventListener("click", () => {
  const speeds: readonly number[] = [1, 1.25, 1.5, 2];
  const currentSpeedIndex = speeds.indexOf(audioEl.playbackRate);
  const nextSpeedIndex = (currentSpeedIndex + 1) % speeds.length;
  const speed: number = speeds[nextSpeedIndex] ?? 1;
  audioEl.playbackRate = speed;
  speedBtn.textContent = `${speed}x`;
  speedBtn.setAttribute("aria-label", `Playback speed, ${speed} times`);
  trackEvent(PlayerEvent.EpisodeSpeedChange, { speed });
});

// Close player button
closeBtn.addEventListener("click", () => {
  playerContainer.style.display = "none";
  footer.style.marginBottom = "0"; // Reset footer margin when player is closed
  audioEl.pause();
  trackEvent(PlayerEvent.EpisodePlayerClosed);
});

minimiseBtn.addEventListener("click", () => {
  const toggleState = (): void => {
    playerContainer.classList.toggle("minimised");
    const isMinimised = playerContainer.classList.contains("minimised");
    minimiseBtn.setAttribute("aria-label", isMinimised ? "Expand player" : "Minimise player");
    footer.style.marginBottom = isMinimised ? "60px" : "120px";
    trackEvent(PlayerEvent.EpisodePlayerMinimised, { minimised: isMinimised });
  };
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (document.startViewTransition && !prefersReducedMotion) {
    document.startViewTransition(toggleState);
  } else {
    toggleState();
  }
});

// Initialize the player on page load
void initPlayer();
