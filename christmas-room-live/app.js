const $ = selector => document.querySelector(selector);

const els = {
  countdown: $("#countdown"),
  loadError: $("#load-error"),
  days: $("#days"),
  hours: $("#hours"),
  minutes: $("#minutes"),
  seconds: $("#seconds"),
  footnote: $("#countdown-footnote"),
  srStatus: $("#countdown-sr"),
  shareButton: $("#share-button"),
  sky: $("#sky"),
  musicPlayer: $("#music-player"),
  musicCollapse: $("#music-collapse"),
  musicReopen: $("#music-reopen"),
  musicTitle: $("#music-title"),
  musicArtist: $("#music-artist"),
  musicCount: $("#music-count"),
  musicToggle: $("#music-toggle"),
  musicPrevious: $("#music-previous"),
  musicNext: $("#music-next"),
  musicVolume: $("#music-volume"),
  musicSeek: $("#music-seek"),
  musicCurrent: $("#music-current"),
  musicDuration: $("#music-duration"),
  musicStatus: $("#music-status")
};

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function store(key, value) {
  try {
    if (value === undefined) return window.localStorage.getItem(key);
    window.localStorage.setItem(key, value);
  } catch {
    return null;
  }
}

/* ---------- sky: snow + one-time confetti ---------- */

const sky = (() => {
  const ctx = els.sky.getContext("2d");
  let width = 0;
  let height = 0;
  let flakes = [];
  let confetti = [];
  let frame = 0;
  const snowOn = true; // always snowing

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    els.sky.width = width * ratio;
    els.sky.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.round(Math.min(140, Math.max(40, width / 11)));
    flakes = Array.from({ length: count }, () => makeFlake(true));
  }

  function makeFlake(anywhere) {
    const depth = Math.random();
    return {
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : -10,
      r: 0.8 + depth * 2.2,
      speed: 18 + depth * 42,
      drift: (Math.random() - 0.5) * 14,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.25 + depth * 0.55
    };
  }

  function burst() {
    const colors = ["#efc979", "#d87968", "#f3f0e5", "#43806a", "#b8cbd0"];
    for (let i = 0; i < 150; i += 1) {
      confetti.push({
        x: width * (0.2 + Math.random() * 0.6),
        y: -20 - Math.random() * height * 0.3,
        w: 5 + Math.random() * 6,
        h: 8 + Math.random() * 8,
        speed: 90 + Math.random() * 160,
        sway: 20 + Math.random() * 40,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 8,
        angle: Math.random() * Math.PI,
        color: colors[i % colors.length]
      });
    }
    start();
  }

  let last = 0;
  function tick(now) {
    const dt = Math.min((now - last) / 1000 || 0.016, 0.05);
    last = now;
    ctx.clearRect(0, 0, width, height);

    if (snowOn) {
      ctx.fillStyle = "#eef4f2";
      for (const f of flakes) {
        f.y += f.speed * (reducedMotion.matches ? 0.4 : 1) * dt;
        f.x += (f.drift + Math.sin(now / 1400 + f.phase) * 10) * dt;
        if (f.y > height + 10) Object.assign(f, makeFlake(false));
        if (f.x < -10) f.x = width + 10;
        if (f.x > width + 10) f.x = -10;
        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    confetti = confetti.filter(c => c.y < height + 30);
    for (const c of confetti) {
      c.y += c.speed * dt;
      c.x += Math.sin(now / 600 + c.phase) * c.sway * dt;
      c.angle += c.spin * dt;
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    if ((snowOn || confetti.length) && !document.hidden) {
      frame = requestAnimationFrame(tick);
    } else {
      frame = 0;
      ctx.clearRect(0, 0, width, height);
    }
  }

  function start() {
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) start(); });

  resize();
  start();

  return { burst };
})();

/* ---------- background video (YouTube, muted, looping) ---------- */

function youtubeId(value) {
  try {
    const url = new URL(value);
    let id = "";
    if (url.hostname === "youtu.be") id = url.pathname.slice(1);
    else if (/(^|\.)youtube(-nocookie)?\.com$/.test(url.hostname)) {
      id = url.searchParams.get("v") || (url.pathname.match(/^\/(?:embed|live|shorts)\/([\w-]{11})/) || [])[1] || "";
    }
    return /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

function startLocalVideo() {
  const saveData = navigator.connection && navigator.connection.saveData;
  if (saveData) return;
  const holder = $("#video-bg");
  const video = document.createElement("video");
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = "auto";
  video.poster = "/media/poster.jpg";
  video.setAttribute("aria-hidden", "true");
  video.addEventListener("loadeddata", () => document.body.classList.add("has-video"), { once: true });
  video.addEventListener("error", () => {
    document.body.classList.remove("has-video");
    holder.hidden = true;
  }, { once: true });
  video.src = "/media/bg.mp4";
  holder.replaceChildren(video);
  // Visitors who prefer reduced motion get the still frame instead of moving video.
  if (!reducedMotion.matches) video.play().catch(() => {});
}

function startVideo(value) {
  if (!value) {
    startLocalVideo();
    return;
  }
  const id = youtubeId(value || "");
  const saveData = navigator.connection && navigator.connection.saveData;
  if (!id || saveData) return;

  const script = document.createElement("script");
  script.src = "https://www.youtube.com/iframe_api";
  script.onerror = () => {};
  document.head.append(script);

  window.onYouTubeIframeAPIReady = () => {
    new window.YT.Player("yt-player", {
      videoId: id,
      host: "https://www.youtube-nocookie.com",
      playerVars: { autoplay: 1, mute: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1, playsinline: 1, rel: 0, loop: 1, playlist: id },
      events: {
        onReady: event => { event.target.mute(); event.target.playVideo(); },
        onStateChange: event => {
          if (event.data === window.YT.PlayerState.PLAYING) document.body.classList.add("has-video");
          if (event.data === window.YT.PlayerState.ENDED) event.target.playVideo();
        },
        // If the video can't be embedded, the painted night scene stays.
        onError: () => { document.body.classList.remove("has-video"); $("#video-bg").hidden = true; }
      }
    });
  };
}

/* ---------- countdown ---------- */

function setValue(element, text) {
  if (element.textContent === text) return;
  element.textContent = text;
  if (reducedMotion.matches) return;
  element.classList.remove("tick");
  void element.offsetWidth; // restart the animation
  element.classList.add("tick");
}

function pad(number) {
  return String(number).padStart(2, "0");
}

function describeTarget(target) {
  const hasTime = target.getHours() !== 0 || target.getMinutes() !== 0;
  const day = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(target);
  if (!hasTime) return day;
  const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(target);
  return `${day} at ${time}`;
}

/* ---------- photos (placed and dragged by the owner at /dev) ---------- */

function makePhoto(photo) {
  const img = document.createElement("img");
  img.className = "snap";
  img.alt = "";
  img.src = photo.src;
  img.draggable = false;
  img.style.left = `${photo.x}%`;
  img.style.top = `${photo.y}%`;
  img.style.width = `${photo.w}%`;
  img.style.transform = `translate(-50%, -50%) rotate(${photo.rot}deg)`;
  return img;
}

function renderPhotos(settings, page, host) {
  host.querySelectorAll(":scope > .snap").forEach(node => node.remove());
  for (const photo of settings.photos || []) {
    if (photo.page === page) host.append(makePhoto(photo));
  }
}

/* ---------- the letter ---------- */

function jingle() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    // "Jingle Bells" opening: E E E, E E E, E G C D E
    const notes = [
      [659, 0, .22], [659, .25, .22], [659, .5, .5],
      [659, 1, .22], [659, 1.25, .22], [659, 1.5, .5],
      [659, 2, .22], [784, 2.25, .22], [523, 2.5, .3], [587, 2.8, .22], [659, 3.05, .9]
    ];
    for (const [freq, at, length] of notes) {
      for (const [mult, level] of [[1, .14], [2, .05], [3, .02]]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq * mult;
        const t = ctx.currentTime + 0.05 + at;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(level, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + length + 0.35);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + length + 0.4);
      }
    }
    window.setTimeout(() => ctx.close(), 6000);
  } catch {
    /* sound is a bonus; ignore failures */
  }
}

function fillLetter(settings) {
  const params = new URLSearchParams(window.location.search);
  const name = (params.get("to") || settings.recipientName || "friend").trim().slice(0, 40) || "friend";
  $("#salutation").textContent = `Dear ${name},`;

  const body = $("#letter-body");
  body.replaceChildren();
  const paragraphs = [settings.afterTitle, ...settings.afterMessage.split(/\n\s*\n/)].filter(Boolean);
  paragraphs.forEach((text, index) => {
    const p = document.createElement("p");
    p.textContent = text.trim();
    if (index === 0) p.className = "lead";
    p.style.animationDelay = `${0.5 + index * 0.9}s`;
    body.append(p);
  });

  const embeds = $("#letter-tiktoks");
  embeds.replaceChildren();
  const videos = Array.isArray(settings.letterVideos)
    ? settings.letterVideos
    : (Array.isArray(settings.tiktoks) ? settings.tiktoks.map(id => ({ type: "tiktok", id })) : []);
  for (const [index, video] of videos.entries()) {
    const wrapper = document.createElement("div");
    wrapper.className = "letter-tiktok";
    if (video?.type === "tiktok" && typeof video.id === "string" && /^\d{15,25}$/.test(video.id)) {
      const frame = document.createElement("iframe");
      frame.src = `https://www.tiktok.com/player/v1/${video.id}?controls=1`;
      frame.title = `TikTok video ${index + 1}`;
      frame.loading = "lazy";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.allow = "encrypted-media; fullscreen; picture-in-picture";
      wrapper.append(frame);
    } else if (video?.type === "upload" && typeof video.src === "string" && /^\/videos\/[a-f0-9]{16}\.mp4$/.test(video.src)) {
      const player = document.createElement("video");
      player.src = video.src;
      player.controls = true;
      player.playsInline = true;
      player.preload = "metadata";
      player.setAttribute("aria-label", video.name || `Uploaded video ${index + 1}`);
      wrapper.append(player);
    } else {
      console.error("Skipping an invalid video in the saved settings.");
      continue;
    }
    embeds.append(wrapper);
  }

  const link = $("#after-link");
  if (settings.buttonLabel && settings.buttonUrl) {
    link.textContent = settings.buttonLabel;
    link.href = settings.buttonUrl;
    link.hidden = false;
    link.style.animationDelay = `${0.5 + paragraphs.length * 0.9}s`;
  }
}

function showAfterMessage(settings) {
  $("#stage").hidden = true;
  document.body.classList.add("is-christmas");
  document.title = `${settings.afterTitle} · The Christmas room`;
  fillLetter(settings);
  const paper = $(".letter-paper");
  renderPhotos(settings, "letter", paper);

  const scene = $("#letter-scene");
  const envelope = $("#envelope");
  const letter = $("#letter");
  scene.hidden = false;

  function reveal() {
    envelope.hidden = true;
    letter.hidden = false;
    const paperWidth = paper.clientWidth;
    const extraSpace = Number(settings.letterExtraSpace);
    if (Number.isInteger(extraSpace) && extraSpace > 0 && extraSpace <= 4000 && paperWidth) {
      paper.style.setProperty("--letter-extra-space", `${extraSpace * (paperWidth / 560)}px`);
    } else {
      paper.style.removeProperty("--letter-extra-space");
    }
    letter.scrollIntoView({ block: "center", behavior: reducedMotion.matches ? "auto" : "smooth" });
  }

  if (reducedMotion.matches) {
    reveal();
    for (const p of document.querySelectorAll("#letter-body p")) p.style.opacity = "1";
    return;
  }

  // Click: the envelope shakes, then the flap opens, then the letter appears.
  envelope.addEventListener("click", () => {
    envelope.disabled = true;
    envelope.classList.add("is-shaking");
    jingle();
    window.setTimeout(() => {
      envelope.classList.remove("is-shaking");
      envelope.classList.add("is-open");
    }, 900);
    window.setTimeout(() => envelope.classList.add("is-gone"), 2300);
    window.setTimeout(() => {
      reveal();
      sky.burst();
    }, 2900);
  }, { once: true });
  envelope.focus({ preventScroll: true });
}

function startCountdown(settings) {
  $("#page-title").textContent = settings.countdownTitle;
  $("#countdown-note").textContent = settings.countdownNote;

  const time = /^\d{2}:\d{2}$/.test(settings.targetTime || "") ? settings.targetTime : "00:00";
  const target = new Date(`${settings.targetDate}T${time}:00`);
  if (Number.isNaN(target.getTime())) throw new Error("The saved countdown date is not valid.");

  const targetLabel = describeTarget(target);
  let lastAnnounced = "";
  let timer = 0;

  function update() {
    const remaining = target.getTime() - Date.now();
    if (remaining <= 0) {
      window.clearInterval(timer);
      showAfterMessage(settings);
      return;
    }

    const total = Math.floor(remaining / 1000);
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;

    setValue(els.days, pad(days));
    setValue(els.hours, pad(hours));
    setValue(els.minutes, pad(minutes));
    setValue(els.seconds, pad(seconds));

    const sleeps = Math.ceil(remaining / 86400000);
    els.footnote.textContent = `${sleeps} ${sleeps === 1 ? "sleep" : "sleeps"} until ${targetLabel}.`;
    document.title = `${days}d ${hours}h ${minutes}m · Christmas is on its way`;

    // Screen readers get one calm update a minute instead of every second.
    const spoken = `${days} days, ${hours} hours and ${minutes} minutes until ${targetLabel}.`;
    if (spoken !== lastAnnounced) {
      lastAnnounced = spoken;
      els.srStatus.textContent = spoken;
    }
  }

  update();
  if (target.getTime() > Date.now()) {
    timer = window.setInterval(update, 1000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) update(); });
  }
}

/* ---------- share ---------- */

els.shareButton.addEventListener("click", async () => {
  const data = { title: "The Christmas room", text: "Counting down to Christmas with me.", url: window.location.origin };
  try {
    if (navigator.share) {
      await navigator.share(data);
      return;
    }
    await navigator.clipboard.writeText(data.url);
    els.shareButton.textContent = "Link copied";
  } catch (error) {
    if (error.name === "AbortError") return;
    els.shareButton.textContent = "Couldn’t copy";
  }
  window.setTimeout(() => { els.shareButton.textContent = "Share"; }, 2000);
});

/* ---------- boot ---------- */

const backgroundMusic = $("#background-music");
let musicTracks = [];
let currentTrack = -1;
let awaitingMusicGesture = false;
backgroundMusic.volume = Number(els.musicVolume.value);

function clearMusicGestureListeners() {
  awaitingMusicGesture = false;
  document.removeEventListener("pointerdown", startMusicFromGesture);
  document.removeEventListener("keydown", startMusicFromGesture);
}

function startMusicFromGesture(event) {
  if (event.target instanceof Element && event.target.closest("#music-player, #music-reopen")) return;
  if (event.type === "keydown" && event.key !== "Enter" && event.key !== " ") return;
  if (!awaitingMusicGesture) return;

  clearMusicGestureListeners();
  backgroundMusic.play().catch(error => {
    setMusicPlaying(false);
    console.error("Could not start music after visitor interaction:", error);
    els.musicStatus.textContent = "Could not start music. Press Play to try again.";
  });
}

function waitForMusicGesture() {
  if (awaitingMusicGesture) return;
  awaitingMusicGesture = true;
  els.musicStatus.textContent = "Your browser blocked autoplay. Tap or click anywhere to start music, or press Play.";
  document.addEventListener("pointerdown", startMusicFromGesture);
  document.addEventListener("keydown", startMusicFromGesture);
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainder}`;
}

function setMusicPlaying(isPlaying) {
  els.musicToggle.textContent = isPlaying ? "Pause" : "Play";
  els.musicToggle.setAttribute("aria-label", isPlaying ? "Pause music" : "Play music");
  els.musicToggle.setAttribute("aria-pressed", String(isPlaying));
  els.musicPlayer.classList.toggle("is-playing", isPlaying);
  els.musicReopen.classList.toggle("is-playing", isPlaying);
  els.musicReopen.setAttribute("aria-label", isPlaying ? "Open music player; music is playing" : "Open music player");
}

function setMusicPlayerOpen(isOpen) {
  els.musicPlayer.hidden = !isOpen;
  els.musicReopen.hidden = isOpen;
  (isOpen ? els.musicCollapse : els.musicReopen).focus();
}

function selectTrack(index, autoplay) {
  currentTrack = (index + musicTracks.length) % musicTracks.length;
  const track = musicTracks[currentTrack];
  backgroundMusic.pause();
  backgroundMusic.src = `/media/music/${encodeURIComponent(track.file)}`;
  backgroundMusic.load();
  els.musicTitle.textContent = track.title;
  els.musicTitle.classList.remove("is-changing");
  void els.musicTitle.offsetWidth;
  els.musicTitle.classList.add("is-changing");
  els.musicArtist.textContent = track.artist || "Artist unavailable";
  els.musicCount.textContent = `${currentTrack + 1} of ${musicTracks.length}`;
  els.musicSeek.value = "0";
  els.musicSeek.max = "0";
  els.musicSeek.disabled = true;
  els.musicCurrent.textContent = "0:00";
  els.musicDuration.textContent = "0:00";
  els.musicStatus.textContent = "";
  setMusicPlaying(false);

  if (autoplay) {
    backgroundMusic.play().catch(error => {
      setMusicPlaying(false);
      if (error.name === "NotAllowedError") {
        waitForMusicGesture();
        return;
      }
      console.error("Could not autoplay music:", error);
      els.musicStatus.textContent = "Could not start music. Press Play to try again.";
    });
  }
}

function loadMusicPlayer() {
  fetch("/music.json", { cache: "no-store" })
    .then(response => {
      if (!response.ok) throw new Error(`Music list request failed (${response.status}).`);
      return response.json();
    })
    .then(tracks => {
      if (!Array.isArray(tracks) || tracks.length === 0 || tracks.some(track =>
        !track || typeof track.title !== "string" || !track.title.trim() ||
        typeof track.artist !== "string" || !track.artist.trim() ||
        typeof track.file !== "string" || !/\.mp3$/i.test(track.file) ||
        track.file !== track.file.split(/[\\/]/).pop()
      )) {
        throw new Error("The music list is empty or invalid.");
      }
      musicTracks = tracks;
      els.musicPlayer.hidden = false;
      els.musicPrevious.disabled = false;
      els.musicToggle.disabled = false;
      els.musicNext.disabled = false;
      els.musicVolume.disabled = false;
      selectTrack(0, true);
    })
    .catch(error => {
      console.error("Could not load music:", error);
      els.musicPlayer.hidden = false;
      els.musicTitle.textContent = "Music unavailable";
      els.musicStatus.textContent = "Could not load the song list. Refresh the page to try again.";
      els.musicPrevious.disabled = true;
      els.musicToggle.disabled = true;
      els.musicNext.disabled = true;
      els.musicVolume.disabled = true;
    });
}

els.musicCollapse.addEventListener("click", () => setMusicPlayerOpen(false));
els.musicReopen.addEventListener("click", () => setMusicPlayerOpen(true));

els.musicToggle.addEventListener("click", () => {
  if (backgroundMusic.paused) {
    backgroundMusic.play().catch(() => {
      setMusicPlaying(false);
      els.musicStatus.textContent = "Could not play this song. Try another track.";
    });
  } else {
    backgroundMusic.pause();
  }
});

els.musicPrevious.addEventListener("click", () => selectTrack(currentTrack - 1, true));
els.musicNext.addEventListener("click", () => selectTrack(currentTrack + 1, true));

els.musicVolume.addEventListener("input", () => {
  backgroundMusic.volume = Number(els.musicVolume.value);
});

els.musicSeek.addEventListener("input", () => {
  if (Number.isFinite(backgroundMusic.duration)) {
    backgroundMusic.currentTime = Number(els.musicSeek.value);
  }
});

backgroundMusic.addEventListener("play", () => {
  clearMusicGestureListeners();
  els.musicStatus.textContent = "";
  setMusicPlaying(true);
});
backgroundMusic.addEventListener("pause", () => setMusicPlaying(false));
backgroundMusic.addEventListener("ended", () => selectTrack(currentTrack + 1, true));
backgroundMusic.addEventListener("loadedmetadata", () => {
  if (!Number.isFinite(backgroundMusic.duration)) return;
  els.musicSeek.max = String(Math.floor(backgroundMusic.duration));
  els.musicSeek.disabled = false;
  els.musicDuration.textContent = formatTime(backgroundMusic.duration);
});
backgroundMusic.addEventListener("timeupdate", () => {
  els.musicSeek.value = String(Math.floor(backgroundMusic.currentTime));
  els.musicCurrent.textContent = formatTime(backgroundMusic.currentTime);
});
backgroundMusic.addEventListener("error", () => {
  setMusicPlaying(false);
  els.musicStatus.textContent = "Could not load this song. Use Next to skip it.";
});

loadMusicPlayer();

// The live server answers /api/settings; a static copy of the site reads /settings.json instead.
function loadSettings() {
  const get = url => fetch(url, { cache: "no-store" }).then(response => {
    if (!response.ok) throw new Error(`Settings request failed (${response.status}).`);
    return response.json();
  });
  return get("/api/settings").catch(() => get("/settings.json"));
}

loadSettings()
  .then(settings => {
    startVideo(settings.backgroundVideo);
    renderPhotos(settings, "countdown", $("#photo-layer"));
    // Owner shortcut: open /?preview=letter to see the Christmas-day reveal early.
    if (new URLSearchParams(window.location.search).get("preview") === "letter") {
      showAfterMessage(settings);
    } else {
      startCountdown(settings);
    }
  })
  .catch(error => {
    console.error("Could not load the countdown:", error);
    els.loadError.hidden = false;
    els.countdown.hidden = true;
    els.footnote.hidden = true;
    $("#page-title").hidden = true;
  });
