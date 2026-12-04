const form = document.querySelector("#settings-form");
const statusMessage = document.querySelector("#save-status");
const saveButton = form.querySelector('button[type="submit"]');
const resetButton = document.querySelector("#reset-button");
const content = document.querySelector("#pv-content");
const thumb = document.querySelector("#pv-thumb");
const tabs = [...document.querySelectorAll(".preview-tab")];
const LETTER_DESIGN_WIDTH = 620;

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

const snapshot = () => JSON.stringify({ values: currentValues(), photos, letterVideos, letterExtraSpace, voiceMessageSrc });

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
    for (const [value, label] of [["countdown", "On the countdown page"], ["letter", "On the letter"]]) {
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
      renderPhotoList();
      renderPreview();
      refreshDirty();
    });
    row.append(thumbImg, controls, remove);
    row.addEventListener("click", () => selectPhoto(photo.src));
    photoList.append(row);
  }
}

function renderMemoryPhotoChoices() {
  const selected = memoryPhotoSelect.value;
  memoryPhotoSelect.replaceChildren();
  const none = el("option", "No photo");
  none.value = "";
  memoryPhotoSelect.append(none);
  photos.forEach((photo, index) => {
    const option = el("option", `Photo ${index + 1}`);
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

photoInput.addEventListener("change", async () => {
  const chosen = [...photoInput.files];
  photoInput.value = "";
  for (const file of chosen) {
    if (photos.length >= 12) {
      setStatus("That's the most photos (12). Remove one to add another.", "error");
      break;
    }
    try {
      setStatus("Uploading photo…");
      const body = await shrink(file);
      const response = await fetch("/api/photos", { method: "POST", body });
      if (response.status === 401) throw new Error("Your sign-in expired. Refresh the page and sign in again.");
      if (!response.ok) throw new Error((await response.text()) || "Couldn't upload that photo.");
      const { src } = await response.json();
      const offset = (photos.length * 6) % 24;
      photos.push({ src, page: mode === "letter" ? "letter" : "countdown", x: 40 + offset, y: 40 + offset, w: 25, rot: 0 });
      selectedPhoto = src;
      if (mode === "envelope") mode = "countdown";
      setMode(photos[photos.length - 1].page);
      renderPhotoList();
      setStatus("Photo added. Drag it where you want it, then save.", "dirty");
    } catch (error) {
      setStatus(error.message || "Couldn't upload that photo.", "error");
    }
  }
});

for (const tab of tabs) {
  tab.addEventListener("click", () => setMode(tab.id.replace("tab-", "")));
}

window.addEventListener("resize", () => {
  if (mode === "letter") renderPreview();
});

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
    renderPhotoList();
    renderVideoList();
    savedSnapshot = snapshot();
    loaded = true;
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
      body: JSON.stringify({ ...currentValues(), photos, letterVideos, letterExtraSpace, voiceMessageSrc })
    });
    if (response.status === 401) throw new Error("Your sign-in expired. Refresh the page and sign in again.");
    if (!response.ok) throw new Error((await response.text()) || `Save failed (${response.status}).`);
    const saved = await response.json();
    photos = saved.photos || [];
    letterVideos = saved.letterVideos || [];
    letterExtraSpace = saved.letterExtraSpace || 0;
    voiceMessageSrc = saved.voiceMessageSrc || "";
    setMemoryAudioPreview(voiceMessageSrc);
    setFormValues(saved);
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
