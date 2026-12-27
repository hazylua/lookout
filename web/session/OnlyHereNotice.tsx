import { Notice } from "../self";
import { t } from "../text";

export function OnlyHereNotice() {
  return (
    <Notice title={t("session.onlyHere")} detail="bun run password">
      {t("session.setPassword")}
    </Notice>
  );
}
