(() => {
  const svgNamespace = "http://www.w3.org/2000/svg";
  const icons = {
    play: "M8 5v14l11-7z",
    pause: "M6 5h4v14H6zM14 5h4v14h-4z",
    sound: "M3 9v6h4l5 4V5L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z",
    muted: "M3 9v6h4l5 4V5L7 9H3zm13.59 3L19 9.59 17.59 8.17 15.17 10.6l-2.41-2.43-1.42 1.42L13.76 12l-2.42 2.41 1.42 1.42 2.41-2.42 2.42 2.42 1.41-1.42L16.59 12z"
  };

  function icon(name) {
    const svg = document.createElementNS(svgNamespace, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(svgNamespace, "path");
    path.setAttribute("d", icons[name]);
    svg.append(path);
    return svg;
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const wholeSeconds = Math.floor(seconds);
    const minutes = Math.floor(wholeSeconds / 60);
    return `${minutes}:${String(wholeSeconds % 60).padStart(2, "0")}`;
  }

  function createButton(className, iconName, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.append(icon(iconName));
    return button;
  }

  function createLetterVideoPlayer(src, label) {
    const player = document.createElement("div");
    player.className = "letter-video-player";

    const video = document.createElement("video");
    video.className = "letter-video-media";
    video.src = src;
    video.playsInline = true;
    video.preload = "metadata";
    video.tabIndex = 0;
    video.setAttribute("aria-label", label);

    const poster = document.createElement("img");
    poster.className = "letter-video-poster";
    poster.alt = "";
    poster.setAttribute("aria-hidden", "true");
    poster.hidden = true;

    const controls = document.createElement("div");
    controls.className = "letter-video-controls";

    const playButton = createButton("letter-video-button letter-video-play", "play", "Play video");
    const timeLabel = document.createElement("span");
    timeLabel.className = "letter-video-time";
    timeLabel.textContent = "0:00 / 0:00";

    const muteButton = createButton("letter-video-button letter-video-mute", "sound", "Mute video");
    const seek = document.createElement("input");
    seek.className = "letter-video-seek";
    seek.type = "range";
    seek.min = "0";
    seek.max = "1000";
    seek.step = "1";
    seek.value = "0";
    seek.setAttribute("aria-label", "Seek in video");
    seek.disabled = true;

    const status = document.createElement("span");
    status.className = "letter-video-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");

    let posterCaptureStarted = false;

    function capturePosterFrame() {
      if (posterCaptureStarted || !Number.isFinite(video.duration) || video.duration <= 0) return;
      posterCaptureStarted = true;

      const captureTimes = [...new Set([
        Math.min(0.5, video.duration * 0.1),
        Math.min(2, video.duration * 0.25),
        Math.min(5, video.duration * 0.5),
        Math.min(10, video.duration * 0.75)
      ])].filter(time => time > 0);
      let candidateIndex = 0;
      let bestScore = -1;
      let bestPoster = "";
      let captureListener;
      let scanning = true;

      const finish = () => {
        scanning = false;
        if (bestPoster) {
          poster.src = bestPoster;
          poster.hidden = false;
        }
        if (video.paused) video.currentTime = 0;
      };

      const capture = () => {
        captureListener = null;
        if (!scanning) return;
        if (!video.paused) {
          scanning = false;
          return;
        }
        try {
          if (!video.videoWidth || !video.videoHeight) throw new Error("The video has no decoded frame.");
          const scale = Math.min(1, 320 / video.videoWidth, 320 / video.videoHeight);
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(video.videoWidth * scale);
          canvas.height = Math.round(video.videoHeight * scale);
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Could not create a thumbnail canvas.");
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
          let brightness = 0;
          let visiblePixels = 0;
          const pixelCount = pixels.length / 4;
          for (let index = 0; index < pixels.length; index += 4) {
            const luminance = pixels[index] * 0.2126 + pixels[index + 1] * 0.7152 + pixels[index + 2] * 0.0722;
            brightness += luminance;
            if (luminance > 18) visiblePixels += 1;
          }
          const averageBrightness = brightness / pixelCount;
          const visibleRatio = visiblePixels / pixelCount;
          const score = averageBrightness + visibleRatio * 30;
          if (score > bestScore) {
            bestScore = score;
            bestPoster = canvas.toDataURL("image/jpeg", 0.72);
          }
          if (averageBrightness >= 20 && visibleRatio >= 0.08) {
            finish();
            return;
          }
        } catch (error) {
          console.error("Could not create uploaded video thumbnail:", error);
          status.textContent = "Video preview could not be loaded.";
          finish();
          return;
        }

        candidateIndex += 1;
        if (candidateIndex >= captureTimes.length) {
          finish();
          return;
        }
        captureListener = capture;
        video.addEventListener("seeked", captureListener, { once: true });
        try {
          video.currentTime = captureTimes[candidateIndex];
        } catch (error) {
          video.removeEventListener("seeked", captureListener);
          captureListener = null;
          console.error("Could not seek to another video frame:", error);
          finish();
        }
      };

      captureListener = capture;
      video.addEventListener("seeked", captureListener, { once: true });
      try {
        video.currentTime = captureTimes[0];
      } catch (error) {
        video.removeEventListener("seeked", captureListener);
        captureListener = null;
        console.error("Could not seek to create uploaded video thumbnail:", error);
        status.textContent = "Video preview could not be loaded.";
        finish();
      }
    }

    video.addEventListener("loadedmetadata", capturePosterFrame);
    video.addEventListener("durationchange", capturePosterFrame);
    video.addEventListener("playing", () => { poster.hidden = true; });

    function updatePlayButton() {
      const playing = !video.paused && !video.ended;
      playButton.replaceChildren(icon(playing ? "pause" : "play"));
      playButton.setAttribute("aria-label", playing ? "Pause video" : "Play video");
      playButton.title = playing ? "Pause video" : "Play video";
    }

    function updateMuteButton() {
      const labelText = video.muted ? "Unmute video" : "Mute video";
      muteButton.replaceChildren(icon(video.muted ? "muted" : "sound"));
      muteButton.setAttribute("aria-label", labelText);
      muteButton.title = labelText;
    }

    function updateTimeline() {
      const duration = video.duration;
      const currentTime = video.currentTime;
      timeLabel.textContent = `${formatTime(currentTime)} / ${formatTime(duration)}`;
      const progress = Number.isFinite(duration) && duration > 0
        ? Math.min(100, currentTime / duration * 100)
        : 0;
      seek.value = String(Math.round(progress * 10));
      seek.style.setProperty("--video-progress", `${progress}%`);
      seek.disabled = !Number.isFinite(duration) || duration <= 0;
      seek.setAttribute("aria-valuetext", `${formatTime(currentTime)} of ${formatTime(duration)}`);
    }

    async function togglePlayback() {
      if (!video.paused) {
        video.pause();
        return;
      }
      try {
        status.textContent = "";
        await video.play();
      } catch (error) {
        console.error("Could not play uploaded video:", error);
        status.textContent = "This video could not be played.";
      }
    }

    playButton.addEventListener("click", togglePlayback);
    video.addEventListener("click", togglePlayback);
    video.addEventListener("keydown", event => {
      if (event.code === "Space" || event.code === "Enter") {
        event.preventDefault();
        togglePlayback();
      }
    });
    muteButton.addEventListener("click", () => {
      video.muted = !video.muted;
      updateMuteButton();
    });
    seek.addEventListener("input", () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        video.currentTime = Number(seek.value) / 1000 * video.duration;
      }
    });
    video.addEventListener("play", updatePlayButton);
    video.addEventListener("pause", updatePlayButton);
    video.addEventListener("ended", updatePlayButton);
    video.addEventListener("timeupdate", updateTimeline);
    video.addEventListener("durationchange", updateTimeline);
    video.addEventListener("loadedmetadata", updateTimeline);
    video.addEventListener("error", () => {
      status.textContent = "This video could not be loaded.";
    });

    controls.append(playButton, timeLabel, muteButton, seek);
    player.append(video, poster, status, controls);
    updatePlayButton();
    updateMuteButton();
    updateTimeline();
    return player;
  }

  window.createLetterVideoPlayer = createLetterVideoPlayer;
})();
