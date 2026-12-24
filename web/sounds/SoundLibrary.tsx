import { type FormEvent, useId, useState } from "react";

import { NO_SOUND, type Sound, SOUND_LIMITS } from "../../shared/sounds";
import { describeError, type RequestError, send } from "../api";
import { Button, Dialog, EmptyState, Field, Notice, Section, Select, TextInput } from "../self";
import { t } from "../text";
import { useSoundImport } from "./ImportSound";
import { PreviewButton } from "./PreviewButton";
import { useSounds } from "./use-sounds";

type Opened = { dialog: "rename" | "delete"; sound: Sound };

export function SoundLibrary() {
  const { loaded, reload } = useSounds();
  const [opened, setOpened] = useState<Opened>();
  const [unplayed, setUnplayed] = useState<{ name: string; message: string }>();
  const importing = useSoundImport(() => void reload());
  const sounds = loaded.state === "loaded" ? loaded.sounds : [];
  const close = () => setOpened(undefined);
  return (
    <Section
      title={t("sounds.title")}
      titleId="sounds"
      body="flush"
      actions={
        sounds.length > 0 ? importing.button({ variant: "secondary", size: "sm" }) : undefined
      }
    >
      {importing.picker}
      {importing.problem === undefined ? null : <Notice kind="failure">{importing.problem}</Notice>}
      {unplayed === undefined ? null : (
        <Notice kind="failure" title={unplayed.name}>
          {unplayed.message}
        </Notice>
      )}
      {loaded.state === "failed" ? (
        <Notice kind="failure" title={t("sounds.loadFailed")}>
          {describeError(loaded.error)}
        </Notice>
      ) : null}
      {loaded.state === "loaded" && sounds.length === 0 ? (
        <EmptyState icon="volume-2" title={t("sounds.empty")} action={importing.button({})} />
      ) : null}
      <ul className="sound-list">
        {sounds.map((sound) => (
          <li key={sound.id} className="sound-row">
            <PreviewButton
              sound={sound.id}
              name={sound.name}
              onProblem={(message) =>
                setUnplayed(message === undefined ? undefined : { name: sound.name, message })
              }
            />
            <span className="sound-name">{sound.name}</span>
            <span className="sound-uses">{describeUses(sound)}</span>
            <Button
              variant="icon"
              icon="pencil"
              aria-label={t("sounds.renameNamed", { name: sound.name })}
              onClick={() => setOpened({ dialog: "rename", sound })}
            />
            <Button
              variant="icon"
              icon="trash"
              aria-label={t("sounds.deleteNamed", { name: sound.name })}
              onClick={() => setOpened({ dialog: "delete", sound })}
            />
          </li>
        ))}
      </ul>
      {opened?.dialog === "rename" ? <RenameDialog sound={opened.sound} onClose={close} /> : null}
      {opened?.dialog === "delete" ? (
        <DeleteDialog
          sound={sounds.find((sound) => sound.id === opened.sound.id) ?? opened.sound}
          others={sounds.filter((sound) => sound.id !== opened.sound.id)}
          onClose={close}
        />
      ) : null}
    </Section>
  );
}

function describeUses({ usedBy }: Sound): string {
  if (usedBy.length === 0) return "";
  return usedBy.length === 1
    ? t("sounds.usedByZone")
    : t("sounds.usedByZones", { count: usedBy.length });
}

function RenameDialog({ sound, onClose }: { sound: Sound; onClose: () => void }) {
  const id = useId();
  const [name, setName] = useState(sound.name);
  const [error, setError] = useState<RequestError>();
  async function rename(event: FormEvent) {
    event.preventDefault();
    const answer = await send("PATCH", `/api/sounds/${sound.id}`, { name });
    if (answer.ok) onClose();
    else setError(answer.error);
  }
  const message = error === undefined ? undefined : describeError(error);
  return (
    <Dialog
      title={t("sounds.rename")}
      onClose={onClose}
      action={
        <Button type="submit" form={`${id}form`} held="dialog.primary">
          {t("shared.save")}
        </Button>
      }
    >
      <form id={`${id}form`} noValidate onSubmit={(event) => void rename(event)}>
        <Field
          htmlFor={`${id}name`}
          label={t("sounds.name")}
          failing="can"
          error={message}
          errorId={`${id}error`}
        >
          <TextInput
            id={`${id}name`}
            value={name}
            maxLength={SOUND_LIMITS.name}
            autoComplete="off"
            aria-invalid={message !== undefined || undefined}
            aria-describedby={message && `${id}error`}
            onChange={(event) => setName(event.currentTarget.value)}
          />
        </Field>
      </form>
    </Dialog>
  );
}

type DeleteDialogProps = { sound: Sound; others: readonly Sound[]; onClose: () => void };

function DeleteDialog({ sound, others, onClose }: DeleteDialogProps) {
  const id = useId();
  const [replacement, setReplacement] = useState(NO_SOUND as string);
  const [error, setError] = useState<RequestError>();
  const isUsed = sound.usedBy.length > 0;
  async function remove() {
    const query = isUsed ? `?replacement=${replacement}` : "";
    const answer = await send("DELETE", `/api/sounds/${sound.id}${query}`);
    if (answer.ok) onClose();
    else setError(answer.error);
  }
  return (
    <Dialog
      title={t("sounds.deleteTitle", { name: sound.name })}
      onClose={onClose}
      action={
        <Button variant="danger" held="dialog.primary" onClick={() => void remove()}>
          {t("sounds.delete")}
        </Button>
      }
    >
      <div className="form">
        <span>{t("sounds.deleteBody")}</span>
        {isUsed ? (
          <>
            <ul className="sound-zones">
              {sound.usedBy.map(({ zone, stream }, index) => (
                // oxlint-disable-next-line react/no-array-index-key -- two zones can share both names
                <li key={index}>{t("sounds.usedBy", { zone, stream })}</li>
              ))}
            </ul>
            <Field
              htmlFor={`${id}replacement`}
              label={
                sound.usedBy.length === 1 ? t("sounds.replacementForOne") : t("sounds.replacement")
              }
            >
              <Select
                id={`${id}replacement`}
                value={replacement}
                onChange={(event) => setReplacement(event.currentTarget.value)}
              >
                <option value={NO_SOUND}>{t("zones.noSound")}</option>
                {others.map((other) => (
                  <option key={other.id} value={other.id}>
                    {other.name}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        ) : null}
        {error === undefined ? null : <Notice kind="failure">{describeError(error)}</Notice>}
      </div>
    </Dialog>
  );
}
