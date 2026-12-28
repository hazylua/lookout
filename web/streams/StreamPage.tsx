import { useState } from "react";

import type { Stream } from "../../shared/streams";
import { describeError, type RequestError, send } from "../api";
import { RecentEvents } from "../events";
import { navigate } from "../navigation";
import { Button, ButtonLink, Dialog, EmptyState, Notice, Page, SectionPair } from "../self";
import { useShortcuts } from "../shortcuts";
import { t } from "../text";
import { useZoneEditor, ZoneLayer, ZoneSections, ZoneTools } from "../zones";
import { Player } from "./Player";
import { nameCodec } from "./rules";
import { StreamChip } from "./StreamChip";
import { StreamForm } from "./StreamForm";
import type { StreamList } from "./use-streams";

export function StreamPage({ id, list: { loaded, reload } }: { id: number; list: StreamList }) {
  if (loaded.state === "loading") return null;
  if (loaded.state === "failed") {
    return (
      <Page
        title={t("streams.title")}
        lead={
          <Notice kind="failure" title={t("streams.loadFailed")}>
            {describeError(loaded.error)}
          </Notice>
        }
      />
    );
  }
  const stream = loaded.streams.find((other) => other.id === id);
  if (stream === undefined) {
    return (
      <Page title={t("streams.title")}>
        <EmptyState
          icon="cctv"
          title={t("streams.gone")}
          action={<ButtonLink href="/">{t("streams.title")}</ButtonLink>}
        />
      </Page>
    );
  }
  return <LoadedStream key={stream.id} stream={stream} reload={reload} />;
}

function LoadedStream({ stream, reload }: { stream: Stream; reload: () => Promise<void> }) {
  const zones = useZoneEditor(stream.id);
  const [dialog, setDialog] = useState<"edit" | "delete">();
  const closeDialog = () => setDialog(undefined);
  useShortcuts(({ key }) => {
    if (key === "e" && zones.isEditing) zones.stopEditing();
    else if (key === "e") zones.edit();
    else if (key === "p" && !zones.isEditing) zones.edit("polygon");
    else if (key === "r" && !zones.isEditing) zones.edit("rectangle");
    else return false;
    return true;
  });
  return (
    <Page
      title={stream.name}
      width="full"
      back={{ href: "/", label: t("streams.title") }}
      actions={
        <>
          <Button
            variant="ghost"
            icon={stream.muted ? "volume-x" : "volume-2"}
            onClick={() =>
              void send("PATCH", `/api/streams/${stream.id}`, { muted: !stream.muted })
            }
          >
            {stream.muted ? t("streams.unmute") : t("streams.mute")}
          </Button>
          <Button variant="secondary" icon="pencil" onClick={() => setDialog("edit")}>
            {t("streams.edit")}
          </Button>
          <Button variant="ghost" onClick={() => setDialog("delete")}>
            {t("streams.delete")}
          </Button>
        </>
      }
      lead={stream.failure === undefined ? null : <FailureNotice stream={stream} />}
    >
      <SectionPair
        className="stream-view"
        data-editing={zones.isEditing}
        main={
          <>
            <Player stream={stream}>
              <ZoneLayer stream={stream.id} editor={zones} />
            </Player>
            <div className="stream-about">
              {zones.isEditing ? <ZoneTools editor={zones} /> : null}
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
            </div>
            {zones.isEditing ? null : <RecentEvents stream={stream.id} />}
          </>
        }
        side={<ZoneSections stream={stream.id} editor={zones} />}
      />
      {dialog === "edit" ? (
        <StreamForm
          stream={stream}
          onClose={closeDialog}
          onSaved={() => void reload().then(closeDialog)}
        />
      ) : null}
      {dialog === "delete" ? (
        <DeleteDialog stream={stream} zoneCount={zones.zones.length} onClose={closeDialog} />
      ) : null}
    </Page>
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

type DeleteDialogProps = { stream: Stream; zoneCount: number; onClose: () => void };

function DeleteDialog({ stream, zoneCount, onClose }: DeleteDialogProps) {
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
      {zoneCount === 0
        ? t("streams.deleteBody")
        : zoneCount === 1
          ? t("streams.deleteBodyWithZone")
          : t("streams.deleteBodyWithZones", { count: zoneCount })}
      {error === undefined ? null : <Notice kind="failure">{describeError(error)}</Notice>}
    </Dialog>
  );
}
