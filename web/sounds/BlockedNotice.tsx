import { Button, Notice } from "../self";
import { t } from "../text";
import { speaker } from "./speaker";
import { useSpeaker } from "./use-sounds";

export function BlockedNotice() {
  const { isBlocked, isMuted } = useSpeaker();
  if (!isBlocked || isMuted) return null;
  return (
    <Notice
      tone="warning"
      icon="volume-x"
      action={
        <Button size="sm" onClick={speaker.unblock}>
          {t("sounds.enable")}
        </Button>
      }
    >
      {t("sounds.blocked")}
    </Notice>
  );
}
