import { Button } from "../self";
import { t } from "../text";
import { toggleMute } from "./speaker";
import { useSpeaker } from "./use-sounds";

export function MuteButton({ look }: { look: "labeled" | "icon" }) {
  const { isMuted } = useSpeaker();
  const label = isMuted ? t("sounds.unmuteDevice") : t("sounds.muteDevice");
  const icon = isMuted ? "volume-x" : "volume-2";
  return look === "icon" ? (
    <Button variant="icon" icon={icon} aria-label={label} onClick={toggleMute} />
  ) : (
    <Button variant="ghost" size="sm" icon={icon} onClick={toggleMute}>
      {label}
    </Button>
  );
}
