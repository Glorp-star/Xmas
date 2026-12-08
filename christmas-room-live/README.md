# The Christmas room

A shared Christmas countdown with falling snow, a twinkling tree, and an owner-only
settings page at `/dev`. Edits are saved on the server and shown to every visitor.

## Run locally

Requires Node.js 18 or newer. No dependencies to install.

PowerShell:

```powershell
$env:DEV_PASSWORD = "choose-a-long-password"
npm start
```

macOS / Linux:

```bash
DEV_PASSWORD="choose-a-long-password" npm start
```

- `http://localhost:3000` shows the countdown.
- `http://localhost:3000/dev` opens the settings (username `admin`, or whatever `DEV_USER` is).
- `PORT` changes the listening port.

## What you can change at /dev

Date and time of day, both headings, the note, your Christmas-day message, an optional
button, photos, and videos. Add TikTok links or upload MP4 files up to 25 MB each (12 videos
total). Uploaded clips have custom play, seek, and mute controls without TikTok's social buttons.
Click an uploaded clip to expand it; its close button returns it to the letter and pauses
playback. Reorder videos in the letter, and use the letter preview's **Resize letter** control
to add space. Drag the bottom handle or use its arrow keys, confirm the size, then save to publish.
Add up to 33 photos; place them on the countdown page or letter (with size and tilt controls),
or attach one to an Advent door. A live
preview updates as you type, and `Ctrl/Cmd+S` saves.
During the final seven days, Santa’s sleigh travels from the North Pole to your home. When it
arrives, the envelope lands and opens to reveal the letter.
The countdown also has a side-mounted Advent button. Open it for a full-screen calendar with
21 date-numbered doors; one unlocks each day in the visitor’s local time zone. Set the first day
in `/dev`, then add a note, photo, MP4, or song to each door. Upload up to 21 MP3, M4A, WAV, Ogg,
or WebM audio files in the Advent music library, then choose a track for each door; the original
file names appear in the selectors. Audio files can be up to 25 MB each. The default calendar runs
from December 4 through Christmas Eve.
The letter shows a still Snapchat+ picture below its videos. Add optional custom text beneath the
picture in /dev; it does not flip or open.
The letter also has a memory ornament: add a note, choose one of your uploaded photos, and record
up to 30 seconds of audio in /dev or upload an audio file (3 MB maximum). The ornament opens to
show the keepsake.

On the countdown, visitors can click the room's large tree, pick a decoration, and leave a nickname
and message on one shared tree for Rayan and Perla. Tree posts are public to everyone, limited to six
per visitor address every ten minutes, and capped at 200 total. Older posts from the separate trees
are kept and shown together. Posts are stored in MongoDB when configured or in
`data/tree-presents.json` otherwise. Static exports include a read-only snapshot.

At countdown zero, the site plays the local **Jingle Bells** track on loop. If a browser blocks
autoplay, it shows a single button to start the song.

## Deploying

- Without MongoDB, settings, tree presents, and uploaded files live in `data/`; keep that folder on persistent storage.
- With MongoDB, settings, tree presents, photos, and voice messages are stored in the database, and uploaded videos use GridFS.
- Set `DEV_PASSWORD` in your host's environment and serve over HTTPS.
- Five wrong admin sign-ins from one address lock it out for a minute.
- `/healthz` returns `ok` for uptime checks.

## Free hosting (static copy)

Run `npm run export` to build a `dist` folder: the whole site as plain files, with your saved
wording, Advent calendar, present picture and text, photos, videos, Advent music, voice message,
shared tree posts, and countdown song. Tree posts in a static export are read-only. Upload it to a
free static host such as Cloudflare Pages (Workers & Pages >
Create > Drag and drop). To change things later, run `npm start`, edit at /dev, save, run
`npm run export` again and re-upload. You can also edit `settings.json` in `dist` with a text editor.

## Putting it online for free: Render + MongoDB Atlas

Render runs the site; MongoDB Atlas remembers your edits and photos (so nothing is lost when
Render restarts). Set `MONGODB_URI` and the server saves to MongoDB instead of files.

1. Atlas: create a free cluster, add a database user (simple letters+numbers password), allow
   access from anywhere (0.0.0.0/0), and copy the "Drivers" connection string
   (`mongodb+srv://...`), putting your password in place of `<password>`.
2. Put this folder on GitHub.
3. Render: New > Web Service > your repo. Build `npm install`, start `npm start`, Free instance.
4. Environment variables: `MONGODB_URI` (the string from step 1) and `DEV_PASSWORD` (a long password).
5. Open `https://your-name.onrender.com/dev`, sign in as `admin`, set things up, save.

Free Render sleeps after ~15 minutes of no visitors, so the first visit can take up to a minute.
A free uptime pinger aimed at `/healthz` every 5 to 10 minutes keeps it awake.

Advent music is uploaded to your server and plays with the browser’s native audio controls. No
third-party music account or API credentials are required. Previously saved Spotify embeds remain
supported.

Environment variables: `MONGODB_URI`, `MONGODB_DB` (default `christmas-room`), `DEV_USER`,
`DEV_PASSWORD`, `PORT`, `DATA_DIR` (only used without MongoDB).

## Background video

The page shows `media/poster.jpg` first. On desktop, visitors can choose **Play background video**
to download and loop `media/bg.mp4`; it pauses when they switch away from the tab. Small screens,
reduced-motion settings, and data-saver connections keep the still image. The bundled 62-second
background is 720p and about 3.2 MB. To swap in another clip, shrink it first, for example:

```
ffmpeg -i your_clip.mp4 -an -vf "scale=1280:-2,fps=24" -c:v libx264 -preset slow -crf 31 -movflags +faststart media/bg.mp4
```

The mini-player streams the MP3 tracks in `media/music/`; `music.json` stores their titles and
artists from the MP3 tags. Browsers may require a click before allowing audio playback.
