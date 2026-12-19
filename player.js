const RSS_URL = "https://www.techrejects.dev/feed.xml";

let episodes = [];
let currentIndex = 0;

const playerContainer = document.getElementById("audio-player");
const audioEl = document.getElementById("rss-audio");
const footer = document.querySelector("footer");

const titleEl = document.getElementsByClassName("player-title")[0];
const playPauseBtn = document.getElementsByClassName("play-pause-btn")[0];
const prevBtn = document.getElementsByClassName("prev-btn")[0];
const nextBtn = document.getElementsByClassName("next-btn")[0];
const progressBar = document.getElementsByClassName("progress-bar")[0];
const currentTimeEl = document.getElementsByClassName("current-time")[0];
const totalDurationEl = document.getElementsByClassName("total-duration")[0];
const speedBtn = document.getElementsByClassName("speed-btn")[0];
const closeBtn = document.getElementsByClassName("player-close-btn")[0];
const minimiseBtn = document.getElementsByClassName("player-minimise-btn")[0];

// Helper to format seconds into M:SS or H:MM:SS
function formatTime(seconds) {
  if (isNaN(seconds) || !isFinite(seconds)) return "0:00";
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
  } catch (err) {
    titleEl.textContent = "Error loading RSS feed.";
    trackEvent("EpisodeError", { error: err.message });
    console.error(err);
  }
}

function trackEvent(eventName, props = {}) {
  if (window.Plausible) {
    window.Plausible.trackEvent(eventName, {
      title: episodes[currentIndex]?.title || "Unknown Episode",
      url: episodes[currentIndex]?.url || "Unknown URL",
      ...props,
    });
  }
}

function loadEpisode(index, autoPlay = true) {
  currentIndex = index;
  titleEl.textContent = episodes[currentIndex].title;
  audioEl.src = episodes[currentIndex].url;

  trackEvent("LoadEpisode");

  // Reset progress and timestamps
  progressBar.value = 0;
  progressBar.disabled = false;
  currentTimeEl.textContent = "0:00";
  totalDurationEl.textContent = "0:00";

  // Update button states
  prevBtn.disabled = currentIndex === 0;
  nextBtn.disabled = currentIndex === episodes.length - 1;
  playPauseBtn.disabled = false;

  if (autoPlay) {
    audioEl.play();
    playPauseBtn.textContent = "⏸";
  } else {
    playPauseBtn.textContent = "▶";
  }
}

// Load total duration once audio metadata is fetched
audioEl.addEventListener("loadedmetadata", () => {
  totalDurationEl.textContent = formatTime(audioEl.duration);
});

// Update progress bar and elapsed time during playback
audioEl.addEventListener("timeupdate", () => {
  if (audioEl.duration) {
    const percent = (audioEl.currentTime / audioEl.duration) * 100;
    progressBar.value = percent;
    currentTimeEl.textContent = formatTime(audioEl.currentTime);
  }
});

// Scrubbing / seeking when user drags or clicks the progress bar
progressBar.addEventListener("input", () => {
  let existingTime = audioEl.currentTime;
  if (audioEl.duration) {
    audioEl.currentTime = (progressBar.value / 100) * audioEl.duration;
  }
  trackEvent("EpisodeScrub", { existingTime, newTime: audioEl.currentTime });
});

// Play / Pause toggle
playPauseBtn.addEventListener("click", () => {
  if (audioEl.paused) {
    audioEl.play();
    playPauseBtn.textContent = "⏸";

    trackEvent("EpisodePlay");
  } else {
    audioEl.pause();
    playPauseBtn.textContent = "▶";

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
  } else {
    playPauseBtn.textContent = "▶";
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

// Minimise player button
minimiseBtn.addEventListener("click", () => {
  const toggleState = () => {
    playerContainer.classList.toggle("minimised");
    minimiseBtn.textContent = playerContainer.classList.contains("minimised") ? "⌃" : "⌄";
    const isMinimised = playerContainer.classList.contains("minimised");
    footer.style.marginBottom = isMinimised ? "60px" : "120px"; // Adjust footer margin when player is minimised
    trackEvent("EpisodePlayerMinimised", { minimised: isMinimised });
  };

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Use View Transitions API if supported
  if (document.startViewTransition && !prefersReducedMotion) {
    document.startViewTransition(toggleState);
  } else {
    toggleState();
  }
});

// Initialize the player on page load
initPlayer();
