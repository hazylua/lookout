# lookout

Watches your cameras for movement in the zones you draw over the picture, and plays a sound when something is there. It runs on a computer at home and opens in any browser on the same network, phones included.

It's in development. So far you can add cameras, or import all of a recorder's, watch them live and draw zones over the picture. When something moves in a zone, it lights up, plays its sound on every open page and saves a picture of the moment. The architecture is in [docs/PLAN.md](docs/PLAN.md).

## Run it

You need [Bun](https://bun.sh) 1.4.5 or later and [ffmpeg](#install-ffmpeg).

```sh
bun install
bun run password
bun run start
```

`bun run password` asks for the password you'll sign in with, 15 characters or more. Without one, lookout answers only on this computer. Running it again changes the password and signs every browser out.

`bun run start` prints the addresses lookout answers on: `http://localhost:7878` on this computer, and one like `http://192.168.0.12:7878` for each network it's on.

`bun run dev` does the same for development: it restarts when the server's code changes and updates the open page when the app's does.

### On a phone

Connect the phone to the same Wi-Fi and open the second address. If it doesn't load, the computer's firewall is probably blocking it. Windows asks the first time; choose private networks.

lookout speaks plain HTTP, so the password can be read by someone listening on the same network. To use it away from home, connect through a VPN such as [Tailscale](https://tailscale.com). Don't forward its port on your router. To keep it to this computer, set `HOST=127.0.0.1`.

## Add a camera

Choose "Add stream" and paste the camera's RTSP address, with its user name and password:

```
rtsp://user:password@192.168.1.20:554/stream1
```

The camera's manual or app has the address. These are common ones:

| Camera or recorder  | Address after the host                                                    |
| ------------------- | ------------------------------------------------------------------------- |
| Dahua and Intelbras | `:554/cam/realmonitor?channel=1&subtype=0`, one `channel` for each camera |
| Hikvision           | `:554/Streaming/Channels/101`, `201` for the second camera                |
| TP-Link Tapo        | `:554/stream1`                                                            |

lookout tries TCP, then UDP, and says why when neither works. These three also have a small copy of the picture. lookout looks for movement in that one, which takes less work, if it has at least 8 pictures a second.

### Import a recorder's cameras

Choose "Import cameras" and paste the address of any one of them. lookout looks at the recorder's other channels and lists the ones that answer, so you can pick which to add. It works with addresses that have a channel number, such as the first two in the table. Dahua and Intelbras recorders also give the cameras' names and say which channels have no picture.

H.264 is shown as the camera sends it. lookout converts anything else to H.264 while someone watches, which keeps this computer busier. If your camera sends H.265, choosing H.264 in its settings avoids that, and lookout notices when the camera reconnects.

A browser that can't play the video gets still pictures instead, 10 a second.

Addresses are kept in `data/lookout.sqlite` with their passwords. The app and the log show them as `rtsp://•••:•••@192.168.1.20:554/stream1`. While ffmpeg runs, other programs on this computer can see the full address in its command line.

## Draw zones

Open a stream and choose "Draw zone". With "Polygon", select points around the area, then the first one again. With "Rectangle", drag across it.

In a drawn zone, drag a point to move it, a dot between two points to add one, or the zone itself to move it whole. Press a point twice to remove it. Everything is saved as you change it, and other open pages follow.

| Key       | While editing zones                                                              |
| --------- | -------------------------------------------------------------------------------- |
| Enter     | Finish the drawing                                                               |
| Backspace | Remove the drawing's last point                                                  |
| Esc       | Cancel the drawing, or clear the selection                                       |
| Delete    | Delete the focused point, or else the selected zone                              |
| Arrows    | Move the focused point, or else the selected zone, a little; with Shift, further |

## How a zone reacts

A zone fills with color while something moves in it, faster the more there is. When it's full it flashes, which is the alert, and then stays quiet for its "Seconds between alerts". Without movement it empties again. On the Streams page, the bar under a picture shows its fullest zone.

"Sensitivity" sets how different a pixel has to look, how much of the zone has to be different and how fast it fills:

| Sensitivity | Part of the zone that has to move | Seconds to fill at that much |
| ----------- | --------------------------------- | ---------------------------- |
| 0           | 20%                               | 2.5                          |
| 50          | 2%                                | 1.1                          |
| 100         | 0.2%                              | 0.5                          |

To set it, turn on "Show how much is moving" below the zones and walk through the picture. The number beside a zone is the part of it that moves now, and the one after it is where filling starts.

Light that changes slowly, the camera adjusting its exposure and its switch to night mode don't count as movement. Something that stops in a zone becomes part of the background after a few seconds.

lookout looks for movement with no page open too, up to 15 times a second.

## Sounds

Import MP3, WAV, OGG or M4A files in Settings or beside a zone's "Sound", then choose one for the zone. An alert plays it on every open lookout page.

- **The first click.** Browsers keep a page silent until someone clicks or taps on it. lookout shows "Your browser is blocking lookout's sounds" until then.
- **On a phone.** Keep lookout open and the screen on. A phone that locks or switches to another app stops the page, and its sounds with it.
- **Muting.** The speaker beside the name, or at the bottom of the sidebar, mutes only the device you're on. "Mute on all devices", on a stream's page, mutes that stream everywhere.

## Alerts

Every alert is saved with the picture that caused it, whether a page is open or not. Alerts lists them by day, with filters for stream, zone and tag, and a stream's page shows its last 6.

lookout deletes alerts after 30 days. To change that, go to Settings, Alerts. It never keeps more than the newest 20,000, which take around 1 GB.

## Install ffmpeg

lookout uses `ffmpeg` and `ffprobe`, which come together.

| System         | Command                      |
| -------------- | ---------------------------- |
| Windows        | `winget install Gyan.FFmpeg` |
| macOS          | `brew install ffmpeg`        |
| Debian, Ubuntu | `sudo apt install ffmpeg`    |

Open a new terminal afterwards, so it sees the new programs, and start lookout again. If they're installed somewhere the terminal doesn't look, set `FFMPEG_PATH` and `FFPROBE_PATH`.

## Settings

Set these in the environment, or in a `.env` file copied from [.env.example](.env.example).

| Variable       | Default   |                                                                          |
| -------------- | --------- | ------------------------------------------------------------------------ |
| `HOST`         | `0.0.0.0` | The address to answer on. `0.0.0.0` is every network this computer is on |
| `PORT`         | `7878`    |                                                                          |
| `DATA_DIR`     | `data`    | Where the database and the pictures are kept                             |
| `FFMPEG_PATH`  |           | The ffmpeg program, when it isn't on the `PATH`                          |
| `FFPROBE_PATH` |           | The same for ffprobe                                                     |

The terminal shows the addresses, then the log, one JSON object per line. The log goes to standard error, so `2> lookout.log` saves it.

`GET /health` says whether the database answers and which ffmpeg and ffprobe were found. It's HTTP 503 when the database doesn't answer.

## Code

| Folder   | Holds                                                                                                                                  |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `server` | The Bun server: startup, the database, the password, zones, movement detection, and the ffmpeg processes that read and convert streams |
| `web`    | The React app: its frame, pages, the player, the zone editor, SELF's components and the interface's text                               |
| `shared` | What both sides use: zone colors and limits, and the types they exchange                                                               |

`bun run verify` runs every check: types, lint, bucket boundaries, format and tests.

A database change is a new entry at the end of `server/app/migrations.ts`. Applied ones are never edited.

### Try it without a camera

[MediaMTX](https://github.com/bluenviron/mediamtx/releases) is an RTSP server in one file. Start it, then have ffmpeg play a video to it in a loop:

```sh
ffmpeg -re -stream_loop -1 -i video.mp4 -c copy -f rtsp rtsp://localhost:8554/test
```

Add `rtsp://localhost:8554/test` in lookout. To see it reconnect, stop ffmpeg and start it again. If the video isn't H.264, replace `-c copy` with `-c:v libx264 -preset veryfast -an`.

### Update SELF

The look comes from SELF, hazylua's design system, copied into `vendor/self-web/`. `DESIGN_SYSTEM_VERSION` has the version. To move to a newer one, check out its release tag in the designs repository, read its changelog from the current version on, then run:

```sh
scripts/update-self-web.sh <path to the designs checkout>
```

and apply what changed to `web/self/index.tsx`.

## License

The code is [MIT](LICENSE). `vendor/self-web/` keeps its own licenses, PolyForm Noncommercial 1.0.0 for code and CC BY-NC 4.0 for content, in that folder. Its fonts keep theirs.
