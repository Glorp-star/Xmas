const form = document.querySelector("#settings-form");
const statusMessage = document.querySelector("#save-status");
const saveButton = form.querySelector('button[type="submit"]');
const resetButton = document.querySelector("#reset-button");
const content = document.querySelector("#pv-content");
const thumb = document.querySelector("#pv-thumb");
const tabs = [...document.querySelectorAll(".preview-tab")];

const photoList = document.querySelector("#photo-list");
const photoInput = document.querySelector("#photo-input");
const previewCard = document.querySelector("#preview-card");

let photos = [];
let selectedPhoto = "";
let savedSnapshot = "";
let loaded = false;
let mode = "countdown";
let ticker = 0;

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

const snapshot = () => JSON.stringify({ values: currentValues(), photos });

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

function renderPreview() {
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
    const letter = el("div", "", "pv-letter");
    const paper = el("div", "", "pv-paper");
    paper.append(el("p", "From the desk of", "pv-from"), el("h3", "Santa Claus", "pv-santa"));
    paper.append(el("p", `Dear ${values.recipientName || "friend"},`, "pv-dear"));
    paper.append(el("p", values.afterTitle || "Your opening line", "pv-lead"));
    for (const part of (values.afterMessage || "Your letter").split(/\n\s*\n/)) paper.append(el("p", part));
    if (values.buttonLabel && values.buttonUrl) paper.append(el("span", values.buttonLabel, "pv-btn"));
    paper.append(el("p", "Love, Santa Claus", "pv-sign"));
    letter.append(paper);
    content.append(letter);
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
  mode = next;
  for (const tab of tabs) tab.setAttribute("aria-selected", String(tab.id === `tab-${next}`));
  renderPreview();
}

function renderPhotoList() {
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
    setFormValues(settings);
    renderPhotoList();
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
      body: JSON.stringify({ ...currentValues(), photos })
    });
    if (response.status === 401) throw new Error("Your sign-in expired. Refresh the page and sign in again.");
    if (!response.ok) throw new Error((await response.text()) || `Save failed (${response.status}).`);
    const saved = await response.json();
    photos = saved.photos || [];
    setFormValues(saved);
    renderPhotoList();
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
