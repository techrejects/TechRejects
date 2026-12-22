const RSS_URL = "https://www.techrejects.dev/feed.xml";

interface Episode {
  title: string;
  url: string;
}

interface PlausibleWindow extends Window {
  Plausible?: {
    trackEvent: (eventName: string, properties: Record<string, unknown>) => void;
  };
}

const getElement = <T extends Element>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing required player element: ${selector}`);
  return element;
};

let episodes: Episode[] = [];
let currentIndex = 0;

const playerContainer = getElement<HTMLElement>("#audio-player");
const audioEl = getElement<HTMLAudioElement>("#rss-audio");
const footer = getElement<HTMLElement>("footer");
const titleEl = getElement<HTMLElement>(".player-title");
const playPauseBtn = getElement<HTMLButtonElement>(".play-pause-btn");
const playPauseIcon = getElement<SVGUseElement>(".play-pause-btn use");
const prevBtn = getElement<HTMLButtonElement>(".prev-btn");
const nextBtn = getElement<HTMLButtonElement>(".next-btn");
const progressBar = getElement<HTMLInputElement>(".progress-bar");
const currentTimeEl = getElement<HTMLElement>(".current-time");
const totalDurationEl = getElement<HTMLElement>(".total-duration");
const speedBtn = getElement<HTMLButtonElement>(".speed-btn");
const closeBtn = getElement<HTMLButtonElement>(".player-close-btn");
const minimiseBtn = getElement<HTMLButtonElement>(".player-minimise-btn");

// Helper to format seconds into M:SS or H:MM:SS
function formatTime(seconds: number) {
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

async function initPlayer() {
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
        });
      }
    });

    if (episodes.length > 0) {
      loadEpisode(0, false);
    } else {
      titleEl.textContent = "No audio episodes found.";
    }
  } catch (error) {
    titleEl.textContent = "Error loading RSS feed.";
    const message = error instanceof Error ? error.message : String(error);
    trackEvent("EpisodeError", { error: message });
    console.error(error);
  }
}

function trackEvent(eventName: string, props: Record<string, unknown> = {}) {
  const plausible = (window as PlausibleWindow).Plausible;
  if (plausible) {
    plausible.trackEvent(eventName, {
      title: episodes[currentIndex]?.title || "Unknown Episode",
      url: episodes[currentIndex]?.url || "Unknown URL",
      ...props,
    });
  }
}

function loadEpisode(index: number, autoPlay = true) {
  currentIndex = index;
  titleEl.textContent = episodes[currentIndex].title;
  audioEl.src = episodes[currentIndex].url;

  trackEvent("LoadEpisode");

  // Reset progress and timestamps
  progressBar.value = "0";
  progressBar.disabled = false;
  currentTimeEl.textContent = "0:00";
  totalDurationEl.textContent = "0:00";

  // Update button states
  prevBtn.disabled = currentIndex === 0;
  nextBtn.disabled = currentIndex === episodes.length - 1;
  playPauseBtn.disabled = false;

  updatePlaybackButton();
  if (autoPlay) void audioEl.play().catch(() => updatePlaybackButton());
}

// Load total duration once audio metadata is fetched
audioEl.addEventListener("loadedmetadata", () => {
  totalDurationEl.textContent = formatTime(audioEl.duration);
});

// Update progress bar and elapsed time during playback
audioEl.addEventListener("timeupdate", () => {
  if (audioEl.duration) {
    const percent = (audioEl.currentTime / audioEl.duration) * 100;
    progressBar.value = String(percent);
    currentTimeEl.textContent = formatTime(audioEl.currentTime);
  }
});

// Scrubbing / seeking when user drags or clicks the progress bar
progressBar.addEventListener("input", () => {
  const existingTime = audioEl.currentTime;
  if (audioEl.duration) {
    audioEl.currentTime = (Number(progressBar.value) / 100) * audioEl.duration;
  }
  trackEvent("EpisodeScrub", { existingTime, newTime: audioEl.currentTime });
});

function updatePlaybackButton() {
  const playing = !audioEl.paused && !audioEl.ended;
  playPauseBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
  playPauseIcon.setAttribute("href", `./assets/icons/interface.svg#${playing ? "pause" : "play"}`);
}

audioEl.addEventListener("play", updatePlaybackButton);
audioEl.addEventListener("pause", updatePlaybackButton);
audioEl.addEventListener("ended", updatePlaybackButton);

// Play / Pause toggle
playPauseBtn.addEventListener("click", () => {
  if (audioEl.paused) {
    void audioEl.play().catch(() => updatePlaybackButton());

    trackEvent("EpisodePlay");
  } else {
    audioEl.pause();

    trackEvent("EpisodePaused");
  }
});

// Previous (newer episode)
prevBtn.addEventListener("click", () => {
  if (currentIndex > 0) loadEpisode(currentIndex - 1);
  trackEvent("EpisodePrevious");
});

// Next (older episode)
nextBtn.addEventListener("click", () => {
  if (currentIndex < episodes.length - 1) loadEpisode(currentIndex + 1);
  trackEvent("EpisodeNext");
});

// Auto-advance when episode ends
audioEl.addEventListener("ended", () => {
  const lastEpisode = currentIndex === episodes.length - 1;
  if (!lastEpisode) {
    loadEpisode(currentIndex + 1);
  }
  trackEvent("EpisodeEnded", { lastEpisode });
});

// playback speed control
speedBtn.addEventListener("click", () => {
  const speeds = [1, 1.25, 1.5, 2];
  const currentSpeedIndex = speeds.indexOf(audioEl.playbackRate);
  const nextSpeedIndex = (currentSpeedIndex + 1) % speeds.length;
  audioEl.playbackRate = speeds[nextSpeedIndex];
  speedBtn.textContent = `${speeds[nextSpeedIndex]}x`;
  trackEvent("EpisodeSpeedChange", { speed: speeds[nextSpeedIndex] });
});

// Close player button
closeBtn.addEventListener("click", () => {
  playerContainer.style.display = "none";
  footer.style.marginBottom = "0"; // Reset footer margin when player is closed
  audioEl.pause();
  trackEvent("EpisodePlayerClosed");
});

minimiseBtn.addEventListener("click", () => {
  const toggleState = () => {
    playerContainer.classList.toggle("minimised");
    const isMinimised = playerContainer.classList.contains("minimised");
    minimiseBtn.setAttribute("aria-label", isMinimised ? "Restore player" : "Minimise player");
    minimiseBtn.setAttribute("aria-expanded", String(!isMinimised));
    footer.style.marginBottom = isMinimised ? "60px" : "120px";
    trackEvent("EpisodePlayerMinimised", { minimised: isMinimised });
  };
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (document.startViewTransition && !prefersReducedMotion) {
    document.startViewTransition(toggleState);
  } else {
    toggleState();
  }
});

// Initialize the player on page load
initPlayer();
