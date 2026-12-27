import { type FormEvent, useEffect, useId, useRef, useState } from "react";

import type { RecorderCamera, Stream } from "../../shared/streams";
import { type RequestError, describeError, send } from "../api";
import { Button, Checkbox, Dialog, Notice } from "../self";
import { t } from "../text";
import { AddressField } from "./AddressField";
import { placeError } from "./rules";

type Row = RecorderCamera & {
  isChosen: boolean;
  isAdding: boolean;
  error?: RequestError | undefined;
};

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const [address, setAddress] = useState("");
  const [rows, setRows] = useState<readonly Row[]>();
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState<RequestError>();
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  const change = (channel: number, changes: Partial<Row>) =>
    setRows((before) =>
      before?.map((row) => (row.channel === channel ? { ...row, ...changes } : row)),
    );

  async function find() {
    const answer = await send<RecorderCamera[]>("POST", "/api/recorder", { address });
    if (!answer.ok) {
      setError(answer.error);
      return;
    }
    setRows(
      answer.data.map((camera) => ({
        ...camera,
        name: camera.name || t("streams.unnamed", { channel: camera.channel }),
        isChosen: camera.hasPicture && !camera.isAdded,
        isAdding: false,
      })),
    );
  }

  async function add(chosen: readonly Row[]) {
    let failed = false;
    for (const { channel, name } of chosen) {
      if (!isOpen.current) return;
      change(channel, { isAdding: true, error: undefined });
      // oxlint-disable-next-line no-await-in-loop -- streams keep the recorder's order
      const answer = await send<Stream>("POST", "/api/streams", { name, address, channel });
      failed ||= !answer.ok;
      change(channel, {
        isAdding: false,
        ...(answer.ok ? { isAdded: true, isChosen: false } : { error: answer.error }),
      });
    }
    if (!failed && isOpen.current) onClose();
  }

  const chosen = rows?.filter((row) => row.isChosen) ?? [];

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isBusy) return;
    setBusy(true);
    setError(undefined);
    await (rows === undefined ? find() : add(chosen));
    setBusy(false);
  }

  const place = error === undefined ? undefined : placeError(error);
  const message = error === undefined ? undefined : describeError(error);
  return (
    <Dialog
      title={t("streams.import")}
      onClose={onClose}
      action={
        <Button
          type="submit"
          form={id}
          held="dialog.primary"
          aria-busy={isBusy || undefined}
          disabled={rows !== undefined && chosen.length === 0}
        >
          {describeAction(rows === undefined, isBusy, chosen.length)}
        </Button>
      }
    >
      <form id={id} className="form" onSubmit={(event) => void submit(event)}>
        {rows === undefined ? (
          <AddressField
            id={`${id}address`}
            label={t("streams.recorderAddress")}
            example="rtsp://user:password@192.168.1.20:554/cam/realmonitor?channel=1&subtype=0"
            address={address}
            error={place === "address" ? message : undefined}
            onAddress={setAddress}
          />
        ) : (
          <ul className="import-list">
            {rows.map((row) => (
              <ImportRow
                key={row.channel}
                row={row}
                isLocked={isBusy}
                onChoose={(isChosen) => change(row.channel, { isChosen })}
              />
            ))}
          </ul>
        )}
        {place === "form" ? <Notice kind="failure">{message}</Notice> : null}
      </form>
    </Dialog>
  );
}

type ImportRowProps = { row: Row; isLocked: boolean; onChoose: (isChosen: boolean) => void };

function ImportRow({ row, isLocked, onChoose }: ImportRowProps) {
  return (
    <li className="import-row">
      <Checkbox
        isChecked={row.isChosen || row.isAdded}
        disabled={isLocked || row.isAdded}
        onChange={onChoose}
      >
        {row.name}
      </Checkbox>
      <span className="import-about">{describeRow(row)}</span>
      {row.error === undefined ? null : (
        <p className="stream-failure" role="alert">
          {describeError(row.error)}
        </p>
      )}
    </li>
  );
}

function describeRow({ isAdding, isAdded, hasPicture, width, height, fps }: Row): string {
  if (isAdding) return t("streams.adding");
  if (isAdded) return t("streams.added");
  if (!hasPicture) return t("streams.noPicture");
  const size = `${width}×${height}`;
  return fps === null ? size : `${size} · ${t("streams.fps", { fps })}`;
}

function describeAction(isFinding: boolean, isBusy: boolean, count: number): string {
  if (isFinding) return isBusy ? t("streams.finding") : t("streams.find");
  if (isBusy) return t("streams.adding");
  return count === 1 ? t("streams.addCamera") : t("streams.addCameras", { count });
}
