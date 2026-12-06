const $ = selector => document.querySelector(selector);
const LETTER_DESIGN_WIDTH = 620;

const els = {
  countdown: $("#countdown"),
  loadError: $("#load-error"),
  days: $("#days"),
  hours: $("#hours"),
  minutes: $("#minutes"),
  seconds: $("#seconds"),
  footnote: $("#countdown-footnote"),
  srStatus: $("#countdown-sr"),
  finalCount: $("#final-count"),
  finalNumber: $("#final-number"),
  eveTeaser: $("#eve-teaser"),
  sky: $("#sky"),
  songRetry: $("#song-retry"),
  songStatus: $("#song-status")
};

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const smallScreen = window.matchMedia("(max-width: 768px)");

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
  let lastFrame = 0;
  const snowOn = true; // always snowing

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, smallScreen.matches ? 1 : 2);
    width = window.innerWidth;
    height = window.innerHeight;
    els.sky.width = width * ratio;
    els.sky.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = smallScreen.matches
      ? Math.round(Math.min(30, Math.max(20, width / 15)))
      : Math.round(Math.min(140, Math.max(40, width / 11)));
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
    if (smallScreen.matches && now - lastFrame < 1000 / 30) {
      frame = requestAnimationFrame(tick);
      return;
    }
    lastFrame = now;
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

/* ---------- background video (local playback is opt-in; YouTube is external) ---------- */

function shouldUseStaticBackdrop() {
  const connection = navigator.connection;
  return reducedMotion.matches || smallScreen.matches || connection?.saveData ||
    /^(slow-2g|2g)$/.test(connection?.effectiveType || "");
}

function showStaticBackdrop() {
  $("#video-bg").classList.add("is-static");
}

const backgroundVideoToggle = $("#background-video-toggle");
let localBackgroundVideo = null;

function updateBackgroundVideoToggle() {
  const isPlaying = Boolean(localBackgroundVideo && !localBackgroundVideo.paused);
  backgroundVideoToggle.textContent = isPlaying ? "Pause background video" : "Play background video";
  backgroundVideoToggle.setAttribute("aria-pressed", String(isPlaying));
}

function prepareLocalVideo() {
  showStaticBackdrop();
  if (!shouldUseStaticBackdrop()) backgroundVideoToggle.hidden = false;
}

function toggleLocalVideo() {
  if (!localBackgroundVideo) {
    const holder = $("#video-bg");
    const video = document.createElement("video");
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "none";
    video.poster = "/media/poster.jpg";
    video.setAttribute("aria-hidden", "true");
    video.addEventListener("loadeddata", () => document.body.classList.add("has-video"), { once: true });
    video.addEventListener("error", () => {
      document.body.classList.remove("has-video");
      video.remove();
      localBackgroundVideo = null;
      showStaticBackdrop();
      updateBackgroundVideoToggle();
    }, { once: true });
    video.src = "/media/bg.mp4";
    holder.classList.remove("is-static");
    holder.replaceChildren(video);
    localBackgroundVideo = video;
  }

  if (localBackgroundVideo.paused) {
    localBackgroundVideo.play().then(updateBackgroundVideoToggle, error => {
      console.error("Could not play the background video:", error);
      updateBackgroundVideoToggle();
    });
  } else {
    localBackgroundVideo.pause();
    updateBackgroundVideoToggle();
  }
}

backgroundVideoToggle.addEventListener("click", toggleLocalVideo);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && localBackgroundVideo && !localBackgroundVideo.paused) {
    localBackgroundVideo.pause();
    updateBackgroundVideoToggle();
  }
});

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
  if (shouldUseStaticBackdrop()) {
    showStaticBackdrop();
    return;
  }
  prepareLocalVideo();
}

function startVideo(value) {
  if (shouldUseStaticBackdrop()) {
    showStaticBackdrop();
    return;
  }
  if (!value) {
    startLocalVideo();
    return;
  }
  const id = youtubeId(value || "");
  if (!id) return;

  const holder = $("#video-bg");
  holder.classList.add("is-static", "is-video-loading");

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
          if (event.data === window.YT.PlayerState.PLAYING) {
            holder.classList.remove("is-video-loading", "is-static");
            document.body.classList.add("has-video");
          }
          if (event.data === window.YT.PlayerState.ENDED) {
            holder.classList.add("is-video-loading", "is-static");
            event.target.playVideo();
          }
        },
        onError: () => {
          document.body.classList.remove("has-video");
          holder.classList.add("is-video-loading", "is-static");
        }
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

const videoLightbox = (() => {
  const returnDuration = 380;
  const returnEasing = "cubic-bezier(.2, .8, .2, 1)";
  const dialog = document.createElement("dialog");
  dialog.className = "video-lightbox";
  dialog.setAttribute("aria-label", "Video");

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "video-lightbox-close";
  closeButton.setAttribute("aria-label", "Close video");
  closeButton.textContent = "×";
  dialog.append(closeButton);
  document.body.append(dialog);

  let active = null;

  function animateBetween(element, from, to) {
    if (reducedMotion.matches || typeof element.animate !== "function" || !to.width || !to.height) return null;
    return element.animate([
      {
        transformOrigin: "top left",
        transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`
      },
      { transformOrigin: "top left", transform: "translate(0, 0) scale(1, 1)" }
    ], { duration: returnDuration, easing: returnEasing, fill: "both" });
  }

  function animateBackTo(element, from, to) {
    if (reducedMotion.matches || typeof element.animate !== "function" || !from.width || !from.height) return null;
    return element.animate([
      { transformOrigin: "top left", transform: "translate(0, 0) scale(1, 1)" },
      {
        transformOrigin: "top left",
        transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width}, ${to.height / from.height})`
      }
    ], { duration: returnDuration, easing: returnEasing, fill: "both" });
  }

  async function close() {
    const current = active;
    if (!current || current.closing) return;
    current.closing = true;
    current.video.pause();
    current.video.removeEventListener("ended", close);
    current.openAnimation?.cancel();
    const backdropFade = reducedMotion.matches
      ? Promise.resolve()
      : new Promise(resolve => window.setTimeout(resolve, returnDuration));
    if (!reducedMotion.matches) dialog.classList.add("is-closing");

    const animation = animateBackTo(
      current.wrapper,
      current.wrapper.getBoundingClientRect(),
      current.placeholder.getBoundingClientRect()
    );
    const animationFinished = animation ? animation.finished.catch(() => {}) : Promise.resolve();
    await Promise.all([backdropFade, animationFinished]);
    if (animation) {
      animation.cancel();
    }

    dialog.close();
    dialog.classList.remove("is-closing");
    current.wrapper.classList.remove("is-expanded");
    current.placeholder.replaceWith(current.wrapper);
    active = null;
    current.video.focus({ preventScroll: true });
  }

  closeButton.addEventListener("click", close);
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener("click", event => {
    if (event.target === dialog) close();
  });

  return {
    open(wrapper, video) {
      if (active) return false;

      const start = wrapper.getBoundingClientRect();
      const placeholder = document.createElement("div");
      placeholder.className = `${wrapper.className} video-tile-placeholder`;
      placeholder.setAttribute("aria-hidden", "true");
      wrapper.replaceWith(placeholder);

      active = { wrapper, video, placeholder, closing: false, openAnimation: null };
      video.addEventListener("ended", close, { once: true });
      dialog.classList.remove("is-closing");
      dialog.showModal();
      dialog.append(wrapper);
      wrapper.classList.add("is-expanded");
      closeButton.focus({ preventScroll: true });

      video.play().catch(error => {
        if (!active || active.video !== video || active.closing) return;
        const status = wrapper.querySelector(".letter-video-status");
        if (status) {
          status.textContent = error.name === "NotAllowedError"
            ? "Tap play to start this video."
            : "This video could not be played.";
        }
        if (error.name !== "NotAllowedError") console.error("Could not play expanded video:", error);
      });

      const animation = animateBetween(wrapper, start, wrapper.getBoundingClientRect());
      if (animation) {
        active.openAnimation = animation;
        animation.finished.then(() => {
          if (active?.openAnimation === animation) {
            animation.cancel();
            active.openAnimation = null;
          }
        }, () => {});
      }
      return true;
    }
  };
})();

function fillLetter(settings) {
  const params = new URLSearchParams(window.location.search);
  const name = (params.get("to") || settings.recipientName || "friend").trim().slice(0, 40) || "friend";
  $("#salutation").textContent = `Dear ${name},`;

  const signature = $("#letter-signature");
  const signatureClosing = typeof settings.signatureClosing === "string" ? settings.signatureClosing : "Love,";
  const signatureName = typeof settings.signatureName === "string" ? settings.signatureName : "Santa Claus";
  if (signatureClosing && signatureName) {
    signature.replaceChildren(signatureClosing, document.createElement("br"), signatureName);
  } else {
    signature.textContent = signatureClosing || signatureName;
  }

  const body = $("#letter-body");
  body.replaceChildren();
  const paragraphs = [settings.afterTitle, ...settings.afterMessage.split(/\n\s*\n/)].filter(Boolean);
  paragraphs.forEach((text, index) => {
    const p = document.createElement("p");
    p.textContent = text.trim();
    if (index === 0) p.className = "lead";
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
      const player = window.createLetterVideoPlayer(video.src, video.name || `Uploaded video ${index + 1}`);
      const media = player.querySelector("video");
      wrapper.append(player);
      wrapper.addEventListener("click", event => {
        if (event.target.closest(".letter-video-controls")) return;
        if (videoLightbox.open(wrapper, media)) {
          event.preventDefault();
          event.stopPropagation();
        }
      }, true);
      wrapper.addEventListener("keydown", event => {
        if (event.target !== media || (event.code !== "Space" && event.code !== "Enter")) return;
        if (videoLightbox.open(wrapper, media)) {
          event.preventDefault();
          event.stopPropagation();
        }
      }, true);
    } else {
      console.error("Skipping an invalid video in the saved settings.");
      continue;
    }
    embeds.append(wrapper);
  }

  const giftCardContainer = $("#gift-card-container");
  giftCardContainer.replaceChildren();
  const giftCard = window.createGiftCard(settings.giftCardCode, settings.giftCardPin);
  if (giftCard) giftCardContainer.append(giftCard);

  const ornamentContainer = $("#memory-ornament-container");
  ornamentContainer.replaceChildren(window.createMemoryOrnament(settings));

  const link = $("#after-link");
  if (settings.buttonLabel && settings.buttonUrl) {
    link.textContent = settings.buttonLabel;
    link.href = settings.buttonUrl;
    link.hidden = false;
  }
}

function showAfterMessage(settings, autoOpen = false) {
  $("#stage").hidden = true;
  document.body.classList.remove("is-final-countdown");
  els.finalCount.hidden = true;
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
      paper.style.setProperty("--letter-extra-space", `${extraSpace * (paperWidth / LETTER_DESIGN_WIDTH)}px`);
    } else {
      paper.style.removeProperty("--letter-extra-space");
    }
    const scrollLetterToTop = () => {
      const top = letter.getBoundingClientRect().top + window.scrollY - 20;
      window.scrollTo({ top: Math.max(0, top), behavior: reducedMotion.matches ? "auto" : "smooth" });
    };
    if (reducedMotion.matches) {
      scrollLetterToTop();
    } else {
      letter.addEventListener("animationend", event => {
        if (event.target === letter && event.animationName === "unfurl") scrollLetterToTop();
      }, { once: true });
    }
  }

  if (reducedMotion.matches) {
    reveal();
    for (const p of document.querySelectorAll("#letter-body p")) p.style.opacity = "1";
    return;
  }

  envelope.addEventListener("animationend", event => {
    if (event.animationName === "envelope-arrive") envelope.classList.add("is-landed");
  });

  // Click: the envelope shakes, then the flap opens, then the letter appears.
  envelope.addEventListener("click", () => {
    envelope.disabled = true;
    envelope.classList.remove("is-landed");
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

  if (autoOpen) {
    window.setTimeout(() => {
      if (!envelope.disabled && !scene.hidden) envelope.click();
    }, 1700);
  }
}

/* ---------- Advent calendar ---------- */

const advent = {
  launcher: $("#advent-launcher"),
  room: $("#advent-room"),
  back: $("#advent-back"),
  grid: $("#advent-grid"),
  intro: $("#advent-intro"),
  progress: $("#advent-progress"),
  surprise: $("#advent-surprise"),
  closeSurprise: $("#advent-surprise-close"),
  surpriseHome: $("#advent-surprise-home"),
  surpriseDate: $("#advent-surprise-date"),
  surpriseTitle: $("#advent-surprise-title"),
  surpriseMessage: $("#advent-surprise-message"),
  surpriseMedia: $("#advent-surprise-media"),
  doors: [],
  startDate: "",
  tracks: [],
  days: []
};

const ADVENT_ROOM_TRANSITION_MS = 760;
const ADVENT_DOOR_TRANSITION_MS = 520;

function addCalendarDays(value, days) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return "";
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return "";
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function localDateString(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function calendarDayIndex(date) {
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  const start = Date.parse(`${advent.startDate}T00:00:00Z`);
  return Number.isFinite(timestamp) && Number.isFinite(start)
    ? Math.floor((timestamp - start) / 86400000)
    : -1;
}

function localCalendarLabel(date) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { month: "long", day: "numeric" });
}

function paintAdventDoors() {
  if (!advent.startDate) return;
  const todayIndex = calendarDayIndex(localDateString());
  for (const { button, date, index } of advent.doors) {
    const unlocked = index <= todayIndex;
    button.disabled = !unlocked;
    button.classList.toggle("is-locked", !unlocked);
    button.setAttribute(
      "aria-label",
      unlocked
        ? `Open the surprise for ${localCalendarLabel(date)}`
        : `${localCalendarLabel(date)} is locked until that day`
    );
    button.querySelector(".advent-door-mark").textContent = unlocked ? "✦" : "•";
    button.querySelector(".advent-door-hint").textContent = unlocked ? "Open" : "Wait";
  }
  const openedCount = Math.max(0, Math.min(advent.days.length, todayIndex + 1));
  advent.progress.textContent = openedCount
    ? `${openedCount} of ${advent.days.length} surprises are ready`
    : "The first surprise is on its way.";
}

function showAdventSurprise(index) {
  const entry = advent.days[index];
  const date = addCalendarDays(advent.startDate, index);
  if (!entry || calendarDayIndex(localDateString()) < index) return;

  advent.surpriseDate.textContent = localCalendarLabel(date);
  advent.surpriseTitle.textContent = entry.title || "A little surprise";
  advent.surpriseMessage.textContent = entry.message || "A little surprise is waiting for you today.";
  advent.surpriseMedia.querySelector("audio")?.pause();
  advent.surpriseMedia.replaceChildren();
  if (entry.photoSrc) {
    const image = document.createElement("img");
    image.src = entry.photoSrc;
    image.alt = entry.title || "Today's Advent calendar surprise";
    image.loading = "lazy";
    advent.surpriseMedia.append(image);
  } else if (entry.videoSrc) {
    const video = document.createElement("video");
    video.src = entry.videoSrc;
    video.controls = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.setAttribute("aria-label", entry.title || "Today's Advent calendar video");
    advent.surpriseMedia.append(video);
  }
  if (entry.audioSrc && /^\/advent-audio\/[a-f0-9]{16}\.(webm|mp3|wav|ogg|m4a)$/.test(entry.audioSrc)) {
    const track = advent.tracks.find(item => item.src === entry.audioSrc);
    const label = document.createElement("p");
    label.className = "advent-audio-name";
    label.textContent = track?.name || "Advent song";
    const player = document.createElement("audio");
    player.src = entry.audioSrc;
    player.preload = "none";
    advent.surpriseMedia.append(label, window.createCustomAudioPlayer(player, label.textContent));
  } else if (entry.spotifyTrack?.id && /^[A-Za-z0-9]{22}$/.test(entry.spotifyTrack.id)) {
    const player = document.createElement("iframe");
    player.src = `https://open.spotify.com/embed/track/${entry.spotifyTrack.id}?utm_source=generator`;
    player.title = `Play ${entry.spotifyTrack.title} on Spotify`;
    player.loading = "lazy";
    player.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
    player.referrerPolicy = "strict-origin-when-cross-origin";
    player.setAttribute("allowfullscreen", "");
    advent.surpriseMedia.append(player);
  }
  advent.surprise.showModal();
  advent.closeSurprise.focus();
}

function renderAdventCalendar(settings) {
  const targetDate = addCalendarDays(settings.targetDate, 0) ? settings.targetDate : "";
  const fallbackStart = targetDate ? addCalendarDays(targetDate, -21) : "";
  advent.startDate = addCalendarDays(settings.adventStartDate, 0)
    ? settings.adventStartDate
    : fallbackStart;
  advent.tracks = Array.isArray(settings.adventTracks)
    ? settings.adventTracks.filter(track =>
      track && typeof track.src === "string" &&
      /^\/advent-audio\/[a-f0-9]{16}\.(webm|mp3|wav|ogg|m4a)$/.test(track.src) &&
      typeof track.name === "string")
    : [];
  advent.days = Array.from({ length: 21 }, (_, index) => {
    const value = Array.isArray(settings.adventCalendar) ? settings.adventCalendar[index] : null;
    return {
      title: typeof value?.title === "string" ? value.title : "",
      message: typeof value?.message === "string" ? value.message : "",
      photoSrc: typeof value?.photoSrc === "string" ? value.photoSrc : "",
      videoSrc: typeof value?.videoSrc === "string" ? value.videoSrc : "",
      audioSrc: typeof value?.audioSrc === "string" &&
        /^\/advent-audio\/[a-f0-9]{16}\.(webm|mp3|wav|ogg|m4a)$/.test(value.audioSrc)
        ? value.audioSrc
        : "",
      spotifyTrack: value?.spotifyTrack &&
        typeof value.spotifyTrack.id === "string" && /^[A-Za-z0-9]{22}$/.test(value.spotifyTrack.id) &&
        typeof value.spotifyTrack.title === "string" && typeof value.spotifyTrack.artist === "string"
        ? value.spotifyTrack
        : null
    };
  });
  if (!advent.startDate) {
    advent.launcher.hidden = true;
    return;
  }

  document.body.classList.add("has-advent-calendar");
  advent.intro.textContent = `One small surprise each day, from ${localCalendarLabel(advent.startDate)} through ${localCalendarLabel(addCalendarDays(advent.startDate, advent.days.length - 1))}.`;
  advent.grid.replaceChildren();
  advent.doors = [];
  advent.days.forEach((entry, index) => {
    const date = addCalendarDays(advent.startDate, index);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "advent-door";
    const number = document.createElement("span");
    number.className = "advent-door-number";
    number.textContent = String(Number(date.slice(-2)));
    const mark = document.createElement("span");
    mark.className = "advent-door-mark";
    mark.setAttribute("aria-hidden", "true");
    const hint = document.createElement("span");
    hint.className = "advent-door-hint";
    button.append(number, mark, hint);
    button.addEventListener("click", () => {
      button.classList.add("is-opening");
      window.setTimeout(() => {
        button.classList.remove("is-opening");
        if (advent.room.classList.contains("is-open")) showAdventSurprise(index);
      }, reducedMotion.matches ? 0 : ADVENT_DOOR_TRANSITION_MS);
    });
    advent.doors.push({ button, date, index });
    advent.grid.append(button);
  });
  paintAdventDoors();
}

function openAdventRoom() {
  if (advent.room.hidden) {
    const rect = advent.launcher.getBoundingClientRect();
    advent.launcher.style.setProperty("--travel-x", `${window.innerWidth / 2 - rect.left - rect.width / 2}px`);
    advent.launcher.style.setProperty("--travel-y", `${window.innerHeight / 2 - rect.top - rect.height / 2}px`);
    advent.launcher.classList.add("is-traveling");
    advent.room.hidden = false;
    document.body.classList.add("is-advent-open");
    advent.launcher.setAttribute("aria-expanded", "true");
    requestAnimationFrame(() => advent.room.classList.add("is-open"));
    window.setTimeout(() => {
      advent.launcher.classList.remove("is-traveling");
      advent.launcher.style.removeProperty("--travel-x");
      advent.launcher.style.removeProperty("--travel-y");
      advent.back.focus();
    }, reducedMotion.matches ? 0 : ADVENT_ROOM_TRANSITION_MS);
  }
}

function closeAdventRoom() {
  if (advent.surprise.open) return;
  advent.room.classList.remove("is-open");
  document.body.classList.remove("is-advent-open");
  advent.launcher.setAttribute("aria-expanded", "false");
  window.setTimeout(() => {
    advent.room.hidden = true;
    advent.launcher.focus();
  }, reducedMotion.matches ? 0 : ADVENT_ROOM_TRANSITION_MS);
}

advent.launcher.addEventListener("click", openAdventRoom);
advent.back.addEventListener("click", closeAdventRoom);
advent.closeSurprise.addEventListener("click", () => advent.surprise.close());
advent.surpriseHome.addEventListener("click", () => {
  advent.surprise.close();
  closeAdventRoom();
});
advent.surprise.addEventListener("close", () => {
  advent.surpriseMedia.querySelector("audio")?.pause();
  advent.surpriseMedia.querySelector("video")?.pause();
  advent.surpriseMedia.querySelector("iframe")?.remove();
  if (!advent.room.hidden) advent.back.focus();
});
advent.surprise.addEventListener("click", event => {
  if (event.target === advent.surprise) advent.surprise.close();
});
document.addEventListener("keydown", event => {
  if (advent.room.hidden || advent.surprise.open) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeAdventRoom();
    return;
  }
  if (event.key !== "Tab") return;
  const focusable = [...advent.room.querySelectorAll("button:not(:disabled)")];
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});
window.setInterval(paintAdventDoors, 60000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) paintAdventDoors();
});

function startCountdown(settings) {
  $("#page-title").textContent = settings.countdownTitle;
  $("#countdown-note").textContent = settings.countdownNote;

  const time = /^\d{2}:\d{2}$/.test(settings.targetTime || "") ? settings.targetTime : "00:00";
  const target = new Date(`${settings.targetDate}T${time}:00`);
  if (Number.isNaN(target.getTime())) throw new Error("The saved countdown date is not valid.");

  const deliveryTracker = $("#delivery-tracker");
  const deliveryRoute = $("#delivery-route");
  const deliveryProgress = $("#delivery-progress");
  const deliverySleigh = $("#delivery-sleigh");
  const deliveryDuration = 7 * 24 * 60 * 60 * 1000;
  const deliveryDistance = deliveryRoute.getTotalLength();
  const targetLabel = describeTarget(target);
  let lastAnnounced = "";
  let finalCountdownStarted = false;
  let lastDeliveryProgress = -1;
  let timer = 0;

  function updateDeliveryTracker(remaining) {
    const rawProgress = Math.min(1, Math.max(0, 1 - remaining / deliveryDuration));
    const progress = remaining <= 0 ? 1 : Math.floor(rawProgress * 100) / 100;
    if (progress === lastDeliveryProgress) return;
    lastDeliveryProgress = progress;

    const distance = deliveryDistance * progress;
    deliveryProgress.setAttribute("stroke-dasharray", `${distance} ${deliveryDistance}`);
    const point = deliveryRoute.getPointAtLength(distance);
    const before = deliveryRoute.getPointAtLength(Math.max(0, distance - 1));
    const after = deliveryRoute.getPointAtLength(Math.min(deliveryDistance, distance + 1));
    const angle = Math.atan2(after.y - before.y, after.x - before.x) * 180 / Math.PI;
    deliverySleigh.setAttribute("transform", `translate(${point.x} ${point.y}) rotate(${angle})`);

    const position = progress === 0
      ? "waiting at the North Pole"
      : progress === 1
        ? "arriving at your home"
        : "traveling from the North Pole to your home";
    deliveryTracker.setAttribute("aria-label", `Santa’s sleigh is ${position}.`);
  }

  function update() {
    const now = new Date();
    const remaining = target.getTime() - now.getTime();
    updateDeliveryTracker(remaining);
    if (remaining <= 0) {
      window.clearInterval(timer);
      playChristmasSong();
      showAfterMessage(settings, true);
      return;
    }

    const total = Math.floor(remaining / 1000);
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;

    const isChristmasEve = target.getMonth() === 11 && target.getDate() === 25 &&
      now.getFullYear() === target.getFullYear() && now.getMonth() === 11 && now.getDate() === 24;
    els.eveTeaser.hidden = !isChristmasEve;

    if (total <= 10) {
      if (!finalCountdownStarted) {
        finalCountdownStarted = true;
        els.srStatus.textContent = `${total} seconds until the letter arrives.`;
      }
      document.body.classList.add("is-final-countdown");
      els.finalCount.hidden = false;
      if (els.finalNumber.textContent !== String(total)) {
        els.finalNumber.textContent = String(total);
        if (!reducedMotion.matches) {
          els.finalNumber.classList.remove("beat");
          void els.finalNumber.offsetWidth;
          els.finalNumber.classList.add("beat");
        }
      }
    }

    setValue(els.days, pad(days));
    setValue(els.hours, pad(hours));
    setValue(els.minutes, pad(minutes));
    setValue(els.seconds, pad(seconds));
    els.countdown.hidden = false;

    if (total > 10) {
      const sleeps = Math.ceil(remaining / 86400000);
      els.footnote.textContent = `${sleeps} ${sleeps === 1 ? "sleep" : "sleeps"} until ${targetLabel}.`;
      els.footnote.hidden = false;
      document.title = `${days}d ${hours}h ${minutes}m · Christmas is on its way`;
    }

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

/* ---------- boot ---------- */

const christmasSong = $("#christmas-song");
christmasSong.loop = true;

function playChristmasSong() {
  els.songRetry.hidden = true;
  els.songStatus.textContent = "";
  christmasSong.play().catch(error => {
    if (error.name === "NotAllowedError") {
      els.songStatus.textContent = "Your browser blocked autoplay. Tap the button to play Jingle Bells.";
      els.songRetry.hidden = false;
      return;
    }
    console.error("Could not play Jingle Bells:", error);
    els.songStatus.textContent = "Jingle Bells could not be played.";
  });
}

els.songRetry.addEventListener("click", playChristmasSong);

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
    renderAdventCalendar(settings);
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
