import { useId, useState } from "react";

import { Field, Select } from "../self";
import { t } from "../text";
import { useSoundImport } from "./ImportSound";
import { PreviewButton } from "./PreviewButton";
import { useSounds } from "./use-sounds";

export function SoundField({
  soundId,
  onChange,
}: {
  soundId: number | null;
  onChange: (soundId: number | null) => void;
}) {
  const id = useId();
  const { loaded } = useSounds();
  const [unplayed, setUnplayed] = useState<{ sound: number; message: string }>();
  const importing = useSoundImport((sound) => onChange(sound.id));
  const sounds = loaded.state === "loaded" ? loaded.sounds : [];
  const chosen = sounds.find((sound) => sound.id === soundId);
  const error =
    importing.problem ?? (chosen?.id === unplayed?.sound ? unplayed?.message : undefined);
  return (
    <Field
      htmlFor={`${id}sound`}
      label={t("zones.sound")}
      error={error}
      errorId={`${id}error`}
      className="sound-field"
    >
      <div className="sound-choice">
        <Select
          id={`${id}sound`}
          value={chosen?.id ?? ""}
          aria-describedby={error === undefined ? undefined : `${id}error`}
          onChange={(event) => onChange(Number(event.currentTarget.value) || null)}
        >
          <option value="">{t("zones.noSound")}</option>
          {sounds.map((sound) => (
            <option key={sound.id} value={sound.id}>
              {sound.name}
            </option>
          ))}
        </Select>
        {chosen === undefined ? null : (
          <PreviewButton
            sound={chosen.id}
            name={chosen.name}
            onProblem={(message) =>
              setUnplayed(message === undefined ? undefined : { sound: chosen.id, message })
            }
          />
        )}
      </div>
      <div>{importing.button({ variant: "secondary", size: "sm" })}</div>
      {importing.picker}
    </Field>
  );
}
