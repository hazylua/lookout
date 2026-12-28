import { useRef, useState } from "react";

import type { Stream } from "../../shared/streams";
import { useGlows } from "../activity";
import { describeError } from "../api";
import { navigate } from "../navigation";
import { Button, EmptyState, Icon, Notice, Page, part } from "../self";
import { t } from "../text";
import { thumbnailAddress } from "./Player";
import { ImportDialog } from "./ImportDialog";
import { StreamChip } from "./StreamChip";
import { StreamForm } from "./StreamForm";
import type { StreamList } from "./use-streams";

export function StreamsPage({ list: { loaded } }: { list: StreamList }) {
  const [dialog, setDialog] = useState<"add" | "import">();
  const closeDialog = () => setDialog(undefined);
  const actions = (
    <div className="row wrap gap-2">
      <Button variant="secondary" onClick={() => setDialog("import")}>
        {t("streams.import")}
      </Button>
      <Button icon="plus" onClick={() => setDialog("add")}>
        {t("streams.add")}
      </Button>
    </div>
  );
  const streams = loaded.state === "loaded" ? loaded.streams : [];
  return (
    <Page
      title={t("streams.title")}
      width="full"
      actions={streams.length > 0 ? actions : undefined}
      lead={
        loaded.state === "failed" ? (
          <Notice kind="failure" title={t("streams.loadFailed")}>
            {describeError(loaded.error)}
          </Notice>
        ) : null
      }
    >
      {loaded.state === "loaded" && streams.length === 0 ? (
        <EmptyState icon="cctv" title={t("streams.empty")} action={actions} />
      ) : null}
      {streams.length > 0 ? (
        <ul className="stream-tiles">
          {streams.map((stream) => (
            <StreamTile key={stream.id} stream={stream} />
          ))}
        </ul>
      ) : null}
      {dialog === "add" ? (
        <StreamForm onClose={closeDialog} onSaved={(stream) => navigate(`/streams/${stream.id}`)} />
      ) : null}
      {dialog === "import" ? <ImportDialog onClose={closeDialog} /> : null}
    </Page>
  );
}

function StreamTile({ stream }: { stream: Stream }) {
  const tile = useRef<HTMLLIElement>(null);
  useGlows(stream.id, (glows) => {
    const strongest = (kind: "level" | "flash") =>
      Math.max(0, ...[...glows.values()].map((glow) => glow[kind])).toFixed(3);
    tile.current?.style.setProperty("--level", strongest("level"));
    tile.current?.style.setProperty("--flash", strongest("flash"));
  });
  const thumbnail = thumbnailAddress(stream);
  return (
    <li ref={tile} {...part("work-grid-tile", "container")} className="stream-tile">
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
        <div className="stream-activity" />
      </div>
      <div className="stream-line">
        <a className="stream-link" href={`/streams/${stream.id}`}>
          {stream.name}
        </a>
        {stream.muted ? (
          <span className="stream-muted">
            <Icon scope="button" name="icon" glyph="volume-x" />
            <span className="visually-hidden">{t("streams.muted")}</span>
          </span>
        ) : null}
        <StreamChip state={stream.state} />
      </div>
      {stream.failure === undefined ? null : (
        <p className="stream-failure">{describeError(stream.failure)}</p>
      )}
    </li>
  );
}
