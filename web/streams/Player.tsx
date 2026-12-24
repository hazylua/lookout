import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";

import type { Stream } from "../../shared/streams";
import { describeError } from "../api";
import { Button } from "../self";
import { t } from "../text";
import { play, type Playback } from "./play";

const MJPEG_RETRY_MS = 3000;

/** The live picture, with `children` laid exactly over it. */
export function Player({ stream, children }: { stream: Stream; children?: ReactNode }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playback, setPlayback] = useState<Playback>({ state: "loading" });
  useEffect(() => {
    return video.current === null ? undefined : play(video.current, stream.id, setPlayback);
  }, [stream.id]);

  const isUnsupported = playback.state === "unsupported";
  return (
    <div
      className="screen"
      data-mode="dark"
      style={{ "--ratio": stream.width / stream.height } as CSSProperties}
    >
      <video
        ref={video}
        className="screen-picture"
        aria-label={stream.name}
        muted
        playsInline
        autoPlay
        hidden={isUnsupported}
        poster={thumbnailAddress(stream)}
      />
      {isUnsupported ? <MjpegPicture stream={stream} /> : null}
      {children}
      {playback.state === "loading" || playback.state === "waiting" ? (
        <output className="screen-status">
          {playback.state === "waiting" && playback.failure !== undefined
            ? describeError(playback.failure)
            : t("streams.loading")}
        </output>
      ) : null}
      {playback.state === "blocked" ? (
        <div className="screen-status">
          <Button icon="play" onClick={() => void video.current?.play()}>
            {t("streams.play")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function MjpegPicture({ stream }: { stream: Stream }) {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!failed) return;
    const timer = setTimeout(() => {
      setFailed(false);
      setAttempt((count) => count + 1);
    }, MJPEG_RETRY_MS);
    return () => clearTimeout(timer);
  }, [failed]);
  return (
    <img
      className="screen-picture"
      src={failed ? thumbnailAddress(stream) : `/api/streams/${stream.id}/mjpeg?attempt=${attempt}`}
      alt={stream.name}
      onError={() => setFailed(true)}
    />
  );
}

export function thumbnailAddress(stream: Stream): string | undefined {
  return stream.thumbnailAt === undefined
    ? undefined
    : `/api/streams/${stream.id}/thumbnail?at=${stream.thumbnailAt}`;
}
