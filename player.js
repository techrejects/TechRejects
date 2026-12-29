"use strict";
const RSS_URL = "https://www.techrejects.dev/feed.xml";
var PlayerEvent;
(function (PlayerEvent) {
    PlayerEvent["EpisodeError"] = "EpisodeError";
    PlayerEvent["EpisodeScrub"] = "EpisodeScrub";
    PlayerEvent["EpisodePlay"] = "EpisodePlay";
    PlayerEvent["EpisodePaused"] = "EpisodePaused";
    PlayerEvent["EpisodeSkipped"] = "EpisodeSkipped";
    PlayerEvent["EpisodeEnded"] = "EpisodeEnded";
    PlayerEvent["EpisodeSpeedChange"] = "EpisodeSpeedChange";
    PlayerEvent["EpisodePlayerClosed"] = "EpisodePlayerClosed";
    PlayerEvent["EpisodePlayerMinimised"] = "EpisodePlayerMinimised";
})(PlayerEvent || (PlayerEvent = {}));
const getElement = (selector) => {
    const element = document.querySelector(selector);
    if (!element)
        throw new Error(`Missing required player element: ${selector}`);
    return element;
};
let episodes = [];
let currentIndex = 0;
const playerContainer = getElement("#audio-player");
const audioEl = getElement("#rss-audio");
const footer = getElement("footer");
const titleEl = getElement(".player-title");
const titleText = getElement(".player-title-text");
const playPauseBtn = getElement(".play-pause-btn");
const prevBtn = getElement(".prev-btn");
const nextBtn = getElement(".next-btn");
const progressBar = getElement(".progress-bar");
const currentTimeEl = getElement(".current-time");
const totalDurationEl = getElement(".total-duration");
const speedBtn = getElement(".speed-btn");
const closeBtn = getElement(".player-close-btn");
const minimiseBtn = getElement(".player-minimise-btn");
const playIcon = getElement(".play-pause-btn .player-icon");
const volumeBtn = getElement(".volume-btn");
const volumeSlider = getElement(".volume-slider");
const volumeIcon = getElement(".volume-btn .player-icon");
const shareBtn = getElement(".player-share-btn");
let previousVolume = audioEl.volume || 1;
function updateTitleOverflow() {
    const distance = Math.max(0, titleText.scrollWidth - titleEl.clientWidth);
    titleEl.classList.toggle("is-overflowing", distance > 1);
    titleEl.style.setProperty("--title-distance", `${distance}px`);
    titleEl.style.setProperty("--title-duration", `${Math.max(6, distance / 25 + 3)}s`);
}
if (typeof ResizeObserver !== "undefined") {
    const titleObserver = new ResizeObserver(updateTitleOverflow);
    titleObserver.observe(titleEl);
    titleObserver.observe(titleText);
}
else {
    window.addEventListener("resize", updateTitleOverflow);
}
void document.fonts?.ready.then(updateTitleOverflow);
const phoneLayout = "(max-width: 767px)";
if (window.matchMedia(phoneLayout).matches) {
    playerContainer.classList.add("minimised");
    minimiseBtn.setAttribute("aria-label", "Expand player");
    footer.style.marginBottom = "60px";
}
function shareData() {
    const episode = episodes[currentIndex];
    if (!episode?.youtube)
        return undefined;
    try {
        const url = new URL(episode.youtube);
        if (url.protocol !== "https:" ||
            !["youtube.com", "www.youtube.com", "youtu.be"].includes(url.hostname)) {
            return undefined;
        }
        return { title: episode.title, url: url.href };
    }
    catch {
        console.error(`Invalid YouTube URL for episode "${episode.title}": ${episode.youtube}`);
        return undefined;
    }
}
function updateShareControl() {
    const data = shareData();
    shareBtn.hidden = !data || !navigator.share || !navigator.canShare?.(data);
}
shareBtn.addEventListener("click", () => {
    const data = shareData();
    if (!data)
        return;
    void navigator.share(data).catch((error) => {
        if (!(error instanceof DOMException && error.name === "AbortError"))
            console.error(error);
    });
});
function updateVolumeControl() {
    const volume = audioEl.muted ? 0 : audioEl.volume;
    if (volume > 0)
        previousVolume = volume;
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
    }
    else {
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
function updatePlaybackControl() {
    const playing = !audioEl.paused && !audioEl.ended;
    playIcon.classList.toggle("icon-pause", playing);
    playIcon.classList.toggle("icon-play", !playing);
    playPauseBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
}
audioEl.addEventListener("play", updatePlaybackControl);
audioEl.addEventListener("pause", updatePlaybackControl);
audioEl.addEventListener("ended", updatePlaybackControl);
// Helper to format seconds into M:SS or H:MM:SS
function formatTime(seconds) {
    if (Number.isNaN(seconds) || !Number.isFinite(seconds))
        return "0:00";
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
function spokenTime(seconds) {
    const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
    const parts = [
        [Math.floor(total / 3600), "hour"],
        [Math.floor((total % 3600) / 60), "minute"],
        [total % 60, "second"],
    ];
    return (parts
        .filter(([value]) => value > 0)
        .map(([value, unit]) => `${value} ${unit}${value === 1 ? "" : "s"}`)
        .join(" ") || "0 seconds");
}
function updateProgressFill() {
    progressBar.style.setProperty("--fill", `${progressBar.value}%`);
}
function updateProgressLabel(current, duration) {
    const elapsed = spokenTime(current);
    progressBar.setAttribute("aria-valuetext", Number.isFinite(duration) && duration > 0
        ? `${elapsed} of ${spokenTime(duration)}`
        : `${elapsed}; duration unknown`);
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
                    youtube: Array.from(item.getElementsByTagNameNS("http://www.w3.org/2005/Atom", "link"))
                        .find((link) => link.getAttribute("rel") === "alternate" &&
                        link.getAttribute("type") === "text/html")
                        ?.getAttribute("href") ?? undefined,
                });
            }
        });
        if (episodes.length > 0) {
            loadEpisode(0, false);
        }
        else {
            titleText.textContent = "No audio episodes found.";
            updateTitleOverflow();
        }
    }
    catch (error) {
        titleText.textContent = "Error loading RSS feed.";
        updateTitleOverflow();
        const message = error instanceof Error ? error.message : String(error);
        trackEvent(PlayerEvent.EpisodeError, { error: message });
        console.error(error);
    }
}
function trackEvent(eventName, props = {}) {
    const plausible = window.plausible;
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
function loadEpisode(index, autoPlay = true) {
    const episode = episodes[index];
    if (!episode)
        throw new Error(`No episode at index ${index}.`);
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
    }
    else {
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
let scrubStartTime = null;
let scrubTimer;
progressBar.addEventListener("input", () => {
    updateProgressFill();
    if (scrubStartTime === null)
        scrubStartTime = audioEl.currentTime;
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
    }
    else {
        audioEl.pause();
        trackEvent(PlayerEvent.EpisodePaused);
    }
});
// The episode playing now, to report on the episode that is left or ended.
function currentEpisodeProps() {
    const episode = episodes[currentIndex];
    if (!episode)
        throw new Error(`No episode at index ${currentIndex}.`);
    const { title, url } = episode;
    return { title, url };
}
function listenedBucket() {
    if (!audioEl.duration)
        return "0%";
    const percent = (audioEl.currentTime / audioEl.duration) * 100;
    return `${Math.floor(percent / 25) * 25}%`;
}
function trackSkip(via) {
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
    }
    else {
        updatePlaybackControl();
    }
    trackEvent(PlayerEvent.EpisodeEnded, { ...ended, lastEpisode });
});
// playback speed control
speedBtn.addEventListener("click", () => {
    const speeds = [1, 1.25, 1.5, 2];
    const currentSpeedIndex = speeds.indexOf(audioEl.playbackRate);
    const nextSpeedIndex = (currentSpeedIndex + 1) % speeds.length;
    const speed = speeds[nextSpeedIndex] ?? 1;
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
    const toggleState = () => {
        playerContainer.classList.toggle("minimised");
        const isMinimised = playerContainer.classList.contains("minimised");
        minimiseBtn.setAttribute("aria-label", isMinimised ? "Expand player" : "Minimise player");
        footer.style.marginBottom = isMinimised ? "60px" : "120px";
        trackEvent(PlayerEvent.EpisodePlayerMinimised, { minimised: isMinimised });
    };
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (document.startViewTransition && !prefersReducedMotion) {
        document.startViewTransition(toggleState);
    }
    else {
        toggleState();
    }
});
// Initialize the player on page load
void initPlayer();
