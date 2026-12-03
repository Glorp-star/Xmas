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
button, and photos: add pictures, then drag them around in the preview to place them on the
countdown page or on the letter (size and tilt sliders too). A live preview updates as you type, and `Ctrl/Cmd+S` saves.

## Deploying

- Settings live in `data/site-settings.json` and uploaded photos in `data/photos/`. Keep that folder on persistent storage.
- Set `DEV_PASSWORD` in your host's environment and serve over HTTPS.
- Five wrong admin sign-ins from one address lock it out for a minute.
- `/healthz` returns `ok` for uptime checks.

## Free hosting (static copy)

Run `npm run export` to build a `dist` folder: the whole site as plain files, with your saved
wording and photos. Upload it to a free static host such as Cloudflare Pages (Workers & Pages >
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

Environment variables: `MONGODB_URI`, `MONGODB_DB` (default `christmas-room`), `DEV_USER`,
`DEV_PASSWORD`, `PORT`, `DATA_DIR` (only used without MongoDB).

## Background video

The page plays `media/bg.mp4` (a muted 1080p loop) with `media/poster.jpg` as its still frame.
To swap in another clip, shrink it first so it loads fast, for example:

```
ffmpeg -i your_clip.mp4 -an -vf scale=1920:-2 -c:v libx264 -crf 27 -movflags +faststart media/bg.mp4
```

The mini-player streams the MP3 tracks in `media/music/`; `music.json` maps their filenames to
the song titles shown in the player. Browsers may require a click before allowing audio playback.
