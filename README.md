# lookout

Watches your cameras for movement in the zones you draw over the picture, and plays a sound when something is there. It runs on a computer at home and opens in any browser on the same network, phones included.

It's in development. So far it has the server, the app's frame and the style sheet. Streams come next, then zones, motion detection, and sounds with an event log.

## Run it

You need [Bun](https://bun.sh) 1.4.5 or later and [ffmpeg](#install-ffmpeg).

```sh
bun install
bun run start
```

It prints the addresses it answers on: `http://localhost:4870` on this computer, and one like `http://192.168.0.12:4870` for each network it's on.

`bun run dev` does the same for development: it restarts when the server's code changes and updates the open page when the app's does.

### On a phone

Connect the phone to the same Wi-Fi and open the second address. If it doesn't load, the computer's firewall is probably blocking it. Windows asks the first time; choose private networks.

There is no sign-in, so anyone on the network can open lookout. Don't forward its port on your router. To keep it to this computer, set `HOST=127.0.0.1`.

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
| `PORT`         | `4870`    |                                                                          |
| `DATA_DIR`     | `data`    | Where the database is kept                                               |
| `FFMPEG_PATH`  |           | The ffmpeg program, when it isn't on the `PATH`                          |
| `FFPROBE_PATH` |           | The same for ffprobe                                                     |

`GET /health` says whether the database answers and which ffmpeg and ffprobe were found. It's HTTP 503 when the database doesn't answer.

## Code

| Folder            | Holds                                                                           |
| ----------------- | ------------------------------------------------------------------------------- |
| `src/app`         | Startup, the HTTP server and the browser app's frame                            |
| `src/media-tools` | Finding ffmpeg and ffprobe                                                      |
| `src/streams`     | The streams page                                                                |
| `src/shared`      | SELF's components in React, the zone colors, the database, the interface's text |

`bun run verify` runs every check: types, lint, bucket boundaries, format and tests.

A database change is a new entry at the end of `src/app/migrations.ts`. Applied ones are never edited.

### Update SELF

The look comes from SELF, hazylua's design system, copied into `vendor/self-web/`. `DESIGN_SYSTEM_VERSION` has the version. To move to a newer one, check out its release tag in the designs repository, read its changelog from the current version on, then run:

```sh
scripts/update-self-web.sh <path to the designs checkout>
```

and apply what changed to `src/shared/self.tsx`.

## License

The code is [MIT](LICENSE). `vendor/self-web/` keeps its own licenses, PolyForm Noncommercial 1.0.0 for code and CC BY-NC 4.0 for content, in that folder. Its fonts keep theirs.
