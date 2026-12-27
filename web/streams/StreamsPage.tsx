import { useState } from "react";

import type { Stream } from "../../shared/streams";
import { describeError } from "../api";
import { navigate } from "../navigation";
import { Button, EmptyState, Icon, Notice, PageHead, part } from "../self";
import { t } from "../text";
import { thumbnailAddress } from "./Player";
import { StreamChip } from "./StreamChip";
import { StreamForm } from "./StreamForm";
import type { StreamList } from "./use-streams";

export function StreamsPage({ list: { loaded } }: { list: StreamList }) {
  const [adding, setAdding] = useState(false);
  const addButton = (
    <Button icon="plus" onClick={() => setAdding(true)}>
      {t("streams.add")}
    </Button>
  );
  const streams = loaded.state === "loaded" ? loaded.streams : [];
  return (
    <>
      <PageHead title={t("streams.title")} actions={streams.length > 0 ? addButton : undefined} />
      {loaded.state === "failed" ? (
        <Notice kind="failure" title={t("streams.loadFailed")}>
          {describeError(loaded.error)}
        </Notice>
      ) : null}
      {loaded.state === "loaded" && streams.length === 0 ? (
        <EmptyState icon="cctv" title={t("streams.empty")} action={addButton} />
      ) : null}
      {streams.length > 0 ? (
        <ul className="stream-tiles">
          {streams.map((stream) => (
            <StreamTile key={stream.id} stream={stream} />
          ))}
        </ul>
      ) : null}
      {adding ? (
        <StreamForm
          onClose={() => setAdding(false)}
          onSaved={(stream) => navigate(`/streams/${stream.id}`)}
        />
      ) : null}
    </>
  );
}

function StreamTile({ stream }: { stream: Stream }) {
  const thumbnail = thumbnailAddress(stream);
  return (
    <li {...part("work-grid-tile", "container")} className="stream-tile">
      <div className="stream-thumbnail" data-mode="dark" data-dimmed={stream.state !== "live"}>
        {thumbnail === undefined ? (
          <Icon scope="empty-state" name="icon" glyph="cctv" />
        ) : (
          <img
            src={thumbnail}
            alt=""
            style={{ aspectRatio: `${stream.width} / ${stream.height}` }}
          />
        )}
      </div>
      <div className="stream-line">
        <a className="stream-link" href={`/streams/${stream.id}`}>
          {stream.name}
        </a>
        <StreamChip state={stream.state} />
      </div>
      {stream.failure === undefined ? null : (
        <p className="stream-failure">{describeError(stream.failure)}</p>
      )}
    </li>
  );
}
