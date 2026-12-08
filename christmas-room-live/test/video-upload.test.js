const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");

const legacyTikTokId = "7420000000000000000";
const password = "video-upload-test-password";
const authorization = `Basic ${Buffer.from(`admin:${password}`).toString("base64")}`;

let serverProcess;
let temporaryDirectory;
let baseUrl;

async function findAvailablePort() {
  const listener = net.createServer();
  await new Promise((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", resolve);
  });
  const { port } = listener.address();
  await new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
  return port;
}

async function waitForServer() {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (serverProcess.exitCode !== null || serverProcess.signalCode !== null) {
      throw new Error(`Test server exited with code ${serverProcess.exitCode}`);
    }
    try {
      const response = await fetch(`${baseUrl}/healthz`);
      if (response.ok) return;
    } catch (error) {
      if (error.cause?.code !== "ECONNREFUSED") throw error;
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error("Test server did not start");
}

before(async () => {
  temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "xmas-video-upload-"));
  const dataDirectory = path.join(temporaryDirectory, "data");
  fs.mkdirSync(dataDirectory);
  fs.writeFileSync(
    path.join(dataDirectory, "site-settings.json"),
    JSON.stringify({
      tiktoks: [legacyTikTokId],
      giftCardCode: "OLD-CARD-NUMBER",
      giftCardPin: "OLD-CARD-PIN"
    })
  );

  const port = await findAvailablePort();
  baseUrl = `http://127.0.0.1:${port}`;
  serverProcess = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
    env: {
      ...process.env,
      DATA_DIR: dataDirectory,
      DEV_PASSWORD: password,
      MONGODB_URI: "",
      PORT: String(port)
    },
    stdio: "ignore"
  });
  await waitForServer();
});

after(async () => {
  if (serverProcess && serverProcess.exitCode === null) {
    serverProcess.kill();
    await new Promise(resolve => serverProcess.once("exit", resolve));
  }
  if (temporaryDirectory) fs.rmSync(temporaryDirectory, { recursive: true, force: true });
});

test("uploads MP4s, preserves legacy TikToks, and streams byte ranges", async () => {
  const indexResponse = await fetch(`${baseUrl}/index.html`);
  assert.equal(indexResponse.status, 200);
  assert.match(indexResponse.headers.get("content-security-policy"), /https:\/\/open\.spotify\.com/);
  const indexHtml = await indexResponse.text();
  assert.match(indexHtml, /aria-label="Open the shared Christmas tree and leave a present"/);
  assert.match(indexHtml, /Jingle%20Bells_spotdown\.org\.mp3/);
  assert.match(indexHtml, /id="christmas-song"[^>]*loop/);
  assert.match(indexHtml, /id="countdown"[^>]*hidden/);
  assert.match(indexHtml, /id="countdown-footnote"[^>]*hidden/);
  assert.match(indexHtml, /id="delivery-tracker"/);
  assert.match(indexHtml, /id="delivery-route"/);
  assert.match(indexHtml, /id="delivery-sleigh"/);
  assert.match(indexHtml, /id="present-container"/);
  assert.match(indexHtml, /id="tree-hotspot"/);
  assert.match(indexHtml, /id="tree-dialog"/);
  assert.match(indexHtml, /id="tree-note-dialog"/);
  assert.match(indexHtml, /id="memory-ornament-container"/);
  assert.match(indexHtml, /id="background-video-toggle"/);
  assert.match(indexHtml, /id="advent-launcher"/);
  assert.match(indexHtml, /id="advent-room"/);
  assert.match(indexHtml, /id="advent-surprise"/);
  assert.match(indexHtml, /id="advent-surprise-home"/);
  assert.match(indexHtml, /src="\/present\.js"/);
  assert.match(indexHtml, /src="\/tree-gifting\.js"/);
  assert.match(indexHtml, /src="\/memory-ornament\.js"/);
  assert.match(indexHtml, /src="\/audio-player\.js"/);
  assert.doesNotMatch(indexHtml, /id="share-button"/);
  assert.doesNotMatch(indexHtml, /id="music-player"|id="music-reopen"/);

  const devPageResponse = await fetch(`${baseUrl}/dev`, { headers: { Authorization: authorization } });
  assert.equal(devPageResponse.status, 200);
  const devPageHtml = await devPageResponse.text();
  assert.match(devPageHtml, /src="\/audio-player\.js"/);
  assert.match(devPageHtml, /id="fill-advent-notes"/);

  const playerScriptResponse = await fetch(`${baseUrl}/letter-video-player.js`);
  assert.equal(playerScriptResponse.status, 200);
  assert.match(playerScriptResponse.headers.get("content-type"), /javascript/);
  const playerScript = await playerScriptResponse.text();
  assert.match(playerScript, /video\.addEventListener\("loadedmetadata", capturePosterFrame\)/);
  assert.match(playerScript, /bestPoster = canvas\.toDataURL/);
  assert.match(playerScript, /averageBrightness >= 20 && visibleRatio >= 0\.08/);

  const treeScriptResponse = await fetch(`${baseUrl}/tree-gifting.js`);
  assert.equal(treeScriptResponse.status, 200);
  assert.match(treeScriptResponse.headers.get("content-type"), /javascript/);
  const treeScript = await treeScriptResponse.text();
  assert.match(treeScript, /Rayan/);
  assert.match(treeScript, /Perla/);
  assert.match(treeScript, /tree: "shared"/);
  assert.doesNotMatch(treeScript, /Choose a tree/);
  assert.match(treeScript, /createTreePresent|api\/tree-presents/);

  const audioPlayerScriptResponse = await fetch(`${baseUrl}/audio-player.js`);
  assert.equal(audioPlayerScriptResponse.status, 200);
  assert.match(audioPlayerScriptResponse.headers.get("content-type"), /javascript/);
  const audioPlayerScript = await audioPlayerScriptResponse.text();
  assert.match(audioPlayerScript, /createCustomAudioPlayer/);
  assert.match(audioPlayerScript, /Seek in \$\{title\}/);

  const appScriptResponse = await fetch(`${baseUrl}/app.js`);
  assert.equal(appScriptResponse.status, 200);
  const appScript = await appScriptResponse.text();
  assert.match(appScript, /open\.spotify\.com\/embed\/track/);
  assert.match(appScript, /advent-audio/);
  assert.match(appScript, /createCustomAudioPlayer/);
  assert.match(appScript, /video\.preload = "none"/);
  assert.match(appScript, /visibilitychange/);
  assert.match(appScript, /holder\.classList\.add\("is-static", "is-video-loading"\)/);
  assert.match(appScript, /holder\.classList\.remove\("is-video-loading", "is-static"\)/);
  assert.doesNotMatch(appScript, /audius/i);

  const devScriptResponse = await fetch(`${baseUrl}/dev.js`);
  assert.equal(devScriptResponse.status, 200);
  const devScript = await devScriptResponse.text();
  assert.match(devScript, /createCustomAudioPlayer/);
  assert.match(devScript, /PREMADE_BEST_FRIEND_NOTES/);

  const letterStylesResponse = await fetch(`${baseUrl}/home.css`);
  assert.equal(letterStylesResponse.status, 200);
  const letterStyles = await letterStylesResponse.text();
  assert.match(letterStyles, /\.letter-tiktok\s*\{[^}]*position:\s*relative/);
  assert.match(letterStyles, /\.letter-video-poster\s*\{/);
  assert.match(letterStyles, /font-family:\s*"Allura"/);
  assert.match(letterStyles, /\.video-bg\.is-video-loading #yt-player\s*\{\s*opacity:\s*0;/);

  const adminStylesResponse = await fetch(`${baseUrl}/styles.css`);
  assert.equal(adminStylesResponse.status, 200);
  assert.match(await adminStylesResponse.text(), /\.pv-letter-frame \.pv-letter-content\s*\{[^}]*max-width:\s*none/);

  const letterFontResponse = await fetch(`${baseUrl}/fonts/Allura-Regular.ttf`);
  assert.equal(letterFontResponse.status, 200);
  assert.match(letterFontResponse.headers.get("content-type"), /font\/ttf/);
  assert.ok((await letterFontResponse.arrayBuffer()).byteLength > 0);

  const presentScriptResponse = await fetch(`${baseUrl}/present.js`);
  assert.equal(presentScriptResponse.status, 200);
  assert.match(presentScriptResponse.headers.get("content-type"), /javascript/);
  const presentScript = await presentScriptResponse.text();
  assert.match(presentScript, /createPresentPreview/);
  assert.doesNotMatch(presentScript, /rotateY|scratch|dialog/i);

  const memoryOrnamentScriptResponse = await fetch(`${baseUrl}/memory-ornament.js`);
  assert.equal(memoryOrnamentScriptResponse.status, 200);
  assert.match(memoryOrnamentScriptResponse.headers.get("content-type"), /javascript/);
  assert.match(await memoryOrnamentScriptResponse.text(), /createMemoryOrnament/);

  const presentImageResponse = await fetch(`${baseUrl}/media/present-snapchat.webp`, { method: "HEAD" });
  assert.equal(presentImageResponse.status, 200);
  assert.match(presentImageResponse.headers.get("content-type"), /image\/webp/);

  const songResponse = await fetch(`${baseUrl}/media/music/Jingle%20Bells_spotdown.org.mp3`, { method: "HEAD" });
  assert.equal(songResponse.status, 200);
  assert.match(songResponse.headers.get("content-type"), /audio\/mpeg/);

  const backgroundVideoResponse = await fetch(`${baseUrl}/media/bg.mp4`, { method: "HEAD" });
  assert.equal(backgroundVideoResponse.status, 200);
  assert.match(backgroundVideoResponse.headers.get("content-type"), /video\/mp4/);
  const backgroundVideoSize = Number(backgroundVideoResponse.headers.get("content-length"));
  assert.ok(backgroundVideoSize > 0 && backgroundVideoSize <= 4 * 1024 * 1024);

  const initialResponse = await fetch(`${baseUrl}/api/settings`);
  assert.equal(initialResponse.status, 200);
  const initialSettings = await initialResponse.json();
  assert.equal(initialSettings.presentText, "");
  assert.equal(initialSettings.giftCardCode, undefined);
  assert.equal(initialSettings.giftCardPin, undefined);
  assert.equal(initialSettings.memoryNote, "A little memory is waiting inside.");
  assert.equal(initialSettings.signatureClosing, "Love,");
  assert.equal(initialSettings.signatureName, "Santa Claus");
  assert.equal(initialSettings.memoryPhotoSrc, "");
  assert.equal(initialSettings.voiceMessageSrc, "");
  assert.match(initialSettings.adventStartDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(initialSettings.adventCalendar.length, 21);
  assert.equal(initialSettings.adventCalendar[0].spotifyTrack, null);
  assert.equal(initialSettings.adventCalendar[0].audioSrc, "");
  assert.deepEqual(initialSettings.adventTracks, []);
  assert.deepEqual(initialSettings.letterVideos, [{ type: "tiktok", id: legacyTikTokId }]);
  assert.equal(initialSettings.tiktoks, undefined);

  const removedAudiusEndpoint = await fetch(`${baseUrl}/api/audius/search?q=holiday`);
  assert.equal(removedAudiusEndpoint.status, 404);

  const mp4 = Buffer.alloc(32);
  mp4.writeUInt32BE(24, 0);
  mp4.write("ftyp", 4);
  mp4.write("isom", 8);

  const unauthorizedUpload = await fetch(`${baseUrl}/api/videos`, {
    method: "POST",
    body: mp4
  });
  assert.equal(unauthorizedUpload.status, 401);

  const uploadResponse = await fetch(`${baseUrl}/api/videos`, {
    method: "POST",
    headers: { Authorization: authorization },
    body: mp4
  });
  assert.equal(uploadResponse.status, 200);
  const uploaded = await uploadResponse.json();
  assert.match(uploaded.src, /^\/videos\/[a-f0-9-]+\.mp4$/);

  const rangeResponse = await fetch(`${baseUrl}${uploaded.src}`, {
    headers: { Range: "bytes=0-7" }
  });
  assert.equal(rangeResponse.status, 206);
  assert.equal(rangeResponse.headers.get("content-range"), `bytes 0-7/${mp4.length}`);
  assert.deepEqual(Buffer.from(await rangeResponse.arrayBuffer()), mp4.subarray(0, 8));

  const invalidUpload = await fetch(`${baseUrl}/api/videos`, {
    method: "POST",
    headers: { Authorization: authorization },
    body: Buffer.from("not an MP4")
  });
  assert.equal(invalidUpload.status, 400);

  const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(24, 1)]);
  const unauthorizedAudioUpload = await fetch(`${baseUrl}/api/memory-audio`, {
    method: "POST",
    body: webm
  });
  assert.equal(unauthorizedAudioUpload.status, 401);

  const audioUploadResponse = await fetch(`${baseUrl}/api/memory-audio`, {
    method: "POST",
    headers: { Authorization: authorization },
    body: webm
  });
  assert.equal(audioUploadResponse.status, 200);
  const uploadedAudio = await audioUploadResponse.json();
  assert.match(uploadedAudio.src, /^\/memory-audio\/[a-f0-9]{16}\.webm$/);

  const audioResponse = await fetch(`${baseUrl}${uploadedAudio.src}`);
  assert.equal(audioResponse.status, 200);
  assert.match(audioResponse.headers.get("content-type"), /audio\/webm/);
  assert.deepEqual(Buffer.from(await audioResponse.arrayBuffer()), webm);

  const mp3 = Buffer.from("ID3sample advent track");
  const adventAudioUploadResponse = await fetch(`${baseUrl}/api/advent-audio`, {
    method: "POST",
    headers: {
      Authorization: authorization,
      "X-Original-Filename": encodeURIComponent("Winter lights.mp3")
    },
    body: mp3
  });
  assert.equal(adventAudioUploadResponse.status, 200);
  const uploadedAdventTrack = await adventAudioUploadResponse.json();
  assert.equal(uploadedAdventTrack.name, "Winter lights.mp3");
  assert.match(uploadedAdventTrack.src, /^\/advent-audio\/[a-f0-9]{16}\.mp3$/);

  const adventAudioRangeResponse = await fetch(`${baseUrl}${uploadedAdventTrack.src}`, {
    headers: { Range: "bytes=0-4" }
  });
  assert.equal(adventAudioRangeResponse.status, 206);
  assert.equal(adventAudioRangeResponse.headers.get("content-range"), `bytes 0-4/${mp3.length}`);
  assert.deepEqual(Buffer.from(await adventAudioRangeResponse.arrayBuffer()), mp3.subarray(0, 5));

  const invalidAudioUpload = await fetch(`${baseUrl}/api/memory-audio`, {
    method: "POST",
    headers: { Authorization: authorization },
    body: Buffer.from("not audio")
  });
  assert.equal(invalidAudioUpload.status, 400);

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const photoUploadResponse = await fetch(`${baseUrl}/api/photos`, {
    method: "POST",
    headers: {
      Authorization: authorization,
      "X-Original-Filename": encodeURIComponent("Cabin at night.png")
    },
    body: png
  });
  assert.equal(photoUploadResponse.status, 200);
  const uploadedPhoto = await photoUploadResponse.json();
  assert.equal(uploadedPhoto.name, "Cabin at night.png");

  const settingsToSave = {
    ...initialSettings,
    photos: [{ src: uploadedPhoto.src, name: uploadedPhoto.name, page: "advent", x: 50, y: 50, w: 25, rot: 0 }],
    adventTracks: [uploadedAdventTrack],
    presentText: "A little surprise, just for you.",
    giftCardCode: "LEGACY-CARD-CODE",
    giftCardPin: "LEGACY-PIN",
    memoryNote: "A favorite Christmas morning.",
    signatureClosing: "Warm wishes,",
    signatureName: "Maya",
    voiceMessageSrc: uploadedAudio.src,
    adventCalendar: initialSettings.adventCalendar.map((day, index) => {
      if (index === 0) return {
        ...day,
        title: "A favorite memory",
        message: "You make every day brighter.",
        photoSrc: uploadedPhoto.src,
        videoSrc: "",
        audioSrc: uploadedAdventTrack.src
      };
      if (index === 1) return {
        ...day,
        videoSrc: uploaded.src,
        spotifyTrack: { id: "4uLU6hMCjMI75M1A2tKUQC", title: "Never Gonna Give You Up", artist: "Rick Astley" }
      };
      return day;
    }),
    letterVideos: [
      ...initialSettings.letterVideos,
      { type: "upload", src: uploaded.src, name: "holiday.mp4" }
    ]
  };
  const saveResponse = await fetch(`${baseUrl}/api/settings`, {
    method: "POST",
    headers: {
      Authorization: authorization,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(settingsToSave)
  });
  assert.equal(saveResponse.status, 200);

  const savedSettingsResponse = await fetch(`${baseUrl}/api/settings`);
  const savedSettings = await savedSettingsResponse.json();
  assert.equal(savedSettings.presentText, "A little surprise, just for you.");
  assert.equal(savedSettings.giftCardCode, undefined);
  assert.equal(savedSettings.giftCardPin, undefined);
  assert.equal(savedSettings.memoryNote, "A favorite Christmas morning.");
  assert.equal(savedSettings.signatureClosing, "Warm wishes,");
  assert.equal(savedSettings.signatureName, "Maya");
  assert.equal(savedSettings.voiceMessageSrc, uploadedAudio.src);
  assert.equal(savedSettings.adventCalendar[0].title, "A favorite memory");
  assert.equal(savedSettings.adventCalendar[0].photoSrc, uploadedPhoto.src);
  assert.equal(savedSettings.photos[0].name, "Cabin at night.png");
  assert.deepEqual(savedSettings.adventTracks, [uploadedAdventTrack]);
  assert.equal(savedSettings.adventCalendar[0].audioSrc, uploadedAdventTrack.src);
  assert.equal(savedSettings.adventCalendar[1].videoSrc, uploaded.src);
  assert.deepEqual(savedSettings.adventCalendar[1].spotifyTrack, {
    id: "4uLU6hMCjMI75M1A2tKUQC",
    title: "Never Gonna Give You Up",
    artist: "Rick Astley"
  });
  assert.deepEqual(savedSettings.letterVideos, settingsToSave.letterVideos);

  const invalidAdventResponse = await fetch(`${baseUrl}/api/settings`, {
    method: "POST",
    headers: {
      Authorization: authorization,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      ...savedSettings,
      adventCalendar: savedSettings.adventCalendar.map((day, index) => index === 0
        ? { ...day, photoSrc: "/photos/0123456789abcdef.jpg", videoSrc: "" }
        : day)
    })
  });
  assert.equal(invalidAdventResponse.status, 400);

  const invalidSpotifyTrackResponse = await fetch(`${baseUrl}/api/settings`, {
    method: "POST",
    headers: {
      Authorization: authorization,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      ...savedSettings,
      adventCalendar: savedSettings.adventCalendar.map((day, index) => index === 1
        ? { ...day, spotifyTrack: { id: "invalid", title: "Song", artist: "Artist" } }
        : day)
    })
  });
  assert.equal(invalidSpotifyTrackResponse.status, 400);

  const invalidAdventTrackResponse = await fetch(`${baseUrl}/api/settings`, {
    method: "POST",
    headers: {
      Authorization: authorization,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      ...savedSettings,
      adventCalendar: savedSettings.adventCalendar.map((day, index) => index === 0
        ? { ...day, audioSrc: "/advent-audio/not-a-track.mp3" }
        : day)
    })
  });
  assert.equal(invalidAdventTrackResponse.status, 400);

  const invalidPresentTextResponse = await fetch(`${baseUrl}/api/settings`, {
    method: "POST",
    headers: {
      Authorization: authorization,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ ...savedSettings, presentText: "x".repeat(1001) })
  });
  assert.equal(invalidPresentTextResponse.status, 400);
});

test("shared Christmas trees accept safe, rate-limited public presents", async () => {
  const allResponse = await fetch(`${baseUrl}/api/tree-presents?tree=all`);
  assert.equal(allResponse.status, 200);
  assert.deepEqual(await allResponse.json(), []);

  const legacyPosts = [
    {
      id: "aaaaaaaaaaaaaaaaaaaaaaaa",
      tree: "rayan",
      decoration: "star",
      name: "Old Rayan guest",
      message: "A note from the old Rayan tree.",
      style: "standard",
      createdAt: "2026-12-01T00:00:00.000Z"
    },
    {
      id: "bbbbbbbbbbbbbbbbbbbbbbbb",
      tree: "perla",
      decoration: "heart",
      name: "Old Perla guest",
      message: "A note from the old Perla tree.",
      style: "highlight",
      createdAt: "2026-12-02T00:00:00.000Z"
    }
  ];
  fs.writeFileSync(
    path.join(temporaryDirectory, "data", "tree-presents.json"),
    JSON.stringify(legacyPosts)
  );
  const migratedResponse = await fetch(`${baseUrl}/api/tree-presents?tree=shared`);
  assert.equal(migratedResponse.status, 200);
  const migrated = await migratedResponse.json();
  assert.deepEqual(migrated.map(entry => entry.tree), ["shared", "shared"]);

  const invalidTreeResponse = await fetch(`${baseUrl}/api/tree-presents?tree=unknown`);
  assert.equal(invalidTreeResponse.status, 400);

  const crossSiteResponse = await fetch(`${baseUrl}/api/tree-presents`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Sec-Fetch-Site": "cross-site"
    },
    body: JSON.stringify({
      tree: "shared",
      decoration: "gift",
      name: "Guest",
      message: "A happy holiday!",
      style: "standard",
      website: ""
    })
  });
  assert.equal(crossSiteResponse.status, 403);

  const invalidMessageResponse = await fetch(`${baseUrl}/api/tree-presents`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tree: "shared",
      decoration: "gift",
      name: "Guest",
      message: "Short",
      style: "standard",
      website: ""
    })
  });
  assert.equal(invalidMessageResponse.status, 400);

  const submitted = [];
  for (let index = 0; index < 6; index += 1) {
    const response = await fetch(`${baseUrl}/api/tree-presents`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tree: ["shared", "rayan", "perla"][index % 3],
        decoration: "gift",
        name: "Guest",
        message: "Happy holidays!",
        style: "standard",
        website: ""
      })
    });
    assert.equal(response.status, 201);
    const entry = await response.json();
    assert.match(entry.id, /^[a-f0-9]{24}$/);
    assert.equal(entry.name, "Guest");
    assert.equal(entry.message, "Happy holidays!");
    assert.equal(entry.tree, "shared");
    assert.equal("ip" in entry, false);
    submitted.push(entry);
  }

  const sharedResponse = await fetch(`${baseUrl}/api/tree-presents?tree=shared`);
  assert.equal(sharedResponse.status, 200);
  const sharedPosts = await sharedResponse.json();
  assert.equal(sharedPosts.length, 8);
  assert.deepEqual(sharedPosts.map(entry => entry.tree), Array(8).fill("shared"));
  const legacyAliasResponse = await fetch(`${baseUrl}/api/tree-presents?tree=rayan`);
  assert.equal(legacyAliasResponse.status, 200);
  assert.deepEqual(await legacyAliasResponse.json(), sharedPosts);

  const rateLimited = await fetch(`${baseUrl}/api/tree-presents`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tree: "perla",
      decoration: "gift",
      name: "Guest",
      message: "One more present!",
      style: "standard",
      website: ""
    })
  });
  assert.equal(rateLimited.status, 429);
  assert.ok(Number(rateLimited.headers.get("retry-after")) > 0);
});

test("static export includes referenced uploaded MP4s", () => {
  const exportDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "xmas-static-export-"));
  const dataDirectory = path.join(exportDirectory, "data");
  const videoName = "0123456789abcdef.mp4";
  const adventVideoName = "abcdef0123456789.mp4";
  const adventPhotoName = "1122334455667788.jpg";
  const audioName = "fedcba9876543210.webm";
  const adventTrackName = "0011223344556677.mp3";
  const videoBytes = Buffer.from("test video bytes");
  const audioBytes = Buffer.from("test voice message bytes");
  const adventTrackBytes = Buffer.from("ID3 test advent song");
  const fontBytes = Buffer.from("test font bytes");

  try {
    fs.mkdirSync(path.join(dataDirectory, "videos"), { recursive: true });
    fs.mkdirSync(path.join(dataDirectory, "memory-audio"), { recursive: true });
    fs.mkdirSync(path.join(dataDirectory, "photos"), { recursive: true });
    const musicDirectory = path.join(exportDirectory, "media", "music");
    fs.mkdirSync(musicDirectory, { recursive: true });
    const fontDirectory = path.join(exportDirectory, "fonts");
    fs.mkdirSync(fontDirectory, { recursive: true });
    fs.writeFileSync(path.join(fontDirectory, "Allura-Regular.ttf"), fontBytes);
    fs.writeFileSync(path.join(dataDirectory, "site-settings.json"), JSON.stringify({
      letterVideos: [{ type: "upload", src: `/videos/${videoName}`, name: "holiday.mp4" }],
      photos: [{ src: `/photos/${adventPhotoName}`, page: "advent", x: 50, y: 50, w: 25, rot: 0 }],
      adventTracks: [{ src: `/advent-audio/${adventTrackName}`, name: "Cozy evening.mp3" }],
      adventCalendar: Array.from({ length: 21 }, (_, index) => ({
        title: "",
        message: "",
        photoSrc: index === 0 ? `/photos/${adventPhotoName}` : "",
        videoSrc: index === 0 ? `/videos/${adventVideoName}` : "",
        audioSrc: index === 0 ? `/advent-audio/${adventTrackName}` : ""
      })),
      voiceMessageSrc: `/memory-audio/${audioName}`
    }));
    fs.writeFileSync(path.join(dataDirectory, "videos", videoName), videoBytes);
    fs.writeFileSync(path.join(dataDirectory, "videos", adventVideoName), Buffer.from("advent video bytes"));
    fs.writeFileSync(path.join(dataDirectory, "photos", adventPhotoName), Buffer.from("advent photo bytes"));
    fs.writeFileSync(path.join(dataDirectory, "memory-audio", audioName), audioBytes);
    fs.writeFileSync(path.join(dataDirectory, "memory-audio", adventTrackName), adventTrackBytes);
    fs.writeFileSync(path.join(dataDirectory, "tree-presents.json"), JSON.stringify([{
      id: "0123456789abcdef01234567",
      tree: "rayan",
      decoration: "gift",
      name: "Guest",
      message: "Happy holidays!",
      style: "standard",
      createdAt: "2026-12-07T00:00:00.000Z"
    }]));

    for (const file of ["server.js", "export.js"]) {
      fs.copyFileSync(path.join(__dirname, "..", file), path.join(exportDirectory, file));
    }
    fs.copyFileSync(path.join(__dirname, "..", "tree-gifting.js"), path.join(exportDirectory, "tree-gifting.js"));
    for (const file of ["index.html", "styles.css", "home.css", "present.js", "memory-ornament.js", "letter-video-player.js", "audio-player.js", "app.js"]) {
      fs.writeFileSync(path.join(exportDirectory, file), "");
    }
    for (const file of ["bg.mp4", "poster.jpg", "present-snapchat.webp"]) {
      fs.writeFileSync(path.join(exportDirectory, "media", file), "");
    }
    fs.writeFileSync(path.join(musicDirectory, "Jingle Bells_spotdown.org.mp3"), "test song bytes");

    const result = spawnSync(process.execPath, [path.join(exportDirectory, "export.js")], {
      cwd: exportDirectory,
      encoding: "utf8",
      env: { ...process.env, DATA_DIR: dataDirectory, MONGODB_URI: "" }
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(
      fs.readdirSync(path.join(exportDirectory, "dist", "videos")),
      [adventVideoName, videoName].sort()
    );
    assert.deepEqual(
      fs.readFileSync(path.join(exportDirectory, "dist", "videos", videoName)),
      videoBytes
    );
    assert.ok(fs.existsSync(path.join(exportDirectory, "dist", "audio-player.js")));
    assert.ok(fs.existsSync(path.join(exportDirectory, "dist", "tree-gifting.js")));
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(exportDirectory, "dist", "tree-presents.json"), "utf8")), [{
      id: "0123456789abcdef01234567",
      tree: "rayan",
      decoration: "gift",
      name: "Guest",
      message: "Happy holidays!",
      style: "standard",
      createdAt: "2026-12-07T00:00:00.000Z"
    }]);
    assert.equal(
      fs.readFileSync(path.join(exportDirectory, "dist", "videos", adventVideoName), "utf8"),
      "advent video bytes"
    );
    assert.equal(
      fs.readFileSync(path.join(exportDirectory, "dist", "photos", adventPhotoName), "utf8"),
      "advent photo bytes"
    );
    assert.deepEqual(
      fs.readFileSync(path.join(exportDirectory, "dist", "memory-audio", audioName)),
      audioBytes
    );
    assert.deepEqual(
      fs.readFileSync(path.join(exportDirectory, "dist", "advent-audio", adventTrackName)),
      adventTrackBytes
    );
    assert.equal(fs.existsSync(path.join(exportDirectory, "dist", "present.js")), true);
    assert.equal(fs.existsSync(path.join(exportDirectory, "dist", "memory-ornament.js")), true);
    assert.deepEqual(
      fs.readFileSync(path.join(exportDirectory, "dist", "fonts", "Allura-Regular.ttf")),
      fontBytes
    );
    assert.equal(fs.existsSync(path.join(exportDirectory, "dist", "media", "present-snapchat.webp")), true);
    assert.equal(
      fs.readFileSync(path.join(exportDirectory, "dist", "media", "music", "Jingle Bells_spotdown.org.mp3"), "utf8"),
      "test song bytes"
    );
    assert.deepEqual(fs.readdirSync(path.join(exportDirectory, "dist", "media", "music")), ["Jingle Bells_spotdown.org.mp3"]);
    assert.equal(fs.existsSync(path.join(exportDirectory, "dist", "music.json")), false);
  } finally {
    fs.rmSync(exportDirectory, { recursive: true, force: true });
  }
});
