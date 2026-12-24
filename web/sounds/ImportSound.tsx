import { type ReactNode, useRef, useState } from "react";

import type { Sound } from "../../shared/sounds";
import { describeError, type RequestError, upload } from "../api";
import { Button, type ButtonProps } from "../self";
import { t } from "../text";

const ACCEPTED = "audio/*,.mp3,.wav,.ogg,.m4a";

type Problem = { file: string; error: RequestError };

export function useSoundImport(onImported: (sound: Sound) => void) {
  const input = useRef<HTMLInputElement>(null);
  const [isBusy, setBusy] = useState(false);
  const [problems, setProblems] = useState<readonly Problem[]>([]);

  async function importFiles(files: readonly File[]) {
    setBusy(true);
    setProblems([]);
    for (const file of files) {
      const path = `/api/sounds?name=${encodeURIComponent(file.name)}`;
      // oxlint-disable-next-line no-await-in-loop -- one upload at a time keeps errors in order
      const answer = await upload<Sound>(path, file);
      if (answer.ok) onImported(answer.data);
      else setProblems((before) => [...before, { file: file.name, error: answer.error }]);
    }
    setBusy(false);
  }

  const picker = (
    <input
      ref={input}
      type="file"
      accept={ACCEPTED}
      multiple
      hidden
      onChange={(event) => {
        const files = [...(event.currentTarget.files ?? [])];
        event.currentTarget.value = "";
        void importFiles(files);
      }}
    />
  );

  const button = (look: Pick<ButtonProps, "variant" | "size" | "icon">): ReactNode => (
    <Button {...look} aria-disabled={isBusy} onClick={() => !isBusy && input.current?.click()}>
      {isBusy ? t("sounds.importing") : t("sounds.import")}
    </Button>
  );

  const problem =
    problems.length === 0
      ? undefined
      : problems.map(({ file, error }) => (
          <span key={file} className="notice-line">
            {t("sounds.importFailed", { file, cause: describeError(error) })}
          </span>
        ));

  return { picker, button, problem };
}
