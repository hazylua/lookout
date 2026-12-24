import { Button } from "../self";
import { t } from "../text";
import { speaker } from "./speaker";
import { useSpeaker } from "./use-sounds";

export function MuteButton({ look }: { look: "labeled" | "icon" }) {
  const { isMuted } = useSpeaker();
  const label = isMuted ? t("sounds.unmuteDevice") : t("sounds.muteDevice");
  const icon = isMuted ? "volume-x" : "volume-2";
  const toggle = () => speaker.setMuted(!isMuted);
  return look === "icon" ? (
    <Button variant="icon" icon={icon} aria-label={label} onClick={toggle} />
  ) : (
    <Button variant="ghost" size="sm" icon={icon} onClick={toggle}>
      {label}
    </Button>
  );
}
