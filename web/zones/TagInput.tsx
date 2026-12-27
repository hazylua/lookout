import { useEffect, useState } from "react";

import { ZONE_LIMITS } from "../../shared/zones";
import { send } from "../api";
import { RemovableChip, TextInput } from "../self";
import { t } from "../text";
import { addTags } from "./rules";

type TagInputProps = {
  id: string;
  tags: readonly string[];
  onChange: (tags: readonly string[]) => void;
};

export function TagInput({ id, tags, onChange }: TagInputProps) {
  const [text, setText] = useState("");
  const [known, setKnown] = useState<readonly string[]>([]);
  useEffect(() => {
    void send<string[]>("GET", "/api/tags").then((answer) => {
      if (answer.ok) setKnown(answer.data);
    });
  }, []);

  function commit(entered: string) {
    setText("");
    const next = addTags(tags, entered);
    if (next !== tags) onChange(next);
  }

  return (
    <div className="tag-input">
      {tags.length === 0 ? null : (
        <div className="row wrap gap-2">
          {tags.map((tag) => (
            <RemovableChip
              key={tag}
              removeLabel={t("zones.removeTag", { tag })}
              onRemove={() => onChange(tags.filter((other) => other !== tag))}
            >
              {tag}
            </RemovableChip>
          ))}
        </div>
      )}
      <TextInput
        id={id}
        list={`${id}-known`}
        value={text}
        maxLength={ZONE_LIMITS.tag}
        autoComplete="off"
        disabled={tags.length >= ZONE_LIMITS.tags}
        enterKeyHint="done"
        onChange={(event) => {
          const { value } = event.currentTarget;
          const isPicked = known.includes(value) && !(event.nativeEvent as InputEvent).data;
          if (value.includes(",") || isPicked) commit(value);
          else setText(value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            commit(text);
          }
          if (event.key === "Backspace" && text === "" && tags.length > 0) {
            onChange(tags.slice(0, -1));
          }
        }}
        onBlur={() => commit(text)}
      />
      <datalist id={`${id}-known`}>
        {known
          .filter((tag) => !tags.includes(tag))
          .map((tag) => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
      </datalist>
    </div>
  );
}
