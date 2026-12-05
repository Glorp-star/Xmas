(() => {
  const namespace = "http://www.w3.org/2000/svg";

  function icon(paths) {
    const svg = document.createElementNS(namespace, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    for (const data of paths) {
      const path = document.createElementNS(namespace, "path");
      path.setAttribute("d", data);
      svg.append(path);
    }
    return svg;
  }

  function createCustomAudioPlayer(audio, title) {
    const wrapper = document.createElement("div");
    wrapper.className = "audio-player-wrap";

    const player = document.createElement("div");
    player.className = "audio-player";
    player.setAttribute("role", "group");
    player.setAttribute("aria-label", `${title} audio player`);

    audio.controls = false;
    audio.hidden = true;
    audio.setAttribute("aria-hidden", "true");
    audio.tabIndex = -1;

    const playButton = document.createElement("button");
    playButton.className = "audio-player__button audio-player__play";
    playButton.type = "button";

    const time = document.createElement("span");
    time.className = "audio-player__time";
    time.setAttribute("aria-live", "off");

    const seek = document.createElement("input");
    seek.className = "audio-player__seek";
    seek.type = "range";
    seek.min = "0";
    seek.max = "1000";
    seek.value = "0";
    seek.setAttribute("aria-label", `Seek in ${title}`);

    const muteButton = document.createElement("button");
    muteButton.className = "audio-player__button audio-player__mute";
    muteButton.type = "button";

    const status = document.createElement("p");
    status.className = "audio-player__status";
    status.setAttribute("role", "status");
    status.hidden = true;

    function formatTime(value) {
      if (!Number.isFinite(value) || value < 0) return "0:00";
      const seconds = Math.floor(value);
      return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    }

    function updatePlayButton() {
      const isPlaying = !audio.paused && !audio.ended;
      playButton.setAttribute("aria-label", `${isPlaying ? "Pause" : "Play"} ${title}`);
      playButton.replaceChildren(icon(isPlaying
        ? ["M7 5h4v14H7z", "M13 5h4v14h-4z"]
        : ["M8 5v14l11-7z"]));
    }

    function updateMuteButton() {
      const isMuted = audio.muted || audio.volume === 0;
      muteButton.setAttribute("aria-label", `${isMuted ? "Unmute" : "Mute"} ${title}`);
      muteButton.replaceChildren(icon(isMuted
        ? ["M4 10v4h3l4 4V6l-4 4H4z", "m16 9 5 6", "m21 9-5 6"]
        : ["M4 10v4h3l4 4V6l-4 4H4z", "M15 9a4 4 0 0 1 0 6", "M17 5a9 9 0 0 1 0 14"]));
    }

    function updateProgress() {
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      const currentTime = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
      seek.value = String(Math.round(progress * 1000));
      seek.style.setProperty("--audio-progress", `${progress * 100}%`);
      time.textContent = `${formatTime(currentTime)} / ${formatTime(duration)}`;
      seek.setAttribute("aria-valuetext", `${formatTime(currentTime)} of ${formatTime(duration)}`);
      updatePlayButton();
      updateMuteButton();
    }

    playButton.addEventListener("click", async () => {
      status.hidden = true;
      if (audio.paused || audio.ended) {
        try {
          await audio.play();
        } catch {
          status.textContent = "This audio file could not be played. Try another supported format.";
          status.hidden = false;
        }
      } else {
        audio.pause();
      }
      updatePlayButton();
    });

    seek.addEventListener("input", () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = audio.duration * (Number(seek.value) / 1000);
      }
      updateProgress();
    });

    muteButton.addEventListener("click", () => {
      audio.muted = !(audio.muted || audio.volume === 0);
      updateMuteButton();
    });

    for (const eventName of ["durationchange", "loadedmetadata", "timeupdate", "play", "pause", "ended"]) {
      audio.addEventListener(eventName, updateProgress);
    }
    audio.addEventListener("volumechange", updateMuteButton);
    audio.addEventListener("error", () => {
      status.textContent = "This audio file could not be loaded.";
      status.hidden = false;
      updatePlayButton();
    });

    player.append(playButton, time, seek, muteButton);
    wrapper.append(audio, player, status);
    updateProgress();
    return wrapper;
  }

  window.createCustomAudioPlayer = createCustomAudioPlayer;
})();
