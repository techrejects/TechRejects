const RSS_URL = "https://www.techrejects.dev/feed.xml";

let episodes = [];
let currentIndex = 0;

const playerContainer = document.getElementById("mini-rss-player");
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
  if (window.plausible) {
    window.plausible(eventName, {
      props: {
        title: episodes[currentIndex]?.title || "Unknown Episode",
        url: episodes[currentIndex]?.url || "Unknown URL",
        ...props,
      },
    });
  }
}

function loadEpisode(index, autoPlay = true) {
  currentIndex = index;
  titleEl.textContent = episodes[currentIndex].title;
  audioEl.src = episodes[currentIndex].url;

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
    playPauseBtn.textContent = "⏸ Pause";
  } else {
    playPauseBtn.textContent = "▶ Play";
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

// Scrubbing / seeking when user drags or clicks the progress bar. "input" seeks
// live while dragging; "change" fires once when the drag ends and sends one
// EpisodeScrub, from where the drag started to where it ended, in whole seconds.
let scrubStartTime = null;
let scrubTimer = null;

progressBar.addEventListener("input", () => {
  if (scrubStartTime === null) scrubStartTime = audioEl.currentTime;
  if (audioEl.duration) {
    audioEl.currentTime = (progressBar.value / 100) * audioEl.duration;
  }
});

progressBar.addEventListener("change", () => {
  const scrubEndTime = audioEl.currentTime;
  clearTimeout(scrubTimer);
  scrubTimer = setTimeout(() => {
    trackEvent("EpisodeScrub", {
      existingTime: Math.round(scrubStartTime ?? scrubEndTime),
      newTime: Math.round(scrubEndTime),
    });
    scrubStartTime = null;
  }, 500);
});

// Every start of playback, from the Play button or on its own after Next,
// Previous or the end of an episode, sends one EpisodePlay.
audioEl.addEventListener("play", () => {
  trackEvent("EpisodePlay");
});

// Play / Pause toggle
playPauseBtn.addEventListener("click", () => {
  if (audioEl.paused) {
    audioEl.play();
    playPauseBtn.textContent = "⏸ Pause";
  } else {
    audioEl.pause();
    playPauseBtn.textContent = "▶ Play";

    trackEvent("EpisodePaused");
  }
});

// The episode playing now, to report on the episode that is left or ended.
function currentEpisodeProps() {
  const { title, url } = episodes[currentIndex];
  return { title, url };
}

function listenedBucket() {
  if (!audioEl.duration) return "0%";
  const percent = (audioEl.currentTime / audioEl.duration) * 100;
  return `${Math.floor(percent / 25) * 25}%`;
}

function trackSkip(via) {
  const left = currentEpisodeProps();
  const listened = listenedBucket();
  trackEvent("EpisodeSkipped", { ...left, via, listened });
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
    playPauseBtn.textContent = "▶ Play";
  }
  trackEvent("EpisodeEnded", { ...ended, lastEpisode });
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

// Initialize the player on page load
initPlayer();
