import { useState } from "react";

import type { Stream } from "../../shared/streams";
import { describeError, type RequestError, send } from "../api";
import { navigate } from "../navigation";
import { Button, Dialog, EmptyState, Notice, PageHead } from "../self";
import { t } from "../text";
import { Player } from "./Player";
import { nameCodec } from "./rules";
import { StreamChip } from "./StreamChip";
import { StreamForm } from "./StreamForm";
import type { StreamList } from "./use-streams";

export function StreamPage({ id, list: { loaded, reload } }: { id: number; list: StreamList }) {
  if (loaded.state === "loading") return null;
  if (loaded.state === "failed") {
    return (
      <Notice kind="failure" title={t("streams.loadFailed")}>
        {describeError(loaded.error)}
      </Notice>
    );
  }
  const stream = loaded.streams.find((other) => other.id === id);
  if (stream === undefined) return <EmptyState icon="cctv" title={t("streams.gone")} />;
  return <LoadedStream key={stream.id} stream={stream} reload={reload} />;
}

function LoadedStream({ stream, reload }: { stream: Stream; reload: () => Promise<void> }) {
  const [dialog, setDialog] = useState<"edit" | "delete">();
  const closeDialog = () => setDialog(undefined);
  return (
    <>
      <PageHead
        title={stream.name}
        back={{ href: "/", label: t("streams.title") }}
        actions={
          <>
            <Button variant="secondary" icon="pencil" onClick={() => setDialog("edit")}>
              {t("shared.edit")}
            </Button>
            <Button variant="ghost" onClick={() => setDialog("delete")}>
              {t("shared.delete")}
            </Button>
          </>
        }
      />
      {stream.failure === undefined ? null : <FailureNotice stream={stream} />}
      <Player stream={stream} />
      <div className="stream-facts">
        <StreamChip state={stream.state} />
        <span className="stream-format">
          {[
            nameCodec(stream.codec),
            `${stream.width}×${stream.height}`,
            ...(stream.fps === null ? [] : [t("streams.fps", { fps: stream.fps })]),
            stream.transport.toUpperCase(),
          ].join(" · ")}
        </span>
        <span className="stream-address">{stream.address}</span>
      </div>
      {stream.converted && stream.codec !== "h264" ? (
        <Notice tone="warning">{t("streams.converted")}</Notice>
      ) : null}
      {dialog === "edit" ? (
        <StreamForm
          stream={stream}
          onClose={closeDialog}
          onSaved={() => void reload().then(closeDialog)}
        />
      ) : null}
      {dialog === "delete" ? <DeleteDialog stream={stream} onClose={closeDialog} /> : null}
    </>
  );
}

function FailureNotice({ stream }: { stream: Stream }) {
  if (stream.failure === undefined) return null;
  return (
    <Notice
      kind="failure"
      tone={stream.state === "error" ? "danger" : "warning"}
      title={t(`streams.states.${stream.state}`)}
      action={
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void send("POST", `/api/streams/${stream.id}/retry`)}
        >
          {t("streams.retry")}
        </Button>
      }
    >
      {describeError(stream.failure)}
    </Notice>
  );
}

function DeleteDialog({ stream, onClose }: { stream: Stream; onClose: () => void }) {
  const [error, setError] = useState<RequestError>();
  async function remove() {
    const answer = await send("DELETE", `/api/streams/${stream.id}`);
    if (answer.ok) navigate("/");
    else setError(answer.error);
  }
  return (
    <Dialog
      title={t("streams.deleteTitle", { name: stream.name })}
      onClose={onClose}
      action={
        <Button variant="danger" held="dialog.primary" onClick={() => void remove()}>
          {t("streams.delete")}
        </Button>
      }
    >
      {t("streams.deleteBody")}
      {error === undefined ? null : <Notice kind="failure">{describeError(error)}</Notice>}
    </Dialog>
  );
}
