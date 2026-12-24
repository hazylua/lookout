import { send } from "../api";
import { Button } from "../self";
import { t } from "../text";

export function SignOutButton({ onSignedOut }: { onSignedOut: () => Promise<void> }) {
  return (
    <Button
      variant="secondary"
      onClick={() => void send("DELETE", "/api/session").then(onSignedOut)}
    >
      {t("session.signOut")}
    </Button>
  );
}
