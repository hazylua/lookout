import { Button } from "../self";
import { t } from "../text";
import { speaker } from "./speaker";
import { useSpeaker } from "./use-sounds";

export function PreviewButton({
  sound,
  name,
  onProblem,
}: {
  sound: number;
  name: string;
  onProblem: (message: string | undefined) => void;
}) {
  const isPlaying = useSpeaker().previewed === sound;
  function play() {
    onProblem(undefined);
    speaker.preview(sound).catch((error: unknown) => {
      const isUnplayable = error instanceof DOMException && error.name === "EncodingError";
      onProblem(isUnplayable ? t("sounds.unplayable") : t("sounds.loadOneFailed"));
    });
  }
  return (
    <Button
      variant="icon"
      icon={isPlaying ? "square" : "play"}
      aria-label={isPlaying ? t("sounds.stop", { name }) : t("sounds.play", { name })}
      onClick={isPlaying ? speaker.stopPreview : play}
    />
  );
}
