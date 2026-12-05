const form = document.querySelector("#settings-form");
const statusMessage = document.querySelector("#save-status");
const saveButton = form.querySelector('button[type="submit"]');
const resetButton = document.querySelector("#reset-button");
const content = document.querySelector("#pv-content");
const thumb = document.querySelector("#pv-thumb");
const tabs = [...document.querySelectorAll(".preview-tab")];
const LETTER_DESIGN_WIDTH = 620;
const PREMADE_BEST_FRIEND_NOTES = [
  { title: "A little reminder", message: "I'm so glad you're my best friend. You make regular days more fun just by being there." },
  { title: "One thing I admire", message: "I admire how you keep being yourself. You don't need to be perfect to be someone people love having around." },
  { title: "A laugh for today", message: "Thanks for laughing at my jokes, even the ones that need a little work. I owe you a really good one soon." },
  { title: "Your good heart", message: "You notice when people need kindness, and you give it so naturally. That's one of my favorite things about you." },
  { title: "Best-friend perk", message: "You get unlimited access to my weird thoughts, bad jokes, and enthusiastic plans. No returns accepted." },
  { title: "A favorite kind of day", message: "Some of my favorite days are the simple ones when we hang out and talk about everything and nothing." },
  { title: "Thank you", message: "Thank you for listening and being honest with me. I'm lucky I can talk to you about anything." },
  { title: "Your cheer squad", message: "If something feels hard right now, take it one step at a time. I'm in your corner, cheering you on." },
  { title: "Cozy-day mission", message: "Get comfy, find a snack, and give yourself permission to relax for a while. You deserve a slow moment." },
  { title: "A tiny adventure", message: "Let's plan a mini adventure soon, even if it's just a walk, a movie, or trying a new snack together." },
  { title: "The little things", message: "I appreciate the small ways you show up for me. You might not notice them, but I do." },
  { title: "Official compliment", message: "You have a way of making people feel welcome. That's a special thing, and I hope you know it." },
  { title: "For a rough day", message: "If today feels like a lot, you don't have to figure everything out at once. I'm here if you want company." },
  { title: "Our kind of fun", message: "I hope we never run out of stories, inside jokes, or reasons to laugh until we can't talk." },
  { title: "Something I'm proud of", message: "I'm proud of you for trying, learning, and keeping going. I hope you feel proud of yourself too." },
  { title: "Friendship is a gift", message: "One of my favorite things about this year is getting to be your friend. That's a gift all by itself." },
  { title: "Pick the plan", message: "You pick what we do next: movie night, a game, a snack run, or something completely random." },
  { title: "No need to pretend", message: "You can be yourself with me on good days, messy days, and all the in-between ones." },
  { title: "An important award", message: "This officially recognizes you as one of my favorite people. Your prize is more friend time." },
  { title: "Christmas Eve note", message: "Thanks for making this year brighter just by being part of it. I hope your Christmas is full of cozy, happy moments." },
  { title: "One last little note", message: "Whatever next year brings, I'm glad we'll keep making memories together. Merry Christmas, bestie!" }
];

const photoList = document.querySelector("#photo-list");
const photoInput = document.querySelector("#photo-input");
const memoryPhotoSelect = document.querySelector("#memory-photo-select");
const memoryAudioInput = document.querySelector("#memory-audio-input");
const memoryAudioPreview = document.querySelector("#memory-audio-preview");
const memoryAudioStatus = document.querySelector("#memory-audio-status");
const recordMemoryButton = document.querySelector("#record-memory");
const stopMemoryRecordingButton = document.querySelector("#stop-memory-recording");
const removeMemoryAudioButton = document.querySelector("#remove-memory-audio");
const previewCard = document.querySelector("#preview-card");
const videoList = document.querySelector("#letter-video-list");
const videoInput = document.querySelector("#video-input");
const tiktokUrl = document.querySelector("#tiktok-url");
const videoStatus = document.querySelector("#video-status");
const adventDaysContainer = document.querySelector("#advent-admin-days");
const adventAudioInput = document.querySelector("#advent-audio-input");
const adventTrackLibrary = document.querySelector("#advent-track-library");
const fillAdventNotesButton = document.querySelector("#fill-advent-notes");
const adventPresetStatus = document.querySelector("#advent-preset-status");
const addTikTokButton = document.querySelector("#add-tiktok");
const letterPreviewTools = document.querySelector("#letter-preview-tools");
const resizeLetterButton = document.querySelector("#resize-letter");
const resizeLetterStatus = document.querySelector("#resize-letter-status");
const resizeLetterActions = document.querySelector("#resize-letter-actions");
const confirmLetterSizeButton = document.querySelector("#confirm-letter-size");
const cancelLetterSizeButton = document.querySelector("#cancel-letter-size");
const letterExtraRange = document.querySelector("#letter-extra-range");
const letterExtraOutput = document.querySelector("#letter-extra-output");

let photos = [];
let letterVideos = [];
let adventTracks = [];
let adventCalendar = Array.from({ length: 21 }, () => ({ title: "", message: "", photoSrc: "", videoSrc: "", audioSrc: "", spotifyTrack: null }));
let voiceMessageSrc = "";
let memoryRecorder = null;
let memoryRecordingStream = null;
let memoryRecordingTimeout = 0;
let memoryAudioChunks = [];
let letterExtraSpace = 0;
let resizeDraft = null;
let selectedPhoto = "";
let savedSnapshot = "";
let loaded = false;
let mode = "countdown";
let ticker = 0;
let letterPreviewObserver = null;

function setStatus(message, kind = "") {
  statusMessage.textContent = message;
  statusMessage.className = `save-status${kind ? ` is-${kind}` : ""}`;
}

const currentValues = () => Object.fromEntries(new FormData(form).entries());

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

function setFormValues(settings) {
  for (const [key, value] of Object.entries(settings)) {
    const field = form.elements.namedItem(key);
    if (field && typeof value === "string") field.value = value;
  }
  updateCounters();
  renderPreview();
}

const snapshot = () => JSON.stringify({ values: currentValues(), photos, letterVideos, adventTracks, adventCalendar, letterExtraSpace, voiceMessageSrc });

function tikTokVideoId(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !["tiktok.com", "www.tiktok.com", "m.tiktok.com"].includes(url.hostname.toLowerCase())) return null;
    return (url.pathname.match(/^\/@[^/]+\/video\/(\d{15,25})\/?$/) || [])[1] || null;
  } catch {
    return null;
  }
}

function isDirty() {
  return loaded && snapshot() !== savedSnapshot;
}

function refreshDirty() {
  if (isDirty()) setStatus("You have unsaved changes.", "dirty");
  else if (statusMessage.classList.contains("is-dirty")) setStatus("");
}

function updateCounters() {
  for (const counter of form.querySelectorAll(".counter")) {
    const field = form.elements.namedItem(counter.dataset.for);
    counter.textContent = `${field.value.length} / ${field.maxLength}`;
    counter.classList.toggle("is-near", field.value.length > field.maxLength * 0.9);
  }
}

function adventDate(startDate, offset) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate || "")) return "";
  const date = new Date(`${startDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== startDate) return "";
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function formatAdventDate(date) {
  if (!date) return "Choose the first door date";
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { month: "long", day: "numeric" });
}

function normalizeAdventCalendar(value) {
  return Array.from({ length: 21 }, (_, index) => {
    const day = Array.isArray(value) ? value[index] : null;
    return {
      title: typeof day?.title === "string" ? day.title : "",
      message: typeof day?.message === "string" ? day.message : "",
      photoSrc: typeof day?.photoSrc === "string" ? day.photoSrc : "",
      videoSrc: typeof day?.videoSrc === "string" ? day.videoSrc : "",
      audioSrc: typeof day?.audioSrc === "string" && /^\/advent-audio\/[a-f0-9]{16}\.(webm|mp3|wav|ogg|m4a)$/.test(day.audioSrc)
        ? day.audioSrc
        : "",
      spotifyTrack: day?.spotifyTrack &&
        typeof day.spotifyTrack.id === "string" && /^[A-Za-z0-9]{22}$/.test(day.spotifyTrack.id) &&
        typeof day.spotifyTrack.title === "string" && typeof day.spotifyTrack.artist === "string"
        ? {
          id: day.spotifyTrack.id,
          title: day.spotifyTrack.title.slice(0, 200),
          artist: day.spotifyTrack.artist.slice(0, 200)
        }
        : null
    };
  });
}

function normalizeAdventTracks(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter(track => track &&
      typeof track.src === "string" && /^\/advent-audio\/[a-f0-9]{16}\.(webm|mp3|wav|ogg|m4a)$/.test(track.src) &&
      typeof track.name === "string")
    .slice(0, 21)
    .map(track => ({ src: track.src, name: track.name.slice(0, 120) }));
}

function renderAdventFields() {
  const openDays = new Set([...adventDaysContainer.querySelectorAll(".advent-admin-day[open]")].map(details => Number(details.dataset.index)));
  adventDaysContainer.replaceChildren();
  const startDate = form.elements.namedItem("adventStartDate").value;
  adventCalendar.forEach((day, index) => {
    const date = adventDate(startDate, index);
    const details = document.createElement("details");
    details.className = "advent-admin-day";
    details.dataset.index = String(index);
    if (index === 0 || openDays.has(index)) details.open = true;
    const summary = document.createElement("summary");
    summary.textContent = `Door ${index + 1} · ${formatAdventDate(date)}`;
    details.append(summary);

    const titleLabel = document.createElement("label");
    titleLabel.className = "field";
    const titleHead = el("span", "Surprise title", "field-head");
    const title = document.createElement("input");
    title.type = "text";
    title.maxLength = 100;
    title.value = day.title;
    title.placeholder = "A little holiday thought";
    title.addEventListener("input", () => { day.title = title.value; });
    titleLabel.append(titleHead, title);

    const messageLabel = document.createElement("label");
    messageLabel.className = "field";
    const messageHead = el("span", "Your note", "field-head");
    const message = document.createElement("textarea");
    message.rows = 3;
    message.maxLength = 1200;
    message.value = day.message;
    message.placeholder = "Write a short note for this day.";
    message.addEventListener("input", () => { day.message = message.value; });
    messageLabel.append(messageHead, message);

    const photoLabel = document.createElement("label");
    photoLabel.className = "field";
    const photoHead = el("span", "Photo (optional)", "field-head");
    const photo = document.createElement("select");
    photo.dataset.adventPhotoSelect = String(index);
    photo.setAttribute("aria-label", `Photo for door ${index + 1}`);
    const noPhoto = el("option", "No photo");
    noPhoto.value = "";
    photo.append(noPhoto);
    for (const item of photos) {
      const option = el("option", item.name || "Previously uploaded photo");
      option.value = item.src;
      photo.append(option);
    }
    photo.value = day.photoSrc;
    photo.addEventListener("change", () => {
      day.photoSrc = photo.value;
      if (photo.value) day.videoSrc = "";
      renderAdventFields();
      renderPreview();
      refreshDirty();
      adventDaysContainer.querySelector(`[data-advent-photo-select="${index}"]`).focus();
    });
    photoLabel.append(photoHead, photo);

    const uploadPhotoLabel = el("label", "", "ghost-button upload-button advent-upload");
    uploadPhotoLabel.append("Upload a photo");
    const photoInput = document.createElement("input");
    photoInput.type = "file";
    photoInput.accept = "image/*";
    photoInput.dataset.adventPhotoIndex = String(index);
    photoInput.setAttribute("aria-label", `Upload a photo for door ${index + 1}`);
    uploadPhotoLabel.append(photoInput);

    const videoLabel = el("label", "", "ghost-button upload-button advent-upload");
    videoLabel.append("Upload an MP4");
    const videoInput = document.createElement("input");
    videoInput.type = "file";
    videoInput.accept = "video/mp4,.mp4";
    videoInput.dataset.adventVideoIndex = String(index);
    videoInput.setAttribute("aria-label", `Upload an MP4 for door ${index + 1}`);
    videoLabel.append(videoInput);

    const audioLabel = document.createElement("label");
    audioLabel.className = "field";
    audioLabel.append(el("span", "Song (optional)", "field-head"));
    const audio = document.createElement("select");
    audio.dataset.adventAudioSelect = String(index);
    audio.setAttribute("aria-label", `Song for door ${index + 1}`);
    const noSong = el("option", "No song");
    noSong.value = "";
    audio.append(noSong);
    for (const track of adventTracks) {
      const option = el("option", track.name);
      option.value = track.src;
      audio.append(option);
    }
    audio.value = day.audioSrc;
    audio.addEventListener("change", () => {
      day.audioSrc = audio.value;
      if (audio.value) day.spotifyTrack = null;
      renderAdventFields();
      renderPreview();
      refreshDirty();
      adventDaysContainer.querySelector(`[data-advent-audio-select="${index}"]`).focus();
    });
    audioLabel.append(audio);

    details.append(titleLabel, messageLabel, photoLabel, uploadPhotoLabel, videoLabel, audioLabel);
    if (day.spotifyTrack) {
      const legacyTrack = el("div", "", "advent-selected-track");
      const legacyLabel = el("span", "", "advent-track-labels");
      legacyLabel.append(el("strong", day.spotifyTrack.title), el("span", `Older Spotify song · ${day.spotifyTrack.artist}`));
      const removeTrack = el("button", "Remove song", "ghost-button");
      removeTrack.type = "button";
      removeTrack.addEventListener("click", () => {
        day.spotifyTrack = null;
        renderAdventFields();
        renderPreview();
        refreshDirty();
        adventDaysContainer.querySelector(`[data-advent-audio-select="${index}"]`).focus();
      });
      legacyTrack.append(legacyLabel, removeTrack);
      details.append(legacyTrack);
    }
    if (day.videoSrc) {
      const videoStatus = el("p", `Video added: ${day.videoSrc.split("/").pop()}`, "field-hint");
      const removeVideo = el("button", "Remove video", "ghost-button");
      removeVideo.type = "button";
      removeVideo.addEventListener("click", () => {
        day.videoSrc = "";
        renderAdventFields();
        renderPreview();
        refreshDirty();
        adventDaysContainer.querySelector(`[data-advent-video-index="${index}"]`).focus();
      });
      details.append(videoStatus, removeVideo);
    }
    adventDaysContainer.append(details);
  });
}

/* ---------- preview (textContent only, never innerHTML) ---------- */

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== "") node.textContent = text;
  if (className) node.className = className;
  return node;
}

function remaining(values) {
  const target = new Date(`${values.targetDate}T${values.targetTime || "00:00"}:00`);
  const ms = Math.max(0, target.getTime() - Date.now());
  if (Number.isNaN(target.getTime())) return [0, 0, 0, 0];
  const total = Math.floor(ms / 1000);
  return [Math.floor(total / 86400), Math.floor((total % 86400) / 3600), Math.floor((total % 3600) / 60), total % 60];
}

function updateResizeDraft(value, paper, handle, frame, letter, displayScale) {
  resizeDraft = Math.min(4000, Math.max(0, value));
  const scale = paper.clientWidth / LETTER_DESIGN_WIDTH || 1;
  paper.style.setProperty("--letter-extra-space", `${resizeDraft * scale}px`);
  if (frame && letter) frame.style.height = `${letter.offsetHeight * displayScale}px`;
  if (handle) handle.setAttribute("aria-valuenow", String(Math.round(resizeDraft)));
  letterExtraRange.value = String(Math.round(resizeDraft));
  letterExtraOutput.value = `${Math.round(resizeDraft)} px`;
  letterExtraOutput.textContent = `${Math.round(resizeDraft)} px`;
  resizeLetterStatus.textContent = `Extra space below the letter: ${Math.round(resizeDraft)} px.`;
}

function wireLetterResize(handle, paper, displayScale, frame, letter) {
  handle.addEventListener("pointerdown", event => {
    event.preventDefault();
    const startY = event.clientY;
    const startHeight = resizeDraft;
    const scale = paper.clientWidth / LETTER_DESIGN_WIDTH * displayScale || 1;
    handle.setPointerCapture(event.pointerId);
    const move = moveEvent => {
      updateResizeDraft(startHeight + (moveEvent.clientY - startY) / scale, paper, handle, frame, letter, displayScale);
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  });
  handle.addEventListener("keydown", event => {
    const step = event.shiftKey ? 100 : 24;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      updateResizeDraft(resizeDraft + (event.key === "ArrowDown" ? step : -step), paper, handle, frame, letter, displayScale);
    }
  });
}

function wireVideoReorder(handle, wrapper, index) {
  handle.addEventListener("pointerdown", event => {
    event.preventDefault();
    const from = index;
    if (from < 0 || from >= letterVideos.length) return;
    let destination = from;
    let dropTarget = null;
    const cards = [...content.querySelectorAll(".pv-tiktok")];
    wrapper.classList.add("is-dragging");
    handle.setPointerCapture(event.pointerId);

    const move = moveEvent => {
      const hoveredCard = cards.find(card => {
        const rect = card.getBoundingClientRect();
        return moveEvent.clientX >= rect.left && moveEvent.clientX <= rect.right &&
          moveEvent.clientY >= rect.top && moveEvent.clientY <= rect.bottom;
      });
      if (hoveredCard && hoveredCard !== wrapper) {
        dropTarget = hoveredCard;
        destination = cards.indexOf(hoveredCard);
      } else if (hoveredCard === wrapper) {
        dropTarget = null;
        destination = from;
      } else {
        const orderedCards = [...cards].sort((first, second) => {
          const firstRect = first.getBoundingClientRect();
          const secondRect = second.getBoundingClientRect();
          return Math.abs(firstRect.top - secondRect.top) > 1
            ? firstRect.top - secondRect.top
            : firstRect.left - secondRect.left;
        });
        const beforeCard = orderedCards.find(card => {
          const rect = card.getBoundingClientRect();
          return moveEvent.clientY < rect.top + rect.height / 2 ||
            (Math.abs(moveEvent.clientY - (rect.top + rect.height / 2)) <= 1 && moveEvent.clientX < rect.left + rect.width / 2);
        });
        const insertionIndex = beforeCard ? cards.indexOf(beforeCard) : cards.length;
        destination = insertionIndex - (from < insertionIndex ? 1 : 0);
      }
      for (const card of cards) card.classList.remove("is-drop-target", "is-drop-end");
      if (dropTarget) dropTarget.classList.add("is-drop-target");
      else if (moveEvent.clientY > cards[cards.length - 1].getBoundingClientRect().bottom) {
        wrapper.classList.add("is-drop-end");
      }
    };

    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      for (const card of cards) card.classList.remove("is-dragging", "is-drop-target", "is-drop-end");
      if (destination !== from) {
        moveLetterVideo(from, destination);
        videoStatus.textContent = "Video order changed. Save changes to publish.";
      }
    };

    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  });
}

function renderPreview() {
  if (letterPreviewObserver) {
    letterPreviewObserver.disconnect();
    letterPreviewObserver = null;
  }
  const values = currentValues();
  const id = youtubeId(values.backgroundVideo || "");
  thumb.hidden = false;
  thumb.src = id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : "/media/poster.jpg";

  window.clearInterval(ticker);
  content.replaceChildren();
  previewCard.querySelectorAll(":scope > .pv-photos").forEach(node => node.remove());

  if (mode === "countdown") {
    content.append(el("h2", values.countdownTitle || "Your heading"));
    content.append(el("p", values.countdownNote || "Your note"));
    const units = el("div", "", "pv-units");
    const labels = ["days", "hours", "minutes", "seconds"];
    const boxes = labels.map(label => {
      const box = el("div", "", "pv-unit");
      const number = el("b", "00");
      box.append(number, el("span", label));
      units.append(box);
      return number;
    });
    content.append(units);
    const paint = () => remaining(currentValues()).forEach((n, i) => { boxes[i].textContent = String(n).padStart(2, "0"); });
    paint();
    ticker = window.setInterval(paint, 1000);
  } else if (mode === "advent") {
    const grid = el("div", "", "pv-advent-grid");
    const reveal = el("div", "", "pv-advent-reveal");
    const startDate = values.adventStartDate || "";
    const today = new Date();
    const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const todayIndex = Math.floor((Date.parse(`${todayString}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86400000);
    adventCalendar.forEach((day, index) => {
      const date = adventDate(startDate, index);
      const door = el("button", date ? String(Number(date.slice(-2))) : String(index + 1), "pv-advent-door");
      door.type = "button";
      door.disabled = !date || !Number.isFinite(todayIndex) || index > todayIndex;
      door.setAttribute("aria-label", `Preview ${formatAdventDate(date)}`);
      door.addEventListener("click", () => {
        reveal.querySelector("audio")?.pause();
        reveal.replaceChildren(
          el("h3", day.title || "A little surprise"),
          el("p", day.message || "A little surprise is waiting for you today.")
        );
        if (day.photoSrc) {
          const image = document.createElement("img");
          image.src = day.photoSrc;
          image.alt = day.title || "Advent calendar photo";
          reveal.append(image);
        } else if (day.videoSrc) {
          const video = document.createElement("video");
          video.src = day.videoSrc;
          video.controls = true;
          video.playsInline = true;
          video.preload = "metadata";
          reveal.append(video);
        }
        if (day.audioSrc && /^\/advent-audio\/[a-f0-9]{16}\.(webm|mp3|wav|ogg|m4a)$/.test(day.audioSrc)) {
          const track = adventTracks.find(item => item.src === day.audioSrc);
          reveal.append(el("p", track?.name || "Advent song", "advent-audio-name"));
          const player = document.createElement("audio");
          player.src = day.audioSrc;
          player.preload = "none";
          reveal.append(window.createCustomAudioPlayer(player, track?.name || "Advent song"));
        } else if (day.spotifyTrack?.id && /^[A-Za-z0-9]{22}$/.test(day.spotifyTrack.id)) {
          const player = document.createElement("iframe");
          player.src = `https://open.spotify.com/embed/track/${day.spotifyTrack.id}?utm_source=generator`;
          player.title = `Play ${day.spotifyTrack.title} on Spotify`;
          player.loading = "lazy";
          player.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
          player.referrerPolicy = "strict-origin-when-cross-origin";
          player.setAttribute("allowfullscreen", "");
          reveal.append(player);
        }
      });
      grid.append(door);
    });
    content.append(el("h2", "The Advent Calendar"), el("p", "Click an unlocked door to preview its surprise."), grid, reveal);
  } else if (mode === "envelope") {
    const envelope = el("div", "", "pv-env");
    envelope.append(el("span", "❄", "pv-seal"));
    content.append(envelope, el("p", "Visitors tap the red envelope. It shakes, opens, and the letter appears."));
  } else {
    const frame = el("div", "", "pv-letter-frame");
    const letter = el("article", "", "letter pv-letter-content");
    letter.style.animation = "none";
    const paper = el("div", "", "letter-paper");
    paper.append(window.createMemoryOrnament({ ...values, photos, voiceMessageSrc }));
    paper.append(el("p", "From the desk of", "from-desk"));
    paper.append(el("h2", "Santa Claus", "santa-name"));
    paper.append(el("p", `Dear ${values.recipientName || "friend"},`, "salutation"));

    const body = el("div", "", "letter-body");
    const paragraphs = [values.afterTitle || "Your opening line", ...(values.afterMessage || "Your letter").split(/\n\s*\n/)];
    for (const [index, text] of paragraphs.entries()) {
      const paragraph = el("p", text.trim());
      if (index === 0) paragraph.className = "lead";
      body.append(paragraph);
    }
    paper.append(body);

    const embeds = el("div", "", "letter-tiktoks");
    for (const [index, video] of letterVideos.entries()) {
      const wrapper = el("div", "", "letter-tiktok pv-tiktok");
      const move = el("button", "Move", "pv-tiktok-move");
      move.type = "button";
      move.setAttribute("aria-label", `Drag video ${index + 1} to reorder`);
      wireVideoReorder(move, wrapper, index);
      if (video.type === "tiktok" && /^\d{15,25}$/.test(video.id)) {
        const frame = document.createElement("iframe");
        frame.src = `https://www.tiktok.com/player/v1/${video.id}?controls=1`;
        frame.title = `TikTok video ${index + 1}`;
        frame.loading = "lazy";
        frame.referrerPolicy = "strict-origin-when-cross-origin";
        frame.allow = "encrypted-media; fullscreen; picture-in-picture";
        wrapper.append(move, frame);
      } else if (video.type === "upload" && /^\/videos\/[a-f0-9]{16}\.mp4$/.test(video.src)) {
        wrapper.append(move, window.createLetterVideoPlayer(video.src, video.name || `Uploaded video ${index + 1}`));
      } else {
        console.error("Skipping an invalid video in the letter preview.");
        continue;
      }
      embeds.append(wrapper);
    }
    paper.append(embeds);
    const giftCard = window.createGiftCardPreview(values.giftCardCode, values.giftCardPin);
    if (giftCard) paper.append(giftCard);
    if (values.buttonLabel && values.buttonUrl) paper.append(el("span", values.buttonLabel, "holiday-link"));

    const footer = el("div", "", "letter-foot");
    const signatureBlock = el("div");
    const signature = el("p", "", "signature");
    const signatureClosing = values.signatureClosing || "";
    const signatureName = values.signatureName || "";
    if (signatureClosing && signatureName) {
      signature.append(signatureClosing, document.createElement("br"), signatureName);
    } else {
      signature.textContent = signatureClosing || signatureName;
    }
    const stamp = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    stamp.setAttribute("class", "stamp");
    stamp.setAttribute("viewBox", "0 0 64 64");
    stamp.setAttribute("width", "64");
    stamp.setAttribute("height", "64");
    stamp.setAttribute("aria-hidden", "true");
    signatureBlock.append(signature, stamp);
    const santa = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    santa.setAttribute("class", "santa");
    santa.setAttribute("viewBox", "0 0 120 134");
    santa.setAttribute("width", "120");
    santa.setAttribute("height", "134");
    santa.setAttribute("aria-hidden", "true");
    footer.append(signatureBlock, santa);
    paper.append(footer);

    letter.append(paper);
    frame.append(letter);
    content.append(frame);

    const letterWidth = Math.min(LETTER_DESIGN_WIDTH, document.querySelector(".admin-shell").clientWidth);
    letter.style.width = `${letterWidth}px`;
    const displayScale = Math.min(1, frame.clientWidth / letterWidth);
    letter.style.left = `${(frame.clientWidth - letterWidth * displayScale) / 2}px`;
    letter.style.transform = `scale(${displayScale})`;

    const desiredExtraSpace = resizeDraft === null ? letterExtraSpace : resizeDraft;
    paper.style.setProperty("--letter-extra-space", `${desiredExtraSpace * (letterWidth / LETTER_DESIGN_WIDTH)}px`);
    if (resizeDraft !== null) {
      const handle = el("button", "Drag bottom");
      handle.type = "button";
      handle.className = "letter-resize-handle";
      handle.setAttribute("role", "slider");
      handle.setAttribute("aria-label", "Extra space below the letter");
      handle.setAttribute("aria-valuemin", "0");
      handle.setAttribute("aria-valuemax", "4000");
      handle.setAttribute("aria-valuenow", String(Math.round(resizeDraft)));
      paper.append(handle);
      wireLetterResize(handle, paper, displayScale, frame, letter);
    }
    frame.style.height = `${letter.offsetHeight * displayScale}px`;
    if ("ResizeObserver" in window) {
      letterPreviewObserver = new ResizeObserver(() => {
        frame.style.height = `${letter.offsetHeight * displayScale}px`;
      });
      letterPreviewObserver.observe(letter);
    }
    addPreviewPhotos(paper);
    return;
  }
  if (mode === "countdown") {
    const layer = el("div", "", "pv-photos");
    previewCard.append(layer);
    addPreviewPhotos(layer);
  }
}

/* ---------- photos: list, upload, drag ---------- */

function addPreviewPhotos(host) {
  for (const photo of photos) {
    if (photo.page !== mode) continue;
    const img = document.createElement("img");
    img.className = "snap";
    img.alt = "";
    img.src = photo.src;
    img.draggable = false;
    img.dataset.src = photo.src;
    stylePhoto(img, photo);
    img.classList.toggle("is-selected", photo.src === selectedPhoto);
    img.addEventListener("pointerdown", event => startDrag(event, photo, img, host));
    host.append(img);
  }
}

function stylePhoto(img, photo) {
  img.style.left = `${photo.x}%`;
  img.style.top = `${photo.y}%`;
  img.style.width = `${photo.w}%`;
  img.style.transform = `translate(-50%, -50%) rotate(${photo.rot}deg)`;
}

function startDrag(event, photo, img, host) {
  event.preventDefault();
  selectPhoto(photo.src);
  const rect = host.getBoundingClientRect();
  const start = { px: event.clientX, py: event.clientY, x: photo.x, y: photo.y };
  img.setPointerCapture(event.pointerId);
  img.classList.add("is-dragging");
  const move = e => {
    photo.x = Math.min(100, Math.max(0, start.x + ((e.clientX - start.px) / rect.width) * 100));
    photo.y = Math.min(100, Math.max(0, start.y + ((e.clientY - start.py) / rect.height) * 100));
    stylePhoto(img, photo);
  };
  const end = () => {
    img.classList.remove("is-dragging");
    img.removeEventListener("pointermove", move);
    img.removeEventListener("pointerup", end);
    img.removeEventListener("pointercancel", end);
    refreshDirty();
  };
  img.addEventListener("pointermove", move);
  img.addEventListener("pointerup", end);
  img.addEventListener("pointercancel", end);
}

function selectPhoto(src) {
  selectedPhoto = src;
  for (const node of document.querySelectorAll(".snap")) node.classList.toggle("is-selected", node.dataset.src === src);
  for (const row of photoList.children) row.classList.toggle("is-selected", row.dataset.src === src);
}

function setMode(next) {
  if (next !== "letter" && resizeDraft !== null) cancelLetterResize();
  mode = next;
  for (const tab of tabs) tab.setAttribute("aria-selected", String(tab.id === `tab-${next}`));
  letterPreviewTools.hidden = next !== "letter";
  renderPreview();
}

function renderPhotoList() {
  renderMemoryPhotoChoices();
  photoList.replaceChildren();
  for (const photo of photos) {
    const row = el("div", "", "photo-row");
    row.dataset.src = photo.src;
    row.classList.toggle("is-selected", photo.src === selectedPhoto);
    const thumbImg = document.createElement("img");
    thumbImg.alt = "";
    thumbImg.src = photo.src;

    const controls = el("div", "", "photo-controls");
    const where = document.createElement("select");
    where.setAttribute("aria-label", "Show this photo on");
    for (const [value, label] of [["countdown", "On the countdown page"], ["letter", "On the letter"], ["advent", "In the Advent calendar"]]) {
      const option = el("option", label);
      option.value = value;
      where.append(option);
    }
    where.value = photo.page;
    where.addEventListener("change", () => {
      photo.page = where.value;
      photo.x = 50;
      photo.y = 50;
      setMode(photo.page);
      refreshDirty();
    });

    const slider = (label, key, min, max) => {
      const wrap = document.createElement("label");
      const input = document.createElement("input");
      input.type = "range";
      input.min = min;
      input.max = max;
      input.value = photo[key];
      input.addEventListener("input", () => {
        photo[key] = Number(input.value);
        selectedPhoto = photo.src;
        renderPreview();
        refreshDirty();
      });
      wrap.append(el("span", label), input);
      return wrap;
    };

    controls.append(where, slider("Size", "w", 8, 70), slider("Tilt", "rot", -30, 30));
    const remove = el("button", "Remove", "ghost-button");
    remove.type = "button";
    remove.addEventListener("click", () => {
      photos = photos.filter(item => item !== photo);
      if (form.elements.namedItem("memoryPhotoSrc").value === photo.src) {
        form.elements.namedItem("memoryPhotoSrc").value = "";
      }
      for (const day of adventCalendar) {
        if (day.photoSrc === photo.src) day.photoSrc = "";
      }
      renderPhotoList();
      renderAdventFields();
      renderPreview();
      refreshDirty();
    });
    row.append(thumbImg, controls, remove);
    row.addEventListener("click", () => selectPhoto(photo.src));
    photoList.append(row);
  }
}

function renderAdventTrackLibrary() {
  adventTrackLibrary.replaceChildren();
  if (!adventTracks.length) {
    adventTrackLibrary.append(el("p", "No music files uploaded yet.", "field-hint"));
    return;
  }
  for (const track of adventTracks) {
    const row = el("div", "", "advent-track-row");
    row.append(el("span", track.name, "advent-track-name"));
    const remove = el("button", "Remove", "ghost-button");
    remove.type = "button";
    remove.setAttribute("aria-label", `Remove ${track.name}`);
    remove.addEventListener("click", () => {
      adventTracks = adventTracks.filter(item => item !== track);
      for (const day of adventCalendar) {
        if (day.audioSrc === track.src) day.audioSrc = "";
      }
      renderAdventTrackLibrary();
      renderAdventFields();
      renderPreview();
      refreshDirty();
      adventAudioInput.focus();
    });
    row.append(remove);
    adventTrackLibrary.append(row);
  }
}

function renderMemoryPhotoChoices() {
  const selected = memoryPhotoSelect.value;
  memoryPhotoSelect.replaceChildren();
  const none = el("option", "No photo");
  none.value = "";
  memoryPhotoSelect.append(none);
  photos.forEach(photo => {
    const option = el("option", photo.name || "Previously uploaded photo");
    option.value = photo.src;
    memoryPhotoSelect.append(option);
  });
  memoryPhotoSelect.value = photos.some(photo => photo.src === selected) ? selected : "";
}

function setMemoryAudioPreview(src) {
  memoryAudioPreview.pause();
  if (src) {
    memoryAudioPreview.src = src;
    memoryAudioPreview.hidden = false;
    removeMemoryAudioButton.hidden = false;
  } else {
    memoryAudioPreview.removeAttribute("src");
    memoryAudioPreview.load();
    memoryAudioPreview.hidden = true;
    removeMemoryAudioButton.hidden = true;
  }
}

function setMemoryAudioStatus(message, isError = false) {
  memoryAudioStatus.textContent = message;
  memoryAudioStatus.classList.toggle("is-error", isError);
}

async function uploadMemoryAudio(blob) {
  if (blob.size > 3 * 1024 * 1024) throw new Error("That recording is too large. Keep it under 3 MB.");
  setMemoryAudioStatus("Uploading voice message…");
  memoryAudioInput.disabled = true;
  recordMemoryButton.disabled = true;
  try {
    const response = await fetch("/api/memory-audio", {
      method: "POST",
      headers: blob.type ? { "Content-Type": blob.type } : {},
      body: blob
    });
    if (response.status === 401) throw new Error("Your sign-in expired. Refresh the page and sign in again.");
    if (!response.ok) throw new Error((await response.text()) || "Could not upload the voice message.");
    const result = await response.json();
    if (typeof result.src !== "string" || !/^\/memory-audio\/[a-f0-9]{16}\.(webm|mp3|wav|ogg|m4a)$/.test(result.src)) {
      throw new Error("The server returned an invalid voice-message file.");
    }
    voiceMessageSrc = result.src;
    setMemoryAudioPreview(voiceMessageSrc);
    setMemoryAudioStatus("Voice message added. Save changes to publish it.");
    renderPreview();
    refreshDirty();
  } finally {
    memoryAudioInput.disabled = false;
    recordMemoryButton.disabled = false;
  }
}

function stopMemoryRecording() {
  if (memoryRecordingTimeout) window.clearTimeout(memoryRecordingTimeout);
  memoryRecordingTimeout = 0;
  if (memoryRecorder && memoryRecorder.state !== "inactive") memoryRecorder.stop();
}

async function startMemoryRecording() {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
    setMemoryAudioStatus("Recording is not available in this browser. Upload an audio file instead.", true);
    return;
  }
  try {
    memoryRecordingStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"]
      .find(type => MediaRecorder.isTypeSupported?.(type));
    memoryRecorder = mimeType
      ? new MediaRecorder(memoryRecordingStream, { mimeType })
      : new MediaRecorder(memoryRecordingStream);
    memoryAudioChunks = [];
    memoryRecorder.addEventListener("dataavailable", event => {
      if (event.data.size) memoryAudioChunks.push(event.data);
    });
    memoryRecorder.addEventListener("error", () => {
      if (memoryRecordingTimeout) window.clearTimeout(memoryRecordingTimeout);
      memoryRecordingTimeout = 0;
      memoryRecordingStream?.getTracks().forEach(track => track.stop());
      memoryRecordingStream = null;
      memoryAudioInput.disabled = false;
      recordMemoryButton.hidden = false;
      stopMemoryRecordingButton.hidden = true;
      setMemoryAudioStatus("The recording stopped unexpectedly. Try again or upload an audio file.", true);
    }, { once: true });
    memoryRecorder.addEventListener("stop", async () => {
      memoryRecordingStream?.getTracks().forEach(track => track.stop());
      memoryRecordingStream = null;
      memoryAudioInput.disabled = false;
      recordMemoryButton.hidden = false;
      stopMemoryRecordingButton.hidden = true;
      const recording = new Blob(memoryAudioChunks, { type: memoryRecorder.mimeType });
      memoryAudioChunks = [];
      if (!recording.size) {
        memoryAudioInput.disabled = false;
        setMemoryAudioStatus("No audio was recorded. Try again.", true);
        return;
      }
      try {
        await uploadMemoryAudio(recording);
      } catch (error) {
        setMemoryAudioStatus(error.message || "Could not upload the voice message.", true);
      }
    }, { once: true });
    memoryRecorder.start(250);
    recordMemoryButton.hidden = true;
    stopMemoryRecordingButton.hidden = false;
    memoryAudioInput.disabled = true;
    setMemoryAudioStatus("Recording. Stop when you’re finished; recordings stop after 30 seconds.");
    memoryRecordingTimeout = window.setTimeout(stopMemoryRecording, 30000);
  } catch (error) {
    memoryRecordingStream?.getTracks().forEach(track => track.stop());
    memoryRecordingStream = null;
    setMemoryAudioStatus(error.name === "NotAllowedError"
      ? "Microphone permission was denied. Allow it or upload an audio file."
      : "Could not start recording. Try again or upload an audio file.", true);
  }
}

function moveLetterVideo(from, to) {
  if (from < 0 || from >= letterVideos.length || to < 0 || to >= letterVideos.length || from === to) return;
  const [video] = letterVideos.splice(from, 1);
  letterVideos.splice(to, 0, video);
  renderVideoList();
  renderPreview();
  refreshDirty();
}

function renderVideoList() {
  videoList.replaceChildren();
  letterVideos.forEach((video, index) => {
    const row = el("div", "", "tiktok-row");
    row.draggable = true;
    row.dataset.index = String(index);
    const label = el("span", video.type === "upload" ? video.name || "Uploaded video" : `TikTok video ${index + 1}`, "tiktok-row-label");
    label.title = "Drag to change the order in the letter";

    const moveUp = el("button", "Up", "ghost-button");
    moveUp.type = "button";
    moveUp.disabled = index === 0;
    moveUp.setAttribute("aria-label", `Move video ${index + 1} up`);
    moveUp.addEventListener("click", () => moveLetterVideo(index, index - 1));

    const moveDown = el("button", "Down", "ghost-button");
    moveDown.type = "button";
    moveDown.disabled = index === letterVideos.length - 1;
    moveDown.setAttribute("aria-label", `Move video ${index + 1} down`);
    moveDown.addEventListener("click", () => moveLetterVideo(index, index + 1));

    const remove = el("button", "Remove", "ghost-button");
    remove.type = "button";
    remove.addEventListener("click", () => {
      letterVideos = letterVideos.filter((_, itemIndex) => itemIndex !== index);
      renderVideoList();
      renderPreview();
      refreshDirty();
      videoStatus.textContent = "Video removed. Save changes to publish.";
    });

    row.addEventListener("dragstart", event => {
      event.dataTransfer.setData("text/plain", String(index));
      event.dataTransfer.effectAllowed = "move";
    });
    row.addEventListener("dragover", event => event.preventDefault());
    row.addEventListener("drop", event => {
      event.preventDefault();
      const from = Number(event.dataTransfer.getData("text/plain"));
      if (Number.isInteger(from)) moveLetterVideo(from, index);
    });
    row.append(label, moveUp, moveDown, remove);
    videoList.append(row);
  });
}

addTikTokButton.addEventListener("click", () => {
  const id = tikTokVideoId(tiktokUrl.value.trim());
  if (!id) {
    videoStatus.textContent = "Use a public TikTok link like https://www.tiktok.com/@name/video/1234567890123456789.";
    return;
  }
  if (letterVideos.some(video => video.type === "tiktok" && video.id === id)) {
    videoStatus.textContent = "That video is already in the letter.";
    return;
  }
  if (letterVideos.length >= 12) {
    videoStatus.textContent = "You can add up to 12 videos in the letter.";
    return;
  }
  letterVideos.push({ type: "tiktok", id });
  tiktokUrl.value = "";
  videoStatus.textContent = "Video added. Save changes to publish it.";
  renderVideoList();
  setMode("letter");
  refreshDirty();
});

videoInput.addEventListener("change", async () => {
  const chosen = [...videoInput.files];
  videoInput.value = "";
  for (const file of chosen) {
    if (letterVideos.length >= 12) {
      videoStatus.textContent = "You can add up to 12 videos in the letter.";
      break;
    }
    if (!file.name.toLowerCase().endsWith(".mp4") || file.size > 25 * 1024 * 1024) {
      videoStatus.textContent = file.size > 25 * 1024 * 1024
        ? `${file.name} is too big. Videos must be 25 MB or smaller.`
        : `${file.name} is not an MP4 file.`;
      continue;
    }
    try {
      videoStatus.textContent = `Uploading ${file.name}…`;
      const response = await fetch("/api/videos", { method: "POST", body: file });
      if (response.status === 401) throw new Error("Your sign-in expired. Refresh the page and sign in again.");
      if (!response.ok) throw new Error((await response.text()) || "Couldn't upload that video.");
      const { src } = await response.json();
      letterVideos.push({ type: "upload", src, name: file.name });
      renderVideoList();
      setMode("letter");
      refreshDirty();
      videoStatus.textContent = "Video added. Save changes to publish it.";
    } catch (error) {
      videoStatus.textContent = error.message || "Couldn't upload that video.";
    }
  }
});

tiktokUrl.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    addTikTokButton.click();
  }
});

function cancelLetterResize() {
  resizeDraft = null;
  resizeLetterActions.hidden = true;
  resizeLetterButton.hidden = false;
  resizeLetterStatus.textContent = "";
  renderPreview();
}

resizeLetterButton.addEventListener("click", () => {
  const paper = content.querySelector(".letter-paper");
  if (!paper) return;
  resizeDraft = letterExtraSpace;
  letterExtraRange.value = String(resizeDraft);
  letterExtraOutput.value = `${resizeDraft} px`;
  letterExtraOutput.textContent = `${resizeDraft} px`;
  resizeLetterButton.hidden = true;
  resizeLetterActions.hidden = false;
  resizeLetterStatus.textContent = "Drag the gold handle on the letter or use this slider to add space.";
  renderPreview();
  letterExtraRange.focus();
});

letterExtraRange.addEventListener("input", () => {
  const paper = content.querySelector(".letter-paper");
  const frame = content.querySelector(".pv-letter-frame");
  const letter = content.querySelector(".pv-letter-content");
  if (paper && frame && letter) {
    const displayScale = letter.offsetWidth ? letter.getBoundingClientRect().width / letter.offsetWidth : 1;
    updateResizeDraft(Number(letterExtraRange.value), paper, content.querySelector(".letter-resize-handle"), frame, letter, displayScale);
  }
});

confirmLetterSizeButton.addEventListener("click", () => {
  if (resizeDraft === null) return;
  letterExtraSpace = Math.round(resizeDraft);
  resizeDraft = null;
  resizeLetterActions.hidden = true;
  resizeLetterButton.hidden = false;
  resizeLetterStatus.textContent = "Size confirmed. Save changes to publish it.";
  renderPreview();
  refreshDirty();
});

cancelLetterSizeButton.addEventListener("click", cancelLetterResize);

async function shrink(file) {
  if (file.type === "image/gif") return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const type = file.type === "image/png" || file.type === "image/webp" ? "image/png" : "image/jpeg";
  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error())), type, 0.86));
}

async function uploadPhotoAsset(file, page) {
  if (photos.length >= 33) throw new Error("That's the most photos (33). Remove one to add another.");
  const body = await shrink(file);
  const response = await fetch("/api/photos", {
    method: "POST",
    headers: { "X-Original-Filename": encodeURIComponent(file.name) },
    body
  });
  if (response.status === 401) throw new Error("Your sign-in expired. Refresh the page and sign in again.");
  if (!response.ok) throw new Error((await response.text()) || "Couldn't upload that photo.");
  const { src, name } = await response.json();
  const offset = (photos.length * 6) % 24;
  photos.push({ src, name: name || file.name, page, x: 40 + offset, y: 40 + offset, w: 25, rot: 0 });
  selectedPhoto = src;
  return src;
}

photoInput.addEventListener("change", async () => {
  const chosen = [...photoInput.files];
  photoInput.value = "";
  for (const file of chosen) {
    try {
      setStatus("Uploading photo…");
      const page = mode === "letter" || mode === "advent" ? mode : "countdown";
      await uploadPhotoAsset(file, page);
      renderPhotoList();
      renderAdventFields();
      if (page !== mode) setMode(page);
      setStatus("Photo added. Drag it where you want it, then save.", "dirty");
    } catch (error) {
      setStatus(error.message || "Couldn't upload that photo.", "error");
    }
  }
});

adventAudioInput.addEventListener("change", async () => {
  const chosen = [...adventAudioInput.files];
  adventAudioInput.value = "";
  for (const file of chosen) {
    try {
      if (adventTracks.length >= 21) {
        throw new Error("You can upload up to 21 music files. Remove one to add another.");
      }
      if (file.size > 25 * 1024 * 1024) {
        throw new Error(`${file.name} is too big. Music files must be 25 MB or smaller.`);
      }
      setStatus(`Uploading ${file.name}…`);
      const response = await fetch("/api/advent-audio", {
        method: "POST",
        headers: { "X-Original-Filename": encodeURIComponent(file.name) },
        body: file
      });
      if (response.status === 401) throw new Error("Your sign-in expired. Refresh the page and sign in again.");
      if (!response.ok) throw new Error((await response.text()) || `Couldn't upload ${file.name}.`);
      const track = await response.json();
      adventTracks.push({ src: track.src, name: track.name || file.name });
      renderAdventTrackLibrary();
      renderAdventFields();
      refreshDirty();
      setStatus(`${file.name} added. Choose it on an Advent door, then save.`, "dirty");
    } catch (error) {
      setStatus(error.message || `Couldn't upload ${file.name}.`, "error");
    }
  }
});

fillAdventNotesButton.addEventListener("click", () => {
  let updatedDays = 0;
  adventCalendar = adventCalendar.map((day, index) => {
    const preset = PREMADE_BEST_FRIEND_NOTES[index];
    if (!preset) return day;
    const title = day.title.trim() ? day.title : preset.title;
    const message = day.message.trim() ? day.message : preset.message;
    if (title !== day.title || message !== day.message) updatedDays += 1;
    return { ...day, title, message };
  });

  renderAdventFields();
  renderPreview();
  refreshDirty();
  adventPresetStatus.textContent = updatedDays
    ? `Added notes to ${updatedDays} door${updatedDays === 1 ? "" : "s"}. Edit any wording before saving.`
    : "Every door already has a title and note, so I left your text unchanged.";
  adventPresetStatus.hidden = false;
});

adventDaysContainer.addEventListener("change", async event => {
  const target = event.target;
  const index = Number(target.dataset.adventPhotoIndex || target.dataset.adventVideoIndex);
  if (!Number.isInteger(index) || index < 0 || index >= adventCalendar.length || !target.files?.[0]) return;
  const file = target.files[0];
  target.value = "";
  const day = adventCalendar[index];
  try {
    if (target.dataset.adventPhotoIndex !== undefined) {
      setStatus(`Uploading photo for ${formatAdventDate(adventDate(form.elements.namedItem("adventStartDate").value, index))}…`);
      day.photoSrc = await uploadPhotoAsset(file, "advent");
      day.videoSrc = "";
      renderPhotoList();
      renderAdventFields();
      adventDaysContainer.querySelector(`[data-advent-photo-index="${index}"]`).focus();
      setStatus("Photo added to the Advent door. Save changes to publish it.", "dirty");
    } else {
      if (!file.name.toLowerCase().endsWith(".mp4") || file.size > 25 * 1024 * 1024) {
        throw new Error(file.size > 25 * 1024 * 1024
          ? `${file.name} is too big. Videos must be 25 MB or smaller.`
          : `${file.name} is not an MP4 file.`);
      }
      setStatus(`Uploading video for ${formatAdventDate(adventDate(form.elements.namedItem("adventStartDate").value, index))}…`);
      const response = await fetch("/api/videos", { method: "POST", body: file });
      if (response.status === 401) throw new Error("Your sign-in expired. Refresh the page and sign in again.");
      if (!response.ok) throw new Error((await response.text()) || "Couldn't upload that video.");
      const { src } = await response.json();
      day.videoSrc = src;
      day.photoSrc = "";
      renderAdventFields();
      adventDaysContainer.querySelector(`[data-advent-video-index="${index}"]`).focus();
      setStatus("Video added to the Advent door. Save changes to publish it.", "dirty");
    }
    renderPreview();
  } catch (error) {
    setStatus(error.message || "Couldn't upload Advent media.", "error");
  }
});

for (const tab of tabs) {
  tab.addEventListener("click", () => setMode(tab.id.replace("tab-", "")));
}

window.addEventListener("resize", () => {
  if (mode === "letter" || mode === "advent") renderPreview();
});

form.elements.namedItem("adventStartDate").addEventListener("input", renderAdventFields);

form.addEventListener("input", () => {
  updateCounters();
  renderPreview();
  refreshDirty();
});

/* ---------- load ---------- */

fetch("/api/settings", { cache: "no-store" })
  .then(response => {
    if (!response.ok) throw new Error("Could not load your settings. Refresh and try again.");
    return response.json();
  })
  .then(settings => {
    photos = Array.isArray(settings.photos) ? settings.photos : [];
    adventTracks = normalizeAdventTracks(settings.adventTracks);
    adventCalendar = normalizeAdventCalendar(settings.adventCalendar);
    renderMemoryPhotoChoices();
    voiceMessageSrc = typeof settings.voiceMessageSrc === "string" &&
      /^\/memory-audio\/[a-f0-9]{16}\.(webm|mp3|wav|ogg|m4a)$/.test(settings.voiceMessageSrc)
      ? settings.voiceMessageSrc
      : "";
    setMemoryAudioPreview(voiceMessageSrc);
    letterVideos = Array.isArray(settings.letterVideos)
      ? settings.letterVideos.filter(video => video && (
        (video.type === "tiktok" && typeof video.id === "string" && /^\d{15,25}$/.test(video.id)) ||
        (video.type === "upload" && typeof video.src === "string" && /^\/videos\/[a-f0-9]{16}\.mp4$/.test(video.src))
      )).slice(0, 12)
      : (Array.isArray(settings.tiktoks) ? settings.tiktoks.filter(id => typeof id === "string" && /^\d{15,25}$/.test(id)).slice(0, 12).map(id => ({ type: "tiktok", id })) : []);
    letterExtraSpace = Number.isInteger(settings.letterExtraSpace) && settings.letterExtraSpace >= 0 && settings.letterExtraSpace <= 4000
      ? settings.letterExtraSpace
      : 0;
    setFormValues(settings);
    renderAdventFields();
    renderAdventTrackLibrary();
    renderPhotoList();
    renderVideoList();
    savedSnapshot = snapshot();
    loaded = true;
    fillAdventNotesButton.disabled = false;
  })
  .catch(error => {
    setStatus(error.message, "error");
    saveButton.disabled = true;
    resetButton.disabled = true;
  });

resetButton.addEventListener("click", async () => {
  try {
    const response = await fetch("/api/settings/defaults", { cache: "no-store" });
    if (!response.ok) throw new Error();
    const defaults = await response.json();
    delete defaults.targetDate; // keep the owner's date, time and video
    delete defaults.targetTime;
    delete defaults.backgroundVideo;
    delete defaults.adventStartDate;
    delete defaults.adventCalendar;
    setFormValues(defaults);
    refreshDirty();
    setStatus("Suggested wording restored. Save to publish it.", "dirty");
  } catch {
    setStatus("Couldn’t load the suggested wording. Try again.", "error");
  }
});

memoryAudioInput.addEventListener("change", async () => {
  const file = memoryAudioInput.files[0];
  memoryAudioInput.value = "";
  if (!file) return;
  try {
    await uploadMemoryAudio(file);
  } catch (error) {
    setMemoryAudioStatus(error.message || "Could not upload the voice message.", true);
  }
});

recordMemoryButton.addEventListener("click", startMemoryRecording);
stopMemoryRecordingButton.addEventListener("click", stopMemoryRecording);
removeMemoryAudioButton.addEventListener("click", () => {
  voiceMessageSrc = "";
  setMemoryAudioPreview("");
  setMemoryAudioStatus("Voice message removed. Save changes to publish it.");
  renderPreview();
  refreshDirty();
});

/* ---------- save ---------- */

async function save() {
  if (!form.reportValidity()) return;
  setStatus("");
  saveButton.disabled = true;
  saveButton.textContent = "Saving…";
  try {
    const response = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...currentValues(), photos, letterVideos, adventTracks, adventCalendar, letterExtraSpace, voiceMessageSrc })
    });
    if (response.status === 401) throw new Error("Your sign-in expired. Refresh the page and sign in again.");
    if (!response.ok) throw new Error((await response.text()) || `Save failed (${response.status}).`);
    const saved = await response.json();
    photos = saved.photos || [];
    letterVideos = saved.letterVideos || [];
    adventTracks = normalizeAdventTracks(saved.adventTracks);
    adventCalendar = normalizeAdventCalendar(saved.adventCalendar);
    letterExtraSpace = saved.letterExtraSpace || 0;
    voiceMessageSrc = saved.voiceMessageSrc || "";
    setMemoryAudioPreview(voiceMessageSrc);
    setFormValues(saved);
    renderAdventFields();
    renderAdventTrackLibrary();
    renderPhotoList();
    renderVideoList();
    savedSnapshot = snapshot();
    setStatus("Saved. Your changes are live for everyone.");
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Save changes";
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  save();
});

document.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
    event.preventDefault();
    if (!saveButton.disabled) save();
  }
});

window.addEventListener("beforeunload", event => {
  if (isDirty()) {
    event.preventDefault();
    event.returnValue = "";
  }
});
