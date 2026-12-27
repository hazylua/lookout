# Architecture

How lookout is put together, and why.

## Folders

```
server/            Bun process
  app/             startup, config, HTTP and WebSocket routes, migrations
  media-tools/     finding and running ffmpeg and ffprobe
  auth/            password, sessions, sign-in limits
  streams/         checking and storing streams, their processes, video for viewers
  zones/           zones and tags
  detection/       background, masks, motion, charge level
  live/            the /ws connections and who gets what
  sounds/          sound library
  events/          event log, snapshots, retention
  shared/          database, logs
web/               React app, bundled by Bun
  app/             frame, pages, routing by path
  self/            SELF's components in React
  text/            the interface's text, one file per language
  streams/ zones/ activity/ sounds/ events/ shortcuts/ media-tools/
shared/            used by both sides: protocol, palette, REST types
desktop/           the Windows app, in Rust: window, tray icon, starting the server
  package/         installer, portable version, their test
vendor/self-web/   SELF's stylesheets and fonts
data/              created when lookout runs, ignored by git
  lookout.sqlite
  sounds/  snapshots/  thumbnails/
```

Each folder inside `server/` and `web/` is one subject and exports what others may use from its `index`. `.dependency-cruiser.cjs` enforces that, and that `web/` never reaches into `server/`.

React and React DOM are the only runtime dependencies. Text lookup, input checks and routing are small functions in the repository.

## Processes

One Bun process runs everything, with up to two ffmpeg processes per stream:

| Process  | Runs                                              | Output                                                                        |
| -------- | ------------------------------------------------- | ----------------------------------------------------------------------------- |
| Detector | Always, also with no browser open                 | Raw YUV frames, 640 pixels wide, 15 a second, on stdout                       |
| Viewer   | While someone watches the stream, plus 10 seconds | Fragmented MP4 on stdout, copied without re-encoding when the source is H.264 |

Two processes instead of one with two outputs: opening or closing a viewer, or a transcode that falls behind, never restarts detection, and nothing is remuxed while nobody watches. The cost is a second RTSP connection to the camera while it's being watched. A camera that allows only one connection would need the single process; that isn't planned until one turns up.

Each process has a supervisor: `connecting`, `live`, `reconnecting`, `error`. It restarts after 1, 2, 4, 8, 16 and then every 30 seconds, and starts over at 1 after a minute without trouble. No output for 10 seconds counts as a failure. A wrong password or an unsupported codec goes to `error` and retries every 5 minutes, so a camera doesn't lock the account.

Shutting down asks every process to stop, and kills the ones still there after 3 seconds. If lookout itself crashes, ffmpeg's output pipe closes and it exits on its next write.

The detector can read a second, smaller stream of the same camera. Recorders and most cameras offer one, and decoding it costs far less than decoding the full picture only to shrink it. Adding a stream looks for it when the address has a known form (`subtype=0` becomes `subtype=1` on Dahua and Intelbras recorders, `Channels/101` becomes `Channels/102` on Hikvision) and saves it if it answers with at least 8 pictures a second. Otherwise the detector reads the main one. Some recorders send only 3, too few to see someone walk past.

## Sign-in

One password, as in the finances app:

- Settings asks for one of at least 15 characters. The database has its argon2id hash, which Bun has built in. Until there is one, lookout answers only on this computer. Setting the first one makes it answer on the network too, without a restart.
- Changing it needs the current one, and wrong ones count as failed sign-ins. `bun run password` sets a new one without it, for whoever forgot it and can use the computer.
- A session is 256 random bits in a cookie; the database has only their SHA-256. It lasts 14 days and is extended while it's used. A new password ends every session except the one it was set in.
- Sign-in stops for a while after 5 wrong passwords from one address in 15 minutes, or 30 in an hour from all.
- Everything needs a session, the video and `/ws` included, except the sign-in screen and `/health`.

lookout speaks plain HTTP, so on a network someone else can listen to, the password can be read on its way. For use away from home, put it behind a VPN such as Tailscale, never a forwarded port.

## Desktop app

The Windows app is a small Tauri program, `lookout.exe`, around the same server. `bun build --compile` packs the server and the page into `lookout-server.exe`, and ffmpeg comes along in its own folder.

- `lookout.exe` starts the server without a console, waits for `server.started` in its log and opens `http://127.0.0.1:7878` in WebView2. It restarts a server that ends by itself, after 1, 2, 4, 8, 16 and then every 30 seconds.
- The server ends when its input closes, which also happens when `lookout.exe` crashes. No server is left behind holding the port.
- Closing the window hides it. The page stays open, because it plays the sounds, and stops its video like any hidden page.
- The window gets in with `/desktop/:key`. The key is made at each start and handed to the server in `DESKTOP_KEY`. Whoever can read it could read `lookout.sqlite` too. Without it, changing the password on a phone would sign the hidden window out, and its sounds with it.
- The page can't call into Tauri. A link that leads elsewhere opens in the browser.
- Only one `lookout.exe` runs. Starting it again shows the window, and `--quit` ends it, which the installer uses.

It's Tauri and not Electron because Windows already has WebView2, while Electron would bring a second browser along.

## Video

`/ws/video/:streamId`, one per viewer:

1. A JSON message: `{"type":"video","mime":"video/mp4; codecs=\"avc1.640028\""}`, or `{"type":"waiting","failure":…}` while the camera doesn't answer.
2. The MP4 init segment.
3. Fragments, starting at the last keyframe.

ffmpeg cuts a fragment about every 200 ms, not one per keyframe, because cameras often send a keyframe only every 2 to 4 seconds and that would be the delay. The server keeps the fragments since the last keyframe in memory, so a new viewer starts at once.

The player removes what is more than 10 seconds old and jumps to the newest picture when it falls more than 1.5 seconds behind. A viewer whose connection can't keep up skips to the next keyframe.

H.265 and other codecs are transcoded to H.264 (`ultrafast`, `zerolatency`), and the stream says so. A browser without Media Source Extensions gets `/api/streams/:id/mjpeg`. iPhones have `ManagedMediaSource` instead since iOS 17.1, and the player uses that there.

**WebRTC** would bring the delay from about 1 second to about 0.3 and recover better on poor Wi-Fi. It needs a WebRTC server beside lookout, such as MediaMTX, because Bun has none, so that's another program to install and supervise. Fragmented MP4 is within the 2-second goal, so it stays.

## `/ws`

One per page. Text frames are JSON, binary frames are below. Integers are little-endian.

| Message   | Bytes                                                                                 |
| --------- | ------------------------------------------------------------------------------------- |
| `LEVELS`  | `1` u8, stream u16, count u8, then count × (zone u16, level u8)                       |
| `TRIGGER` | `2` u8, stream u16, zone u16, event u32, time f64 in Unix ms: 17 bytes                |
| `STATUS`  | `3` u8, stream u16, state u8 (0 connecting, 1 live, 2 reconnecting, 3 error): 4 bytes |

A level byte is the charge level × 255. A stream has at most 255 zones. Decoders reject an unknown type and a length that doesn't match.

- Client to server: `{"type":"subscribe","streams":[1,2]}`, which replaces the last list. `{"type":"debug","on":true}` asks for each zone's raw motion, 5 times a second.
- Server to client: `{"type":"changed","what":"zones","stream":1}`, so other tabs load it again. `what` can also be `streams`, `sounds` or `events`. `{"type":"debug","stream":1,"zones":[{"zone":4,"moving":0.03,"needed":0.02}]}` with the raw motion.

`LEVELS` goes only to subscribers of that stream, 15 times a second while a level is above 0, and once at 0. `TRIGGER` and `STATUS` go to every page, because every open page plays the sound.

## REST

JSON under `/api`: `streams`, `recorder`, `streams/:id/zones`, `zones`, `tags`, `sounds`, `events`, `events/filters`, `events/storage`. A sound is uploaded as the raw body, with its name in the query. Deleting a sound that zones use needs `?replacement=` with another sound's id or `none`. Errors are `{"error":{"code":"streams.unauthorized"}}`; the app has the words.

A stream's address leaves the server with its user name and password masked, in responses and logs. Requests that change something, and WebSockets, are refused when they come from another site's page.

## Data

| Table              | Columns                                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `streams`          | id, name, address, detection_address, transport, codec, width, height, fps, converted, muted, created_at         |
| `zones`            | id, stream_id, label, points (JSON, 0 to 1), color, sensitivity, cooldown_s, enabled, sound_id                   |
| `tags`             | id, name                                                                                                         |
| `zone_tags`        | zone_id, tag_id                                                                                                  |
| `sounds`           | id, name, file, format, created_at                                                                               |
| `events`           | id, stream_id, zone_id, stream_name, zone_label, color, points (JSON), tags (JSON), triggered_at, snapshot_bytes |
| `settings`         | key, value                                                                                                       |
| `sessions`         | token_hash, created_at, expires_at                                                                               |
| `sign_in_attempts` | id, address, succeeded, attempted_at                                                                             |
| `migrations`       | id, applied_at                                                                                                   |

Stream and zone ids are never used again after a delete and fit in 16 bits. An event keeps the names, tags and outline it was triggered with, so the log still reads right after a zone is renamed or deleted. Passwords in stream addresses are stored as they are, in `data/` only.

## Detection

The Y plane of a frame is its gray picture; halved, it's the 320 pixels wide one that detection reads. For each frame of a stream:

1. Take the difference from the background, a running average. A pixel that holds still joins it in about 5 seconds, one that keeps changing in about 30, so a parked car is soon forgotten and someone walking past leaves no trace.
2. Take away the change most of the picture shares, such as the camera's exposure. When 65% still differs, such as in the switch to night mode, start again from the new picture and wait 1.5 seconds.
3. For each zone, count the pixels of its mask that differ by more than its threshold. Below sensitivity 75 the differences are averaged with their neighbors first, which removes the camera's noise. The mask is made once, and again when the zone or the resolution changes.

Sensitivity sets the pixel threshold (40 to 6 of 255), the share of the zone that has to move (20% to 0.2%) and the time to fill (2.5 to 0.5 seconds), each step the same factor. Above that share the charge level rises, up to three times faster with more motion; below it, the level falls smoothly. At 1 the zone triggers, waits out its cooldown, at least a second, and starts again.

A frame takes 1 to 2 ms with four zones. A stream without zones that are on isn't compared at all.

These parts are plain functions of a frame, a state and the time passed, so tests run them on made-up frames.

## Alerts

At a trigger, the event is stored first, so its id goes out with the `TRIGGER` message, and the picture follows: ffmpeg turns the frame that triggered into a JPEG, one at a time, with at most 20 waiting. Files are `data/snapshots/<event id>.jpg`.

Events older than the kept time, and those past the newest 20,000, are deleted at startup, every hour and when the setting changes. Files without an event are deleted at startup.

Each page has one audio output and loads the sounds its zones use ahead of time. A zone's new alert stops its own last sound and leaves the others playing. Muting a device is stored in that browser, muting a stream in the database.

## Where this departs from the specification

- **Look.** SELF replaces Fluffy Companion's tokens. It lives in `vendor/self-web/`, not `web/src/styles/tokens.css`.
- **Network.** lookout answers on the local network once it has a password, not only on `localhost`, so a phone can open it.
- **Frames.** The detector's output is YUV at 640 pixels instead of gray at 320, so the snapshot saved with an alert is in color and is the very frame that triggered it.
- **Toast.** SELF has none. Its status message shows short results.
