import { type FormEvent, useId, useState } from "react";

import { MAX_STREAM_NAME_LENGTH, type Stream } from "../../shared/streams";
import { type RequestError, describeError, send } from "../api";
import { Button, Dialog, Field, Notice, TextInput } from "../self";
import { t } from "../text";
import { AddressField } from "./AddressField";
import { placeError } from "./rules";

type StreamFormProps = {
  stream?: Stream;
  onClose: () => void;
  onSaved: (stream: Stream) => void;
};

export function StreamForm({ stream, onClose, onSaved }: StreamFormProps) {
  const id = useId();
  const [name, setName] = useState(stream?.name ?? "");
  const [address, setAddress] = useState(stream?.address ?? "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<RequestError>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setError(undefined);
    const body = { name, address };
    const answer =
      stream === undefined
        ? await send<Stream>("POST", "/api/streams", body)
        : await send<Stream>("PATCH", `/api/streams/${stream.id}`, body);
    setSending(false);
    if (answer.ok) onSaved(answer.data);
    else setError(answer.error);
  }

  const place = error === undefined ? undefined : placeError(error);
  const message = error === undefined ? undefined : describeError(error);
  const nameError = place === "name" ? message : undefined;
  const addressError = place === "address" ? message : undefined;
  return (
    <Dialog
      title={stream === undefined ? t("streams.add") : t("streams.edit")}
      onClose={onClose}
      action={
        <Button type="submit" form={id} held="dialog.primary" aria-busy={sending || undefined}>
          {sending
            ? t("streams.checking")
            : stream === undefined
              ? t("streams.add")
              : t("shared.save")}
        </Button>
      }
    >
      <form id={id} className="form" onSubmit={(event) => void submit(event)}>
        <Field
          htmlFor={`${id}name`}
          label={t("streams.name")}
          error={nameError}
          errorId={`${id}name-error`}
        >
          <TextInput
            id={`${id}name`}
            value={name}
            maxLength={MAX_STREAM_NAME_LENGTH}
            autoComplete="off"
            aria-invalid={nameError !== undefined || undefined}
            aria-describedby={nameError && `${id}name-error`}
            onChange={(event) => setName(event.currentTarget.value)}
          />
        </Field>
        <AddressField
          id={`${id}address`}
          label={t("streams.address")}
          example="rtsp://user:password@192.168.1.20:554/stream1"
          address={address}
          error={addressError}
          onAddress={setAddress}
        />
        {place === "form" ? <Notice kind="failure">{message}</Notice> : null}
      </form>
    </Dialog>
  );
}
