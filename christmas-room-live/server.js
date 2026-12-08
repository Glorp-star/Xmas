const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const port = Number(process.env.PORT) || 3000;
const publicDirectory = __dirname;
const musicDirectory = path.join(publicDirectory, "media", "music");
const dataDirectory = process.env.DATA_DIR || path.join(__dirname, "data");
const mongoUri = process.env.MONGODB_URI || "";
const settingsFile = path.join(dataDirectory, "site-settings.json");
const treePresentsFile = path.join(dataDirectory, "tree-presents.json");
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
  presentText: 1000,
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
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_UPLOAD_BYTES = 25 * 1024 * 1024;
const MAX_MEMORY_AUDIO_BYTES = 3 * 1024 * 1024;
const MAX_ADVENT_AUDIO_BYTES = 25 * 1024 * 1024;
const MAX_ADVENT_AUDIO_TRACKS = 21;
const MAX_TREE_PRESENTS = 200;
const TREE_POST_WINDOW_MS = 10 * 60 * 1000;
const TREE_POSTS_PER_WINDOW = 6;
const SHARED_TREE_ID = "shared";
const LEGACY_TREE_IDS = new Set(["rayan", "perla"]);
const TREE_DECORATIONS = new Set([
  "candy-cane", "stockings", "sweet", "cookies", "mitten", "snowglobe",
  "snowman", "gift", "wreath", "bell", "sock", "bauble", "ornament",
  "holly", "cupcake", "snowflake", "snowman-cookie", "gingerbread",
  "reindeer", "star", "tree", "heart", "cocoa", "santa"
]);
const PHOTO_NAME = /^[a-f0-9]{16}\.(jpg|png|webp|gif)$/;
const PHOTO_TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
const VIDEO_NAME = /^[a-f0-9]{16}\.mp4$/;
const MEMORY_AUDIO_NAME = /^[a-f0-9]{16}\.(webm|mp3|wav|ogg|m4a)$/;
const ADVENT_AUDIO_NAME = MEMORY_AUDIO_NAME;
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
    audioSrc: "",
    spotifyTrack: null,
  }));
}

function defaultSettings() {
  const targetDate = nextChristmas();
  return {
    targetDate,
    targetTime: "00:00",
    adventStartDate: addDays(targetDate, -ADVENT_DAYS),
    adventTracks: [],
    adventCalendar: defaultAdventCalendar(),
    countdownTitle: "The night is getting brighter.",
    countdownNote: "A little holiday magic is on its way.",
    afterTitle: "Merry Christmas, and thank you for your lovely letter!",
    recipientName: "friend",
    backgroundVideo: "",
    afterMessage: "I have been watching from the workshop, and I could not be prouder of the kindness you showed this year.\n\nThe elves tell me you were helpful, thoughtful and brave. Keep it up, and leave a cookie out for the reindeer.\n\nWishing you a day filled with warmth, wonder, and the people you love.",
    buttonLabel: "",
    buttonUrl: "",
    presentText: "",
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

function displayFileName(value, fallback) {
  if (typeof value !== "string") return fallback;
  const name = value.replace(/\\/g, "/").split("/").pop()
    .replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 120);
  return name || fallback;
}

function uploadedFileName(request, fallback) {
  const encodedName = request.headers["x-original-filename"];
  if (typeof encodedName !== "string" || encodedName.length > 1500) return fallback;
  try {
    return displayFileName(decodeURIComponent(encodedName), fallback);
  } catch {
    throw new SettingsValidationError("The uploaded file name is not valid.");
  }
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
  delete settings.giftCardCode;
  delete settings.giftCardPin;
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

function parseTreePresent(body) {
  const input = JSON.parse(body);
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new SettingsValidationError("A present needs a tree, decoration, nickname, and message.");
  }
  if (input.website !== undefined && input.website !== "") {
    throw new SettingsValidationError("That present couldn’t be added.");
  }
  if (input.tree !== SHARED_TREE_ID && !LEGACY_TREE_IDS.has(input.tree)) {
    throw new SettingsValidationError("Choose the shared Christmas tree.");
  }
  if (typeof input.decoration !== "string" || !TREE_DECORATIONS.has(input.decoration)) {
    throw new SettingsValidationError("Choose one of the Christmas decorations.");
  }
  if (typeof input.name !== "string" || typeof input.message !== "string") {
    throw new SettingsValidationError("Add your nickname and a short message.");
  }
  const name = input.name
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const message = input.message
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim();
  if (!name || name.length > 15) {
    throw new SettingsValidationError("Your nickname must be between 1 and 15 characters.");
  }
  if (message.length < 10 || message.length > 500) {
    throw new SettingsValidationError("Your message must be between 10 and 500 characters.");
  }
  if (input.style !== "standard" && input.style !== "highlight") {
    throw new SettingsValidationError("Choose a present style.");
  }
  return {
    tree: SHARED_TREE_ID,
    decoration: input.decoration,
    name,
    message,
    style: input.style
  };
}

function readTreePresentsFile() {
  let contents;
  try {
    contents = fs.readFileSync(treePresentsFile, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  let entries;
  try {
    entries = JSON.parse(contents);
  } catch {
    throw new Error("Saved tree presents are not valid JSON.");
  }
  if (!Array.isArray(entries) || entries.some(entry =>
    !entry || typeof entry !== "object" || !/^[a-f0-9]{24}$/.test(entry.id) ||
    (entry.tree !== SHARED_TREE_ID && !LEGACY_TREE_IDS.has(entry.tree)) || !TREE_DECORATIONS.has(entry.decoration) ||
    typeof entry.name !== "string" || typeof entry.message !== "string" ||
    (entry.style !== "standard" && entry.style !== "highlight") ||
    typeof entry.createdAt !== "string"
  )) {
    throw new Error("Saved tree presents have an invalid format.");
  }
  return entries;
}

async function readAllTreePresents() {
  if (mongoUri) {
    const db = await getDb();
    const entries = await db.collection("treePresents")
      .find({ tree: { $in: [SHARED_TREE_ID, ...LEGACY_TREE_IDS] } })
      .sort({ createdAt: -1 })
      .limit(MAX_TREE_PRESENTS * 3)
      .toArray();
    return entries.slice(0, MAX_TREE_PRESENTS).map(({ _id, ...entry }) => ({ id: String(_id), ...entry, tree: SHARED_TREE_ID }));
  }
  return readTreePresentsFile()
    .filter(entry => entry.tree === SHARED_TREE_ID || LEGACY_TREE_IDS.has(entry.tree))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_TREE_PRESENTS)
    .map(entry => ({ ...entry, tree: SHARED_TREE_ID }));
}

function checkTreePostRateLimit(request, response) {
  const now = Date.now();
  for (const [ip, entry] of treePostAttempts) {
    if (now - entry.startedAt >= TREE_POST_WINDOW_MS) treePostAttempts.delete(ip);
  }
  if (treePostAttempts.size > 5000) treePostAttempts.clear();

  const ip = request.socket.remoteAddress || "unknown";
  const entry = treePostAttempts.get(ip);
  if (entry && now - entry.startedAt < TREE_POST_WINDOW_MS && entry.count >= TREE_POSTS_PER_WINDOW) {
    const retryAfter = Math.max(1, Math.ceil((TREE_POST_WINDOW_MS - (now - entry.startedAt)) / 1000));
    send(response, 429, "That’s a lot of presents at once. Please try again later.", "text/plain; charset=utf-8", {
      "Retry-After": String(retryAfter)
    });
    return false;
  }
  if (!entry || now - entry.startedAt >= TREE_POST_WINDOW_MS) {
    treePostAttempts.set(ip, { startedAt: now, count: 1 });
  } else {
    entry.count += 1;
  }
  return true;
}

async function createTreePresent(input) {
  const createdAt = new Date().toISOString();
  const present = {
    id: crypto.randomBytes(12).toString("hex"),
    ...input,
    createdAt
  };
  if (mongoUri) {
    const db = await getDb();
    const collection = db.collection("treePresents");
    const existing = await collection.countDocuments({ tree: { $in: [SHARED_TREE_ID, ...LEGACY_TREE_IDS] } });
    if (existing >= MAX_TREE_PRESENTS) {
      throw new SettingsValidationError("This tree is full for now. Please try again later.");
    }
    await collection.insertOne({ _id: present.id, ...present });
    return present;
  }

  const entries = readTreePresentsFile();
  if (entries.filter(entry => entry.tree === SHARED_TREE_ID || LEGACY_TREE_IDS.has(entry.tree)).length >= MAX_TREE_PRESENTS) {
    throw new SettingsValidationError("This tree is full for now. Please try again later.");
  }
  fs.mkdirSync(dataDirectory, { recursive: true });
  const temporaryFile = `${treePresentsFile}.tmp`;
  fs.writeFileSync(temporaryFile, `${JSON.stringify([...entries, present], null, 2)}\n`, "utf8");
  fs.renameSync(temporaryFile, treePresentsFile);
  return present;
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
const treePostAttempts = new Map();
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
  settings.adventTracks = parseAdventTracks(input.adventTracks);
  settings.adventCalendar = parseAdventCalendar(input.adventCalendar, settings.photos, settings.adventTracks);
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
      name: displayFileName(photo.name, "Previously uploaded photo"),
      page: photo.page === "letter" || photo.page === "advent" ? photo.page : "countdown",
      x: clamp(Number(photo.x), 0, 100, 50),
      y: clamp(Number(photo.y), 0, 100, 50),
      w: clamp(Number(photo.w), 8, 70, 25),
      rot: clamp(Number(photo.rot), -30, 30, 0)
    };
  });
}

function parseAdventTracks(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_ADVENT_AUDIO_TRACKS) {
    throw new SettingsValidationError(`You can upload up to ${MAX_ADVENT_AUDIO_TRACKS} Advent music files.`);
  }
  const seen = new Set();
  return value.map(track => {
    const name = typeof track?.src === "string" && track.src.startsWith("/advent-audio/")
      ? track.src.slice("/advent-audio/".length)
      : "";
    if (!ADVENT_AUDIO_NAME.test(name) || seen.has(name)) {
      throw new SettingsValidationError("One of the Advent music files is not valid.");
    }
    seen.add(name);
    return {
      src: `/advent-audio/${name}`,
      name: displayFileName(track.name, "Uploaded audio")
    };
  });
}

function parseAdventCalendar(value, photos, tracks) {
  if (value === undefined) value = defaultAdventCalendar();
  if (!Array.isArray(value) || value.length !== ADVENT_DAYS) {
    throw new SettingsValidationError(`The Advent calendar must have exactly ${ADVENT_DAYS} days.`);
  }

  const availablePhotos = new Set(photos.map(photo => photo.src));
  const availableTracks = new Set(tracks.map(track => track.src));
  return value.map((day, index) => {
    if (!day || typeof day !== "object" || Array.isArray(day)) {
      throw new SettingsValidationError(`Advent day ${index + 1} is not valid.`);
    }

    const title = day.title === undefined ? "" : day.title;
    const message = day.message === undefined ? "" : day.message;
    const photoSrc = day.photoSrc === undefined ? "" : day.photoSrc;
    const videoSrc = day.videoSrc === undefined ? "" : day.videoSrc;
    const audioSrc = day.audioSrc === undefined ? "" : day.audioSrc;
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
    if (typeof audioSrc !== "string" || (audioSrc && !availableTracks.has(audioSrc))) {
      throw new SettingsValidationError(`Choose an uploaded music file for Advent day ${index + 1}.`);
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
    return { title: title.trim(), message: message.trim(), photoSrc, videoSrc, audioSrc, spotifyTrack };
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
  const used = new Set();
  if (settings.voiceMessageSrc) used.add(settings.voiceMessageSrc.slice("/memory-audio/".length));
  for (const track of settings.adventTracks || []) {
    if (typeof track?.src === "string" && track.src.startsWith("/advent-audio/")) {
      used.add(path.basename(track.src));
    }
  }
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
  "/media/present-snapchat.webp": "image/webp"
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

async function serveAdventAudio(request, response, name) {
  const content = await loadMemoryAudio(name);
  if (!content) return send(response, 404, "Not found.");

  const requestedRange = request.headers.range;
  const range = requestedRange ? parseVideoRange(requestedRange, content.length) : null;
  if (requestedRange && !range) {
    response.writeHead(416, {
      ...SECURITY_HEADERS,
      "Accept-Ranges": "bytes",
      "Content-Range": `bytes */${content.length}`
    });
    response.end();
    return;
  }

  const start = range ? range.start : 0;
  const end = range ? range.end : content.length - 1;
  const headers = {
    ...SECURITY_HEADERS,
    "Content-Type": MEMORY_AUDIO_TYPES[name.split(".")[1]],
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Length": end - start + 1
  };
  if (range) headers["Content-Range"] = `bytes ${start}-${end}/${content.length}`;
  response.writeHead(range ? 206 : 200, headers);
  response.end(request.method === "HEAD" ? "" : content.subarray(start, end + 1));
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
  "/tree-gifting.js": "text/javascript; charset=utf-8",
  "/present.js": "text/javascript; charset=utf-8",
  "/memory-ornament.js": "text/javascript; charset=utf-8",
  "/letter-video-player.js": "text/javascript; charset=utf-8",
  "/audio-player.js": "text/javascript; charset=utf-8",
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

  if (pathname === "/api/tree-presents" && request.method === "GET") {
    const tree = new URL(request.url, "http://localhost").searchParams.get("tree");
    if (tree !== "all" && tree !== SHARED_TREE_ID && !LEGACY_TREE_IDS.has(tree)) {
      send(response, 400, "Choose the shared Christmas tree.");
      return;
    }
    try {
      sendJson(response, 200, await readAllTreePresents());
    } catch (error) {
      console.error("Could not load presents for the Christmas tree:", error);
      send(response, 503, "The tree’s presents are not available right now.");
    }
    return;
  }

  if (pathname === "/api/tree-presents" && request.method === "POST") {
    if (request.headers["sec-fetch-site"] === "cross-site") {
      send(response, 403, "Presents can only be added from this Christmas room.");
      return;
    }
    if (!request.headers["content-type"]?.startsWith("application/json")) {
      send(response, 415, "Send the present as JSON.");
      return;
    }
    try {
      const input = parseTreePresent(await readRequestBody(request));
      if (!checkTreePostRateLimit(request, response)) return;
      sendJson(response, 201, await createTreePresent(input));
    } catch (error) {
      const isClientError = error instanceof SyntaxError || error instanceof SettingsValidationError;
      if (!isClientError) console.error("Could not add a present to the Christmas tree:", error);
      send(
        response,
        isClientError ? 400 : 500,
        isClientError
          ? error instanceof SyntaxError ? "That present couldn’t be read." : error.message
          : "Could not add a present to the Christmas tree."
      );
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
      const displayName = uploadedFileName(request, "Uploaded photo");
      await savePhoto(name, type, buffer);
      sendJson(response, 200, { src: `/photos/${name}`, name: displayName });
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

  if (pathname === "/api/advent-audio" && request.method === "POST") {
    if (!protectAdmin(request, response)) return;
    try {
      const buffer = await readBinaryBody(request, MAX_ADVENT_AUDIO_BYTES, "That music file is too big (25 MB max).");
      const type = sniffMemoryAudio(buffer);
      const displayName = uploadedFileName(request, "Uploaded audio");
      const extension = path.extname(displayName).slice(1).toLowerCase();
      if (!type || type !== extension || !MEMORY_AUDIO_TYPES[type]) {
        throw new SettingsValidationError("Please choose a supported audio file with its correct file extension.");
      }
      const name = `${crypto.randomBytes(8).toString("hex")}.${type}`;
      await saveMemoryAudio(name, type, buffer);
      sendJson(response, 200, { src: `/advent-audio/${name}`, name: displayName });
    } catch (error) {
      const isClientError = error instanceof SettingsValidationError;
      if (!isClientError) console.error("Could not save Advent music:", error);
      send(response, isClientError ? 400 : 500, isClientError ? error.message : "Could not save the Advent music.");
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

  if (pathname.startsWith("/advent-audio/") && (request.method === "GET" || request.method === "HEAD")) {
    const name = pathname.slice("/advent-audio/".length);
    if (!ADVENT_AUDIO_NAME.test(name)) return send(response, 404, "Not found.");
    try {
      await serveAdventAudio(request, response, name);
    } catch (error) {
      console.error("Could not load Advent music:", error.message);
      if (!response.headersSent) send(response, 503, "Advent music is not available right now.");
      else response.destroy();
    }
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
