// Builds a plain static copy of the site in ./dist for free hosts (Cloudflare Pages, Netlify, GitHub Pages).
// Run: npm run export   (uses your saved /dev settings and media, or the suggested wording if none)
const fs = require("node:fs");
const path = require("node:path");
const { readSettings, FAVICON } = require("./server.js");

async function exportSite() {
  const dataDirectory = process.env.DATA_DIR || path.join(__dirname, "data");
  const treePresentsFile = path.join(dataDirectory, "tree-presents.json");
  let treePresents;
  if (process.env.MONGODB_URI) {
    const { MongoClient } = require("mongodb");
    const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
    try {
      await client.connect();
      const database = client.db(process.env.MONGODB_DB || "christmas-room");
      const entries = await database.collection("treePresents")
        .find({})
        .sort({ createdAt: -1 })
        .limit(400)
        .toArray();
      treePresents = entries.map(({ _id, ...entry }) => ({ id: String(_id), ...entry }));
    } finally {
      await client.close();
    }
  } else {
    treePresents = fs.existsSync(treePresentsFile) ? JSON.parse(fs.readFileSync(treePresentsFile, "utf8")) : [];
  }
  if (!Array.isArray(treePresents)) throw new Error("Saved tree presents must be a JSON array.");
  treePresents.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const out = path.join(__dirname, "dist");
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, "media"), { recursive: true });
  fs.mkdirSync(path.join(out, "fonts"), { recursive: true });

  for (const file of ["index.html", "styles.css", "home.css", "present.js", "tree-gifting.js", "memory-ornament.js", "letter-video-player.js", "audio-player.js", "app.js"]) fs.copyFileSync(path.join(__dirname, file), path.join(out, file));
  fs.copyFileSync(path.join(__dirname, "fonts", "Allura-Regular.ttf"), path.join(out, "fonts", "Allura-Regular.ttf"));
  for (const file of ["bg.mp4", "poster.jpg", "present-snapchat.webp"]) fs.copyFileSync(path.join(__dirname, "media", file), path.join(out, "media", file));
  const musicSource = path.join(__dirname, "media", "music");
  const musicOutput = path.join(out, "media", "music");
  fs.mkdirSync(musicOutput, { recursive: true });
  const christmasSong = "Jingle Bells_spotdown.org.mp3";
  fs.copyFileSync(path.join(musicSource, christmasSong), path.join(musicOutput, christmasSong));

  const settings = readSettings();
  fs.writeFileSync(path.join(out, "settings.json"), `${JSON.stringify(settings, null, 2)}\n`);
  fs.writeFileSync(path.join(out, "favicon.svg"), FAVICON);
  fs.writeFileSync(path.join(out, "tree-presents.json"), `${JSON.stringify(treePresents, null, 2)}\n`);

  const photoSource = path.join(process.env.DATA_DIR || path.join(__dirname, "data"), "photos");
  if (fs.existsSync(photoSource)) {
    const used = new Set((settings.photos || []).map(photo => path.basename(photo.src)));
    fs.mkdirSync(path.join(out, "photos"), { recursive: true });
    for (const name of used) if (fs.existsSync(path.join(photoSource, name))) fs.copyFileSync(path.join(photoSource, name), path.join(out, "photos", name));
  }

  const videoSource = path.join(process.env.DATA_DIR || path.join(__dirname, "data"), "videos");
  const usedVideos = new Set((settings.letterVideos || [])
    .filter(video => video && video.type === "upload" && typeof video.src === "string")
    .map(video => path.basename(video.src)));
  for (const day of settings.adventCalendar || []) {
    if (typeof day?.videoSrc === "string" && day.videoSrc) usedVideos.add(path.basename(day.videoSrc));
  }
  if (usedVideos.size) {
    fs.mkdirSync(path.join(out, "videos"), { recursive: true });
    for (const name of usedVideos) {
      if (!/^[a-f0-9]{16}\.mp4$/.test(name)) throw new Error("An uploaded video reference is invalid.");
      const source = path.join(videoSource, name);
      if (!fs.existsSync(source)) throw new Error(`Could not find uploaded video ${name} in the local data folder.`);
      fs.copyFileSync(source, path.join(out, "videos", name));
    }
  }

  if (settings.voiceMessageSrc) {
    const audioName = path.basename(settings.voiceMessageSrc);
    if (!settings.voiceMessageSrc.startsWith("/memory-audio/") || !/^[a-f0-9]{16}\.(webm|mp3|wav|ogg|m4a)$/.test(audioName)) {
      throw new Error("The voice-message reference is invalid.");
    }
    const source = path.join(process.env.DATA_DIR || path.join(__dirname, "data"), "memory-audio", audioName);
    if (!fs.existsSync(source)) throw new Error(`Could not find voice message ${audioName} in the local data folder.`);
    fs.mkdirSync(path.join(out, "memory-audio"), { recursive: true });
    fs.copyFileSync(source, path.join(out, "memory-audio", audioName));
  }

  const adventTracks = new Map((settings.adventTracks || []).map(track => [track.src, track]));
  const usedAdventAudio = new Set();
  for (const day of settings.adventCalendar || []) {
    if (!day?.audioSrc) continue;
    const track = adventTracks.get(day.audioSrc);
    const audioName = path.basename(day.audioSrc);
    if (!track || !day.audioSrc.startsWith("/advent-audio/") ||
        !/^[a-f0-9]{16}\.(webm|mp3|wav|ogg|m4a)$/.test(audioName)) {
      throw new Error("An Advent music reference is invalid.");
    }
    usedAdventAudio.add(audioName);
  }
  if (usedAdventAudio.size) {
    const audioSource = path.join(process.env.DATA_DIR || path.join(__dirname, "data"), "memory-audio");
    const audioOutput = path.join(out, "advent-audio");
    fs.mkdirSync(audioOutput, { recursive: true });
    for (const name of usedAdventAudio) {
      const source = path.join(audioSource, name);
      if (!fs.existsSync(source)) throw new Error(`Could not find Advent music file ${name} in the local data folder.`);
      fs.copyFileSync(source, path.join(audioOutput, name));
    }
  }
  console.log("Done. Upload the contents of the dist folder to your host.");
}

exportSite().catch(error => {
  console.error("Static export failed:", error);
  process.exitCode = 1;
});
