import type { RecorderCamera } from "../../shared/streams";
import type { ProbeResult } from "./probe";
import { readLogin } from "./rules/address";
import { answerDigestChallenge } from "./rules/digest";
import {
  findChannel,
  pickChannel,
  readChannelNames,
  readChannelsWithoutPicture,
} from "./rules/recorder";
import type { Source } from "./rules/video";

const ASKED_AT_ONCE = 2;
const GIVES_UP_AFTER_SILENT = 4;
const MOST_CHANNELS = 64;
const ANSWER_WITHIN_MS = 5000;
const ACCEPT_SELF_SIGNED = { rejectUnauthorized: false };
const NAMES_PATH = "/cgi-bin/configManager.cgi?action=getConfig&name=ChannelTitle";
const LOST_PICTURES_PATH = "/cgi-bin/eventManager.cgi?action=getEventIndexes&code=VideoLoss";

type FoundCamera = Omit<RecorderCamera, "isAdded">;
type Found = ProbeResult & { ok: true };

export async function searchRecorder(
  known: Found,
  probeChannel: (source: Source) => Promise<ProbeResult>,
  webPort = 80,
): Promise<FoundCamera[]> {
  const { address } = known.source;
  const knownChannel = findChannel(address);
  const ask = (path: string) => askDahua(address, webPort, path);
  const names = readChannelNames(await ask(NAMES_PATH));
  const withoutPicture =
    names.size > 0 ? readChannelsWithoutPicture(await ask(LOST_PICTURES_PATH)) : new Set<number>();
  const last = names.size > 0 ? Math.max(...names.keys()) : MOST_CHANNELS;
  const channels = Array.from({ length: Math.min(last, MOST_CHANNELS) }, (_, index) => index + 1);

  const cameras: FoundCamera[] = [];
  let silentInARow = 0;
  while (channels.length > 0) {
    const batch = channels.splice(0, ASKED_AT_ONCE);
    // oxlint-disable-next-line no-await-in-loop -- a recorder takes few connections at once
    const results = await Promise.all(
      batch.map((channel) =>
        channel === knownChannel
          ? known
          : probeChannel({ ...known.source, address: pickChannel(address, channel) }),
      ),
    );
    for (const [index, channel] of batch.entries()) {
      const result = results[index];
      silentInARow = result?.ok === true ? 0 : silentInARow + 1;
      if (result?.ok !== true) continue;
      const { codec, width, height, fps } = result.video;
      const name = names.get(channel) ?? "";
      const hasPicture = !withoutPicture.has(channel);
      cameras.push({ channel, name, codec, width, height, fps, hasPicture });
    }
    if (names.size === 0 && silentInARow >= GIVES_UP_AFTER_SILENT) break;
  }
  return cameras;
}

async function askDahua(address: string, webPort: number, path: string): Promise<string> {
  const { host, user, password } = readLogin(address);
  const options: BunFetchRequestInit = {
    redirect: "manual",
    signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
    tls: ACCEPT_SELF_SIGNED,
  };
  try {
    let url = `http://${host}:${webPort}${path}`;
    let refusal = await fetch(url, options);
    const secured = readRedirect(refusal, url);
    if (secured !== undefined) {
      url = secured + path;
      refusal = await fetch(url, options);
    }
    const authorization = answerDigestChallenge(refusal.headers.get("www-authenticate") ?? "", {
      method: "GET",
      path,
      user,
      password,
      clientNonce: crypto.randomUUID(),
    });
    if (refusal.status !== 401 || authorization === undefined) return "";
    const answer = await fetch(url, { ...options, headers: { Authorization: authorization } });
    return answer.ok ? await answer.text() : "";
  } catch {
    return "";
  }
}

function readRedirect(response: Response, from: string): string | undefined {
  const location = response.headers.get("location");
  if (location === null || response.status < 300 || response.status > 399) return undefined;
  const to = new URL(location, from);
  return to.hostname === new URL(from).hostname ? to.origin : undefined;
}
