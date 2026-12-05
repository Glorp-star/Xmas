const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { Readable } = require("node:stream");

const port = Number(process.env.PORT) || 3000;
const publicDirectory = __dirname;
const musicDirectory = path.join(publicDirectory, "media", "music");
const dataDirectory = process.env.DATA_DIR || path.join(__dirname, "data");
const mongoUri = process.env.MONGODB_URI || "";
const settingsFile = path.join(dataDirectory, "site-settings.json");
const photoDirectory = path.join(dataDirectory, "photos");
const videoDirectory = path.join(dataDirectory, "videos");
const memoryAudioDirectory = path.join(dataDirectory, "memory-audio");
const DEFAULT_MEMORY_NOTE = "A little memory is waiting inside.";
const DEFAULT_SIGNATURE_CLOSING = "Love,";
const DEFAULT_SIGNATURE_NAME = "Santa Claus";
const TEXT_DEFAULTS = {
  memoryNote: DEFAULT_MEMORY_NOTE,
  signatureClosing: DEFAULT_SIGNATURE_CLOSING,
  signatureName: DEFAULT_SIGNATURE_NAME
};

const TEXT_LIMITS = {
  countdownTitle: 160,
  countdownNote: 160,
  afterTitle: 160,
  afterMessage: 30000,
  buttonLabel: 160,
  buttonUrl: 500,
  recipientName: 60,
  backgroundVideo: 200,
  giftCardCode: 120,
  giftCardPin: 32,
  memoryNote: 500,
  signatureClosing: 100,
  signatureName: 100
};

const MAX_PHOTOS = 33;
const MAX_VIDEOS = 12;
const ADVENT_DAYS = 21;
const MAX_ADVENT_TITLE_LENGTH = 100;
const MAX_ADVENT_MESSAGE_LENGTH = 1200;
const MAX_LETTER_EXTRA_SPACE = 4000;
const SPOTIFY_TRACK_ID = /^[A-Za-z0-9]{22}$/;
const AUDIUS_TRACK_ID = /^[A-Za-z0-9]{1,32}$/;
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_UPLOAD_BYTES = 25 * 1024 * 1024;
const MAX_MEMORY_AUDIO_BYTES = 3 * 1024 * 1024;
const PHOTO_NAME = /^[a-f0-9]{16}\.(jpg|png|webp|gif)$/;
const PHOTO_TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
const VIDEO_NAME = /^[a-f0-9]{16}\.mp4$/;
const MEMORY_AUDIO_NAME = /^[a-f0-9]{16}\.(webm|mp3|wav|ogg|m4a)$/;
const MEMORY_AUDIO_TYPES = { webm: "audio/webm", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4" };

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' data: https://i.ytimg.com; media-src 'self'; " +
    "script-src 'self' https://www.youtube.com; style-src 'self'; " +
    "frame-src https://www.youtube-nocookie.com https://www.youtube.com https://www.tiktok.com https://open.spotify.com; " +
    "base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
};

const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#122638"/><path d="M32 10l17 24H39l12 14H13l12-14H15z" fill="#43806A"/><rect x="29" y="48" width="6" height="8" fill="#B4774D"/><circle cx="32" cy="9" r="4" fill="#F1C979"/></svg>`;

class SettingsValidationError extends Error {}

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

function nextChristmas() {
  const now = new Date();
  const year = now.getFullYear() + (now >= new Date(now.getFullYear(), 11, 25) ? 1 : 0);
  return `${year}-12-25`;
}

function addDays(value, days) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function defaultAdventCalendar() {
  return Array.from({ length: ADVENT_DAYS }, () => ({
    title: "",
    message: "",
    photoSrc: "",
    videoSrc: "",
    spotifyTrack: null,
    audiusTrack: null
  }));
}

function defaultSettings() {
  const targetDate = nextChristmas();
  return {
    targetDate,
    targetTime: "00:00",
    adventStartDate: addDays(targetDate, -ADVENT_DAYS),
    adventCalendar: defaultAdventCalendar(),
    countdownTitle: "The night is getting brighter.",
    countdownNote: "A little holiday magic is on its way.",
    afterTitle: "Merry Christmas, and thank you for your lovely letter!",
    recipientName: "friend",
    backgroundVideo: "",
    afterMessage: "I have been watching from the workshop, and I could not be prouder of the kindness you showed this year.\n\nThe elves tell me you were helpful, thoughtful and brave. Keep it up, and leave a cookie out for the reindeer.\n\nWishing you a day filled with warmth, wonder, and the people you love.",
    buttonLabel: "",
    buttonUrl: "",
    giftCardCode: "",
    giftCardPin: "",
    memoryNote: DEFAULT_MEMORY_NOTE,
    signatureClosing: DEFAULT_SIGNATURE_CLOSING,
    signatureName: DEFAULT_SIGNATURE_NAME,
    memoryPhotoSrc: "",
    voiceMessageSrc: "",
    letterVideos: [],
    letterExtraSpace: 0,
    photos: []
  };
}

class AudiusServiceError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function cleanAudiusText(value, fallback = "") {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 200) || fallback
    : fallback;
}

async function searchAudiusTracks(query) {
  const url = new URL("https://api.audius.co/v1/tracks/search");
  url.searchParams.set("query", query);
  url.searchParams.set("limit", "8");
  url.searchParams.set("sort_method", "popular");
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (response.status === 429) {
    throw new AudiusServiceError(503, "Audius is limiting searches right now. Wait a moment and try again.");
  }
  if (!response.ok) {
    throw new AudiusServiceError(502, "Audius couldn't return search results. Try again in a moment.");
  }

  const result = await response.json();
  const items = Array.isArray(result.data) ? result.data : [];
  return items
    .filter(track => {
      const id = typeof track?.id === "string"
        ? track.id
        : Number.isSafeInteger(track?.id) ? String(track.id) : "";
      return AUDIUS_TRACK_ID.test(id) && track.is_streamable === true &&
        track.is_available !== false && track.access?.stream !== false;
    })
    .map(track => ({
      id: String(track.id),
      title: cleanAudiusText(track.title),
      artist: cleanAudiusText(track.user?.name || track.user?.handle, "Audius artist"),
      duration: Number.isFinite(track.duration) && track.duration > 0 ? Math.round(track.duration) : 0
    }))
    .filter(track => track.title);
}

/* ---------- storage: MongoDB when MONGODB_URI is set, otherwise files in ./data ---------- */

let dbPromise = null;
let videoBucketPromise = null;
function getDb() {
  if (!dbPromise) {
    const { MongoClient } = require("mongodb");
    const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 8000 });
    dbPromise = client.connect()
      .then(connected => connected.db(process.env.MONGODB_DB || "christmas-room"))
      .catch(error => {
        dbPromise = null; // try again on the next request
        throw error;
      });
  }
  return dbPromise;
}

function getVideoBucket() {
  if (!videoBucketPromise) {
    videoBucketPromise = getDb()
      .then(db => {
        const { GridFSBucket } = require("mongodb");
        return new GridFSBucket(db, { bucketName: "videos" });
      })
      .catch(error => {
        videoBucketPromise = null;
        throw error;
      });
  }
  return videoBucketPromise;
}

function fixSaved(saved) {
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
    throw new Error("Saved site settings must be a JSON object.");
  }
  // The old built-in YouTube default is replaced by the bundled cabin video.
  if (saved.backgroundVideo === "https://www.youtube.com/watch?v=kfW-5iTuDnc") saved.backgroundVideo = "";
  const settings = { ...defaultSettings(), ...saved };
  if (!Array.isArray(saved.letterVideos)) {
    settings.letterVideos = Array.isArray(saved.tiktoks)
      ? saved.tiktoks.filter(id => typeof id === "string" && /^\d{15,25}$/.test(id)).slice(0, MAX_VIDEOS).map(id => ({ type: "tiktok", id }))
      : [];
  }
  delete settings.tiktoks;
  return settings;
}

function readSettingsFile() {
  try {
    return fixSaved(JSON.parse(fs.readFileSync(settingsFile, "utf8")));
  } catch (error) {
    if (error.code === "ENOENT") return defaultSettings();
    // A damaged file should never take the public page down.
    console.error("Could not read site settings, using defaults:", error.message);
    return defaultSettings();
  }
}

async function readSettings() {
  if (!mongoUri) return readSettingsFile();
  const db = await getDb();
  const saved = await db.collection("settings").findOne({ _id: "site" });
  if (!saved) return defaultSettings();
  const { _id, ...rest } = saved;
  return fixSaved(rest);
}

async function writeSettings(settings) {
  if (mongoUri) {
    const db = await getDb();
    await db.collection("settings").replaceOne({ _id: "site" }, { _id: "site", ...settings }, { upsert: true });
    return;
  }
  fs.mkdirSync(dataDirectory, { recursive: true });
  const temporaryFile = `${settingsFile}.tmp`;
  fs.writeFileSync(temporaryFile, `${JSON.stringify(settings, null, 2)}\n`, "utf8");
  fs.renameSync(temporaryFile, settingsFile);
}

async function savePhoto(name, type, buffer) {
  if (mongoUri) {
    const db = await getDb();
    await db.collection("photos").insertOne({ _id: name, type, data: buffer, createdAt: new Date() });
    return;
  }
  fs.mkdirSync(photoDirectory, { recursive: true });
  fs.writeFileSync(path.join(photoDirectory, name), buffer);
}

async function loadPhoto(name) {
  if (mongoUri) {
    const db = await getDb();
    const doc = await db.collection("photos").findOne({ _id: name });
    return doc ? Buffer.from(doc.data.buffer) : null;
  }
  try {
    return fs.readFileSync(path.join(photoDirectory, name));
  } catch {
    return null;
  }
}

async function saveMemoryAudio(name, type, buffer) {
  if (mongoUri) {
    const db = await getDb();
    await db.collection("memoryAudio").insertOne({ _id: name, type, data: buffer, createdAt: new Date() });
    return;
  }
  fs.mkdirSync(memoryAudioDirectory, { recursive: true });
  fs.writeFileSync(path.join(memoryAudioDirectory, name), buffer);
}

async function loadMemoryAudio(name) {
  if (mongoUri) {
    const db = await getDb();
    const doc = await db.collection("memoryAudio").findOne({ _id: name });
    return doc ? Buffer.from(doc.data.buffer) : null;
  }
  try {
    return fs.readFileSync(path.join(memoryAudioDirectory, name));
  } catch {
    return null;
  }
}

async function saveVideo(name, buffer) {
  if (mongoUri) {
    const bucket = await getVideoBucket();
    await new Promise((resolve, reject) => {
      const upload = bucket.openUploadStream(name, { metadata: { createdAt: new Date() } });
      upload.once("error", reject);
      upload.once("finish", resolve);
      upload.end(buffer);
    });
    return;
  }
  fs.mkdirSync(videoDirectory, { recursive: true });
  fs.writeFileSync(path.join(videoDirectory, name), buffer);
}

function send(response, status, body, contentType = "text/plain; charset=utf-8", extraHeaders = {}) {
  response.writeHead(status, {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    ...SECURITY_HEADERS,
    ...extraHeaders
  });
  response.end(body);
}

function sendJson(response, status, value) {
  send(response, status, JSON.stringify(value), "application/json; charset=utf-8");
}

/* ---------- admin auth ---------- */

function matchesSecret(received, expected) {
  // Hash first so lengths always match and timing reveals nothing.
  const a = crypto.createHash("sha256").update(received).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function isAdmin(request) {
  const match = (request.headers.authorization || "").match(/^Basic\s+(.+)$/i);
  if (!match) return false;

  const credentials = Buffer.from(match[1], "base64").toString("utf8");
  const separator = credentials.indexOf(":");
  if (separator < 0) return false;

  const username = credentials.slice(0, separator);
  const password = credentials.slice(separator + 1);
  const expectedUsername = process.env.DEV_USER || "admin";
  const expectedPassword = process.env.DEV_PASSWORD || "";

  // Evaluate both so a wrong username takes as long as a wrong password.
  const userOk = matchesSecret(username, expectedUsername);
  const passOk = matchesSecret(password, expectedPassword);
  return Boolean(expectedPassword) && userOk && passOk;
}

const failedLogins = new Map();
const MAX_FAILURES = 5;
const LOCKOUT_MS = 60 * 1000;

function protectAdmin(request, response) {
  if (!process.env.DEV_PASSWORD) {
    send(response, 503, "Admin access is not configured. Set DEV_PASSWORD and restart the server.");
    return false;
  }

  const ip = request.socket.remoteAddress || "unknown";
  const record = failedLogins.get(ip);
  if (record && record.count >= MAX_FAILURES && Date.now() < record.until) {
    const wait = Math.ceil((record.until - Date.now()) / 1000);
    send(response, 429, `Too many attempts. Try again in ${wait} seconds.`, "text/plain; charset=utf-8", {
      "Retry-After": String(wait)
    });
    return false;
  }

  if (!isAdmin(request)) {
    if (request.headers.authorization) {
      const count = (record && Date.now() < record.until ? record.count : 0) + 1;
      failedLogins.set(ip, { count, until: Date.now() + LOCKOUT_MS });
    }
    send(response, 401, "Sign in to manage the Christmas countdown.", "text/plain; charset=utf-8", {
      "WWW-Authenticate": 'Basic realm="Christmas admin", charset="UTF-8"'
    });
    return false;
  }

  failedLogins.delete(ip);
  return true;
}

/* ---------- validation ---------- */

function isRealDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  // Parse as UTC so the check is correct in every server time zone.
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function parseSettings(body) {
  const input = JSON.parse(body);
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new SettingsValidationError("Settings must be sent as an object.");
  }

  if (!isRealDate(input.targetDate)) {
    throw new SettingsValidationError("Choose a valid countdown date.");
  }

  const targetTime = input.targetTime === undefined || input.targetTime === "" ? "00:00" : input.targetTime;
  if (typeof targetTime !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(targetTime)) {
    throw new SettingsValidationError("Choose a valid time of day.");
  }
  const adventStartDate = input.adventStartDate === undefined ? addDays(input.targetDate, -ADVENT_DAYS) : input.adventStartDate;
  if (!isRealDate(adventStartDate)) {
    throw new SettingsValidationError("Choose a valid first day for the Advent calendar.");
  }

  const settings = { targetDate: input.targetDate, targetTime, adventStartDate };
  const letterExtraSpace = input.letterExtraSpace === undefined ? 0 : Number(input.letterExtraSpace);
  if (!Number.isInteger(letterExtraSpace) || letterExtraSpace < 0 || letterExtraSpace > MAX_LETTER_EXTRA_SPACE) {
    throw new SettingsValidationError("Extra letter space must be between 0 and 4000 pixels.");
  }
  settings.letterExtraSpace = letterExtraSpace;

  for (const [field, limit] of Object.entries(TEXT_LIMITS)) {
    const value = input[field] === undefined
      ? TEXT_DEFAULTS[field] || ""
      : input[field];
    if (typeof value !== "string" || value.length > limit) {
      throw new SettingsValidationError("One or more text fields are invalid or too long.");
    }
    settings[field] = value.trim();
  }

  for (const field of ["countdownTitle", "countdownNote", "afterTitle", "afterMessage"]) {
    if (!settings[field]) throw new SettingsValidationError("Please fill in every required field.");
  }

  if (settings.backgroundVideo && !youtubeId(settings.backgroundVideo)) {
    throw new SettingsValidationError("The background video must be a YouTube link, or leave it empty.");
  }

  settings.letterVideos = parseLetterVideos(input.letterVideos, input.tiktoks);

  if (settings.buttonUrl) {
    let url;
    try {
      url = new URL(settings.buttonUrl);
    } catch {
      throw new SettingsValidationError("The button link must be a complete web address.");
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new SettingsValidationError("The button link must start with http:// or https://.");
    }
    if (!settings.buttonLabel) {
      throw new SettingsValidationError("Add a label for the button, or clear its web address.");
    }
  } else if (settings.buttonLabel) {
    throw new SettingsValidationError("Add a link for the button, or leave its label empty.");
  }

  settings.photos = parsePhotos(input.photos);
  settings.adventCalendar = parseAdventCalendar(input.adventCalendar, settings.photos);
  const memoryPhotoSrc = input.memoryPhotoSrc === undefined ? "" : input.memoryPhotoSrc;
  if (typeof memoryPhotoSrc !== "string" || (memoryPhotoSrc && (
    !/^\/photos\/[a-f0-9]{16}\.(jpg|png|webp|gif)$/.test(memoryPhotoSrc) ||
    !settings.photos.some(photo => photo.src === memoryPhotoSrc)
  ))) {
    throw new SettingsValidationError("Choose a photo that has already been added to the letter.");
  }
  settings.memoryPhotoSrc = memoryPhotoSrc;

  const voiceMessageSrc = input.voiceMessageSrc === undefined ? "" : input.voiceMessageSrc;
  if (typeof voiceMessageSrc !== "string" || (voiceMessageSrc && (
    !voiceMessageSrc.startsWith("/memory-audio/") ||
    !MEMORY_AUDIO_NAME.test(voiceMessageSrc.slice("/memory-audio/".length))
  ))) {
    throw new SettingsValidationError("The voice message is not valid.");
  }
  settings.voiceMessageSrc = voiceMessageSrc;
  return settings;
}

function parseLetterVideos(value, legacyTikToks) {
  if (value === undefined) {
    if (legacyTikToks === undefined) return [];
    if (!Array.isArray(legacyTikToks)) throw new SettingsValidationError("The TikTok video list is invalid.");
    value = legacyTikToks.map(id => ({ type: "tiktok", id }));
  }
  if (!Array.isArray(value) || value.length > MAX_VIDEOS) {
    throw new SettingsValidationError(`You can add up to ${MAX_VIDEOS} videos to the letter.`);
  }

  const seen = new Set();
  return value.map(video => {
    if (video?.type === "tiktok") {
      if (typeof video.id !== "string" || !/^\d{15,25}$/.test(video.id)) {
        throw new SettingsValidationError("One of the TikTok video IDs is not valid.");
      }
      const key = `tiktok:${video.id}`;
      if (seen.has(key)) throw new SettingsValidationError("A TikTok video can only be added once.");
      seen.add(key);
      return { type: "tiktok", id: video.id };
    }

    if (video?.type === "upload") {
      const name = typeof video.src === "string" && video.src.startsWith("/videos/")
        ? video.src.slice("/videos/".length)
        : "";
      if (!VIDEO_NAME.test(name)) throw new SettingsValidationError("One of the uploaded videos is not valid.");
      const key = `upload:${name}`;
      if (seen.has(key)) throw new SettingsValidationError("An uploaded video can only be added once.");
      seen.add(key);
      const displayName = typeof video.name === "string"
        ? video.name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 100)
        : "";
      return { type: "upload", src: `/videos/${name}`, name: displayName || "Uploaded video" };
    }

    throw new SettingsValidationError("One of the letter videos is not valid.");
  });
}

function parsePhotos(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_PHOTOS) {
    throw new SettingsValidationError(`You can place up to ${MAX_PHOTOS} photos.`);
  }
  const clamp = (n, min, max, fallback) => (Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback);
  return value.map(photo => {
    const name = typeof photo?.src === "string" ? photo.src.replace(/^\/photos\//, "") : "";
    if (!PHOTO_NAME.test(name)) throw new SettingsValidationError("One of the photos is not valid.");
    return {
      src: `/photos/${name}`,
      page: photo.page === "letter" || photo.page === "advent" ? photo.page : "countdown",
      x: clamp(Number(photo.x), 0, 100, 50),
      y: clamp(Number(photo.y), 0, 100, 50),
      w: clamp(Number(photo.w), 8, 70, 25),
      rot: clamp(Number(photo.rot), -30, 30, 0)
    };
  });
}

function parseAdventCalendar(value, photos) {
  if (value === undefined) value = defaultAdventCalendar();
  if (!Array.isArray(value) || value.length !== ADVENT_DAYS) {
    throw new SettingsValidationError(`The Advent calendar must have exactly ${ADVENT_DAYS} days.`);
  }

  const availablePhotos = new Set(photos.map(photo => photo.src));
  return value.map((day, index) => {
    if (!day || typeof day !== "object" || Array.isArray(day)) {
      throw new SettingsValidationError(`Advent day ${index + 1} is not valid.`);
    }

    const title = day.title === undefined ? "" : day.title;
    const message = day.message === undefined ? "" : day.message;
    const photoSrc = day.photoSrc === undefined ? "" : day.photoSrc;
    const videoSrc = day.videoSrc === undefined ? "" : day.videoSrc;
    if (typeof title !== "string" || title.length > MAX_ADVENT_TITLE_LENGTH ||
        typeof message !== "string" || message.length > MAX_ADVENT_MESSAGE_LENGTH) {
      throw new SettingsValidationError(`Advent day ${index + 1} has text that is too long.`);
    }
    if (typeof photoSrc !== "string" || (photoSrc && !availablePhotos.has(photoSrc))) {
      throw new SettingsValidationError(`Choose an uploaded photo for Advent day ${index + 1}.`);
    }
    if (typeof videoSrc !== "string" || (videoSrc && !/^\/videos\/[a-f0-9]{16}\.mp4$/.test(videoSrc))) {
      throw new SettingsValidationError(`Choose an uploaded MP4 for Advent day ${index + 1}.`);
    }
    if (photoSrc && videoSrc) {
      throw new SettingsValidationError(`Advent day ${index + 1} can have a photo or a video, not both.`);
    }
    const spotifyValue = day.spotifyTrack === undefined ? null : day.spotifyTrack;
    let spotifyTrack = null;
    if (spotifyValue !== null) {
      if (!spotifyValue || typeof spotifyValue !== "object" || Array.isArray(spotifyValue) ||
          typeof spotifyValue.id !== "string" || !SPOTIFY_TRACK_ID.test(spotifyValue.id) ||
          typeof spotifyValue.title !== "string" || typeof spotifyValue.artist !== "string") {
        throw new SettingsValidationError(`The Spotify song for Advent day ${index + 1} is not valid.`);
      }
      const spotifyTitle = spotifyValue.title.replace(/[\u0000-\u001f\u007f]/g, "").trim();
      const spotifyArtist = spotifyValue.artist.replace(/[\u0000-\u001f\u007f]/g, "").trim();
      if (!spotifyTitle || spotifyTitle.length > 200 || !spotifyArtist || spotifyArtist.length > 200) {
        throw new SettingsValidationError(`The Spotify song for Advent day ${index + 1} is not valid.`);
      }
      spotifyTrack = { id: spotifyValue.id, title: spotifyTitle, artist: spotifyArtist };
    }
    const audiusValue = day.audiusTrack === undefined ? null : day.audiusTrack;
    let audiusTrack = null;
    if (audiusValue !== null) {
      if (!audiusValue || typeof audiusValue !== "object" || Array.isArray(audiusValue) ||
          typeof audiusValue.id !== "string" || !AUDIUS_TRACK_ID.test(audiusValue.id) ||
          typeof audiusValue.title !== "string" || typeof audiusValue.artist !== "string") {
        throw new SettingsValidationError(`The Audius song for Advent day ${index + 1} is not valid.`);
      }
      const audiusTitle = cleanAudiusText(audiusValue.title);
      const audiusArtist = cleanAudiusText(audiusValue.artist);
      if (!audiusTitle || !audiusArtist) {
        throw new SettingsValidationError(`The Audius song for Advent day ${index + 1} is not valid.`);
      }
      audiusTrack = { id: audiusValue.id, title: audiusTitle, artist: audiusArtist };
    }
    return { title: title.trim(), message: message.trim(), photoSrc, videoSrc, spotifyTrack, audiusTrack };
  });
}

function serveMedia(request, response, pathname) {
  serveMediaFile(request, response, path.join(publicDirectory, pathname.slice(1)), mediaTypes[pathname]);
}

function serveMusic(request, response, pathname) {
  let name;
  try {
    name = decodeURIComponent(pathname.slice("/media/music/".length));
  } catch {
    return send(response, 404, "Not found.");
  }
  if (!name || path.basename(name) !== name || !/\.mp3$/i.test(name)) {
    return send(response, 404, "Not found.");
  }
  serveMediaFile(request, response, path.join(musicDirectory, name), "audio/mpeg");
}

async function serveAudiusTrackStream(request, response, trackId) {
  const range = request.headers.range;
  if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) {
    response.writeHead(416, { ...SECURITY_HEADERS, "Content-Range": "bytes */*" });
    response.end();
    return;
  }

  const url = new URL(`https://api.audius.co/v1/tracks/${encodeURIComponent(trackId)}/stream`);
  url.searchParams.set("skip_play_count", "true");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  let upstream;
  try {
    const headers = range ? { Range: range } : {};
    upstream = await fetch(url, { method: request.method, headers, signal: controller.signal });
  } catch (error) {
    console.error("Could not connect to Audius playback:", error.message);
    send(response, 502, "Audius playback is temporarily unavailable.");
    return;
  } finally {
    clearTimeout(timeout);
  }

  if (!upstream.ok) {
    if (upstream.body) await upstream.body.cancel();
    const status = upstream.status === 404 ? 404 : upstream.status === 403 ? 403 : 502;
    send(response, status, status === 404 || status === 403
      ? "This Audius track is not available to stream."
      : "Audius playback is temporarily unavailable.");
    return;
  }

  const headers = {
    ...SECURITY_HEADERS,
    "Content-Type": upstream.headers.get("content-type") || "audio/mpeg",
    "Accept-Ranges": upstream.headers.get("accept-ranges") || "bytes",
    "Cache-Control": "no-store"
  };
  for (const name of ["content-length", "content-range"]) {
    const value = upstream.headers.get(name);
    if (value) headers[name] = value;
  }
  response.writeHead(upstream.status, headers);
  if (request.method === "HEAD") {
    response.end();
    return;
  }
  if (!upstream.body) {
    response.end();
    return;
  }

  const stream = Readable.fromWeb(upstream.body);
  response.on("close", () => {
    if (!response.writableEnded) {
      controller.abort();
      stream.destroy();
    }
  });
  stream.on("error", error => {
    console.error("Audius audio stream failed:", error.message);
    if (!response.destroyed) response.destroy();
  });
  stream.pipe(response);
}

async function removeUnusedPhotos(settings) {
  const used = new Set(settings.photos.map(photo => photo.src.slice("/photos/".length)));
  // Only sweep photos older than an hour so one uploaded but not yet saved is safe.
  const cutoff = Date.now() - 60 * 60 * 1000;
  if (mongoUri) {
    const db = await getDb();
    await db.collection("photos").deleteMany({ _id: { $nin: [...used] }, createdAt: { $lt: new Date(cutoff) } });
    return;
  }
  fs.readdir(photoDirectory, (error, names) => {
    if (error) return;
    for (const name of names) {
      const file = path.join(photoDirectory, name);
      fs.stat(file, (statError, stat) => {
        if (!statError && !used.has(name) && stat.mtimeMs < cutoff) fs.unlink(file, () => {});
      });
    }
  });
}

async function removeUnusedMemoryAudio(settings) {
  const used = settings.voiceMessageSrc
    ? new Set([settings.voiceMessageSrc.slice("/memory-audio/".length)])
    : new Set();
  const cutoff = Date.now() - 60 * 60 * 1000;
  if (mongoUri) {
    const db = await getDb();
    await db.collection("memoryAudio").deleteMany({ _id: { $nin: [...used] }, createdAt: { $lt: new Date(cutoff) } });
    return;
  }
  fs.readdir(memoryAudioDirectory, (error, names) => {
    if (error) return;
    for (const name of names) {
      const file = path.join(memoryAudioDirectory, name);
      fs.stat(file, (statError, stat) => {
        if (!statError && !used.has(name) && stat.mtimeMs < cutoff) fs.unlink(file, () => {});
      });
    }
  });
}

async function removeUnusedVideos(settings) {
  const used = new Set([
    ...settings.letterVideos.filter(video => video.type === "upload").map(video => video.src.slice("/videos/".length)),
    ...settings.adventCalendar.filter(day => day.videoSrc).map(day => day.videoSrc.slice("/videos/".length))
  ]);
  const cutoff = Date.now() - 60 * 60 * 1000;
  if (mongoUri) {
    const bucket = await getVideoBucket();
    const cursor = bucket.find({ filename: { $nin: [...used] }, uploadDate: { $lt: new Date(cutoff) } });
    for await (const file of cursor) await bucket.delete(file._id);
    return;
  }
  fs.readdir(videoDirectory, (error, names) => {
    if (error) return;
    for (const name of names) {
      const file = path.join(videoDirectory, name);
      fs.stat(file, (statError, stat) => {
        if (!statError && !used.has(name) && stat.mtimeMs < cutoff) fs.unlink(file, () => {});
      });
    }
  });
}

function readBinaryBody(request, limit, tooLargeMessage) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    const contentLength = Number(request.headers["content-length"]);
    if (Number.isFinite(contentLength) && contentLength > limit) {
      request.once("end", () => reject(new SettingsValidationError(tooLargeMessage)));
      request.once("error", reject);
      request.resume();
      return;
    }
    request.on("data", chunk => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > limit) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      if (tooLarge) reject(new SettingsValidationError(tooLargeMessage));
      else resolve(Buffer.concat(chunks));
    });
    request.on("error", reject);
  });
}

function sniffImage(buffer) {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buffer.subarray(0, 4).toString("latin1") === "GIF8") return "gif";
  if (buffer.subarray(0, 4).toString("latin1") === "RIFF" && buffer.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  return null;
}

function sniffVideo(buffer) {
  return buffer.length >= 12 && buffer.subarray(4, 8).toString("ascii") === "ftyp";
}

function sniffMemoryAudio(buffer) {
  if (buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return "webm";
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString("ascii") === "OggS") return "ogg";
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WAVE") return "wav";
  if (buffer.length >= 3 && buffer.subarray(0, 3).toString("ascii") === "ID3") return "mp3";
  if (buffer.length >= 2) {
    for (let index = 0; index < Math.min(buffer.length - 1, 16); index += 1) {
      if (buffer[index] === 0xff && (buffer[index + 1] & 0xe0) === 0xe0) return "mp3";
    }
  }
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString("ascii") === "ftyp") return "m4a";
  return null;
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", chunk => {
      body += chunk;
      if (Buffer.byteLength(body, "utf8") > 160 * 1024) {
        reject(new SettingsValidationError("Request is too large."));
        request.destroy();
      }
    });
    request.on("end", () => resolve(body));
    request.on("error", reject);
  });
}

/* ---------- media (with Range support so video can stream and loop) ---------- */

const mediaTypes = {
  "/media/bg.mp4": "video/mp4",
  "/media/poster.jpg": "image/jpeg",
  "/media/starbucks-gift-card.webp": "image/webp"
};

function serveMediaFile(request, response, file, contentType) {
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) return send(response, 404, "Not found.");
    const size = stat.size;
    const headers = {
      ...SECURITY_HEADERS,
      "Content-Type": contentType,
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=3600"
    };

    let start = 0;
    let end = size - 1;
    let status = 200;
    const range = request.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (match[1] === "" && match[2] === "")) {
        response.writeHead(416, { "Content-Range": `bytes */${size}` });
        return response.end();
      }
      if (match[1] === "") start = Math.max(0, size - Number(match[2]));
      else {
        start = Number(match[1]);
        if (match[2] !== "") end = Math.min(Number(match[2]), size - 1);
      }
      if (start > end || start >= size) {
        response.writeHead(416, { "Content-Range": `bytes */${size}` });
        return response.end();
      }
      status = 206;
      headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
    }

    headers["Content-Length"] = end - start + 1;
    response.writeHead(status, headers);
    if (request.method === "HEAD") return response.end();
    const stream = fs.createReadStream(file, { start, end });
    stream.on("error", () => response.destroy());
    response.on("close", () => stream.destroy());
    stream.pipe(response);
  });
}

function parseVideoRange(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (match[1] === "" && match[2] === "")) return null;
  let start;
  let end;
  if (match[1] === "") {
    const suffixLength = Number(match[2]);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return null;
    start = Math.max(size - suffixLength, 0);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= size) return null;
  return { start, end };
}

async function serveUploadedVideo(request, response, name) {
  let size;
  let openStream;
  if (mongoUri) {
    const bucket = await getVideoBucket();
    const files = await bucket.find({ filename: name }).sort({ uploadDate: -1 }).limit(1).toArray();
    if (!files.length) return send(response, 404, "Not found.");
    const file = files[0];
    size = file.length;
    openStream = range => bucket.openDownloadStream(file._id, range ? { start: range.start, end: range.end + 1 } : {});
  } else {
    const file = path.join(videoDirectory, name);
    let stat;
    try {
      stat = await fs.promises.stat(file);
    } catch (error) {
      if (error.code === "ENOENT") return send(response, 404, "Not found.");
      throw error;
    }
    if (!stat.isFile()) return send(response, 404, "Not found.");
    size = stat.size;
    openStream = range => fs.createReadStream(file, range || {});
  }

  const requestedRange = request.headers.range;
  const range = requestedRange ? parseVideoRange(requestedRange, size) : null;
  if (requestedRange && !range) {
    response.writeHead(416, {
      ...SECURITY_HEADERS,
      "Accept-Ranges": "bytes",
      "Content-Range": `bytes */${size}`
    });
    response.end();
    return;
  }

  const start = range ? range.start : 0;
  const end = range ? range.end : size - 1;
  const headers = {
    ...SECURITY_HEADERS,
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Length": end - start + 1
  };
  if (range) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  response.writeHead(range ? 206 : 200, headers);
  if (request.method === "HEAD") {
    response.end();
    return;
  }

  const stream = openStream(range);
  stream.on("error", error => {
    console.error("Could not stream uploaded video:", error.message);
    response.destroy();
  });
  response.on("close", () => stream.destroy());
  stream.pipe(response);
}

/* ---------- static files ---------- */

const files = {
  "/index.html": "text/html; charset=utf-8",
  "/dev.html": "text/html; charset=utf-8",
  "/styles.css": "text/css; charset=utf-8",
  "/home.css": "text/css; charset=utf-8",
  "/gift-card.js": "text/javascript; charset=utf-8",
  "/memory-ornament.js": "text/javascript; charset=utf-8",
  "/letter-video-player.js": "text/javascript; charset=utf-8",
  "/fonts/Allura-Regular.ttf": "font/ttf",
  "/app.js": "text/javascript; charset=utf-8",
  "/dev.js": "text/javascript; charset=utf-8"
};

function serveFile(request, response, pathname) {
  const contentType = files[pathname];
  fs.readFile(path.join(publicDirectory, pathname.slice(1)), (error, content) => {
    if (error) {
      console.error("Could not serve page:", error);
      send(response, 500, "Could not load the page.");
      return;
    }
    const etag = `"${crypto.createHash("sha1").update(content).digest("hex").slice(0, 16)}"`;
    const headers = { ETag: etag, "Cache-Control": "no-cache" };
    if (request.headers["if-none-match"] === etag) {
      response.writeHead(304, { ...SECURITY_HEADERS, ...headers });
      response.end();
      return;
    }
    send(response, 200, content, contentType, headers);
  });
}

/* ---------- routes ---------- */

const server = http.createServer(async (request, response) => {
  let pathname;
  try {
    pathname = new URL(request.url, "http://localhost").pathname;
  } catch {
    send(response, 400, "Invalid request URL.");
    return;
  }

  if (pathname === "/healthz") {
    send(response, 200, "ok");
    return;
  }

  if (pathname === "/favicon.svg" || pathname === "/favicon.ico") {
    send(response, 200, FAVICON, "image/svg+xml", { "Cache-Control": "public, max-age=86400" });
    return;
  }

  const audiusStreamMatch = pathname.match(/^\/api\/audius\/tracks\/([A-Za-z0-9]{1,32})\/stream$/);
  if (audiusStreamMatch && (request.method === "GET" || request.method === "HEAD")) {
    await serveAudiusTrackStream(request, response, audiusStreamMatch[1]);
    return;
  }

  if (pathname === "/api/audius/search" && request.method === "GET") {
    if (!protectAdmin(request, response)) return;
    const query = new URL(request.url, "http://localhost").searchParams.get("q")?.trim() || "";
    if (query.length < 2 || query.length > 120) {
      sendJson(response, 400, { error: "Enter between 2 and 120 characters to search Audius." });
      return;
    }
    try {
      sendJson(response, 200, { tracks: await searchAudiusTracks(query) });
    } catch (error) {
      console.error("Audius search failed:", error);
      sendJson(
        response,
        error instanceof AudiusServiceError ? error.status : 502,
        { error: error instanceof AudiusServiceError ? error.message : "Audius couldn't be reached. Try again in a moment." }
      );
    }
    return;
  }

  if (pathname === "/api/settings/defaults" && request.method === "GET") {
    sendJson(response, 200, defaultSettings());
    return;
  }

  if (pathname === "/api/settings" && request.method === "GET") {
    try {
      sendJson(response, 200, await readSettings());
    } catch (error) {
      console.error("Could not load settings:", error.message);
      send(response, 503, "The settings are not available right now.");
    }
    return;
  }

  if (pathname === "/api/settings" && request.method === "POST") {
    if (!protectAdmin(request, response)) return;
    try {
      const settings = parseSettings(await readRequestBody(request));
      await writeSettings(settings);
      removeUnusedPhotos(settings).catch(error => console.error("Photo cleanup failed:", error.message));
      removeUnusedVideos(settings).catch(error => console.error("Video cleanup failed:", error.message));
      removeUnusedMemoryAudio(settings).catch(error => console.error("Voice-message cleanup failed:", error.message));
      sendJson(response, 200, settings);
    } catch (error) {
      const isClientError = error instanceof SyntaxError || error instanceof SettingsValidationError;
      if (!isClientError) console.error("Could not save site settings:", error);
      send(
        response,
        isClientError ? 400 : 500,
        isClientError
          ? error instanceof SyntaxError ? "Those settings couldn't be read." : error.message
          : "Could not save site settings."
      );
    }
    return;
  }

  if (pathname === "/api/photos" && request.method === "POST") {
    if (!protectAdmin(request, response)) return;
    try {
      const buffer = await readBinaryBody(request, MAX_UPLOAD_BYTES, "That photo is too big (8 MB max).");
      const type = sniffImage(buffer);
      if (!type) throw new SettingsValidationError("Please choose a JPG, PNG, WebP or GIF picture.");
      const name = `${crypto.randomBytes(8).toString("hex")}.${type}`;
      await savePhoto(name, type, buffer);
      sendJson(response, 200, { src: `/photos/${name}` });
    } catch (error) {
      const isClientError = error instanceof SettingsValidationError;
      if (!isClientError) console.error("Could not save photo:", error);
      send(response, isClientError ? 400 : 500, isClientError ? error.message : "Could not save the photo.");
    }
    return;
  }

  if (pathname === "/api/videos" && request.method === "POST") {
    if (!protectAdmin(request, response)) return;
    try {
      const buffer = await readBinaryBody(request, MAX_VIDEO_UPLOAD_BYTES, "That video is too big (25 MB max).");
      if (!sniffVideo(buffer)) throw new SettingsValidationError("Please choose an MP4 video.");
      const name = `${crypto.randomBytes(8).toString("hex")}.mp4`;
      await saveVideo(name, buffer);
      sendJson(response, 200, { src: `/videos/${name}` });
    } catch (error) {
      const isClientError = error instanceof SettingsValidationError;
      if (!isClientError) console.error("Could not save video:", error);
      send(response, isClientError ? 400 : 500, isClientError ? error.message : "Could not save the video.");
    }
    return;
  }

  if (pathname === "/api/memory-audio" && request.method === "POST") {
    if (!protectAdmin(request, response)) return;
    try {
      const buffer = await readBinaryBody(request, MAX_MEMORY_AUDIO_BYTES, "That voice message is too large (3 MB max).");
      const type = sniffMemoryAudio(buffer);
      if (!type) throw new SettingsValidationError("Please choose a supported audio recording.");
      const name = `${crypto.randomBytes(8).toString("hex")}.${type}`;
      await saveMemoryAudio(name, type, buffer);
      sendJson(response, 200, { src: `/memory-audio/${name}` });
    } catch (error) {
      const isClientError = error instanceof SettingsValidationError;
      if (!isClientError) console.error("Could not save voice message:", error);
      send(response, isClientError ? 400 : 500, isClientError ? error.message : "Could not save the voice message.");
    }
    return;
  }

  if (pathname.startsWith("/photos/") && (request.method === "GET" || request.method === "HEAD")) {
    const name = pathname.slice("/photos/".length);
    if (!PHOTO_NAME.test(name)) return send(response, 404, "Not found.");
    loadPhoto(name).then(content => {
      if (!content) return send(response, 404, "Not found.");
      send(response, 200, request.method === "HEAD" ? "" : content, PHOTO_TYPES[name.split(".")[1]], {
        "Cache-Control": "public, max-age=31536000, immutable"
      });
    }).catch(error => {
      console.error("Could not load photo:", error.message);
      send(response, 503, "Not available right now.");
    });
    return;
  }

  if (pathname.startsWith("/videos/") && (request.method === "GET" || request.method === "HEAD")) {
    const name = pathname.slice("/videos/".length);
    if (!VIDEO_NAME.test(name)) return send(response, 404, "Not found.");
    try {
      await serveUploadedVideo(request, response, name);
    } catch (error) {
      console.error("Could not load uploaded video:", error.message);
      if (!response.headersSent) send(response, 503, "The video is not available right now.");
      else response.destroy();
    }
    return;
  }

  if (pathname.startsWith("/memory-audio/") && (request.method === "GET" || request.method === "HEAD")) {
    const name = pathname.slice("/memory-audio/".length);
    if (!MEMORY_AUDIO_NAME.test(name)) return send(response, 404, "Not found.");
    loadMemoryAudio(name).then(content => {
      if (!content) return send(response, 404, "Not found.");
      send(response, 200, request.method === "HEAD" ? "" : content, MEMORY_AUDIO_TYPES[name.split(".")[1]], {
        "Cache-Control": "public, max-age=31536000, immutable",
        "Content-Length": content.length
      });
    }).catch(error => {
      console.error("Could not load voice message:", error.message);
      send(response, 503, "Not available right now.");
    });
    return;
  }

  if (mediaTypes[pathname] && (request.method === "GET" || request.method === "HEAD")) {
    serveMedia(request, response, pathname);
    return;
  }

  if (pathname.startsWith("/media/music/") && (request.method === "GET" || request.method === "HEAD")) {
    serveMusic(request, response, pathname);
    return;
  }

  if (pathname === "/dev" || pathname === "/dev/") {
    if (request.method !== "GET") return send(response, 405, "Method not allowed.");
    if (!protectAdmin(request, response)) return;
    pathname = "/dev.html";
  } else if (pathname === "/") {
    pathname = "/index.html";
  } else if (pathname === "/dev.html" || pathname === "/dev.js") {
    // Keep the admin page reachable only through the protected route.
    if (pathname === "/dev.html" && !protectAdmin(request, response)) return;
  }

  if (!files[pathname] || request.method !== "GET") {
    send(response, 404, "Not found.");
    return;
  }

  serveFile(request, response, pathname);
});

function startRenderKeepAlive() {
  const externalUrl = process.env.RENDER_EXTERNAL_URL;
  if (!externalUrl) return;

  let healthUrl;
  try {
    healthUrl = new URL("/healthz", externalUrl);
  } catch (error) {
    console.error("Could not start Render keep-alive:", error.message);
    return;
  }
  let requestInFlight = false;
  const timer = setInterval(async () => {
    if (requestInFlight) return;
    requestInFlight = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const response = await fetch(healthUrl, { signal: controller.signal });
      if (!response.ok) throw new Error(`Health check returned HTTP ${response.status}.`);
      await response.text();
    } catch (error) {
      console.error("Render keep-alive request failed:", error.message);
    } finally {
      clearTimeout(timeout);
      requestInFlight = false;
    }
  }, 60000);

  timer.unref();
  console.log(`Render keep-alive enabled; pinging ${healthUrl.pathname} every 60 seconds.`);
}

if (require.main === module) {
  server.listen(port, () => {
    console.log(`Christmas countdown listening on http://localhost:${port} (${mongoUri ? "saving to MongoDB" : "saving to files"})`);
    startRenderKeepAlive();
    if (!process.env.DEV_PASSWORD) {
      console.warn("Admin is disabled until DEV_PASSWORD is set.");
    }
  });
  
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => server.close(() => process.exit(0)));
  }
}

module.exports = { readSettings: readSettingsFile, FAVICON };
