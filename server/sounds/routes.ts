import type { ApiErrorCode } from "../../shared/api";
import { NO_SOUND, SOUND_LIMITS } from "../../shared/sounds";
import type { Gate } from "../auth";
import { done, readFields, readId, refuse, reply } from "../shared/http";
import type { SoundResult, Sounds } from "./flows";

const LONGEST_UPLOAD_SECONDS = 120;

const STATUSES: Partial<Record<ApiErrorCode, number>> = {
  soundMissing: 404,
  soundInUse: 409,
  soundSize: 413,
};

export function soundRoutes(sounds: Sounds, { protect }: Gate) {
  return {
    "/api/sounds": {
      GET: protect<"/api/sounds">(() => reply(sounds.list())),
      POST: protect<"/api/sounds">(async (request, server) => {
        if (Number(request.headers.get("content-length") ?? 0) > SOUND_LIMITS.bytes) {
          return refuseSound("soundSize");
        }
        server.timeout(request, LONGEST_UPLOAD_SECONDS);
        const name = new URL(request.url).searchParams.get("name") ?? "";
        return answer(await sounds.add(name, await request.bytes()), 201);
      }),
    },
    "/api/sounds/:id": {
      PATCH: protect<"/api/sounds/:id">(async (request) => {
        const { name } = await readFields(request);
        return answer(sounds.rename(readId(request.params.id) ?? 0, name), 200);
      }),
      DELETE: protect<"/api/sounds/:id">(async (request) => {
        const replacement = readReplacement(new URL(request.url).searchParams.get("replacement"));
        const code = await sounds.remove(readId(request.params.id) ?? 0, replacement);
        return code === undefined ? done() : refuseSound(code);
      }),
    },
    "/api/sounds/:id/file": {
      GET: protect<"/api/sounds/:id/file">(async (request) => {
        const sound = sounds.open(readId(request.params.id) ?? 0);
        if (sound === undefined || !(await sound.file.exists())) return refuseSound("soundMissing");
        return new Response(sound.file, {
          headers: {
            "Content-Type": sound.contentType,
            "Cache-Control": "private, max-age=31536000, immutable",
          },
        });
      }),
    },
  };
}

function readReplacement(text: string | null): number | null | undefined {
  if (text === null) return undefined;
  return text === NO_SOUND ? null : (readId(text) ?? 0);
}

function answer(result: SoundResult, status: number): Response {
  return result.ok ? reply(result.sound, { status }) : refuseSound(result.code);
}

function refuseSound(code: ApiErrorCode): Response {
  return refuse(STATUSES[code] ?? 422, code);
}
