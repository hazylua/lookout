import { isZoneShape } from "../../shared/zones";
import { Button } from "../self";
import { t } from "../text";
import type { ZoneEditor } from "./use-zone-editor";

export function ZoneTools({ editor }: { editor: ZoneEditor }) {
  const { tool, pickTool, draft, setDraft, finish, stopEditing } = editor;
  const toggle = (next: "polygon" | "rectangle") => pickTool(tool === next ? "select" : next);
  return (
    <div className="zone-tools">
      <Button
        variant="secondary"
        size="sm"
        icon="pentagon"
        aria-pressed={tool === "polygon"}
        onClick={() => toggle("polygon")}
      >
        {t("zones.polygon")}
      </Button>
      <Button
        variant="secondary"
        size="sm"
        icon="square"
        aria-pressed={tool === "rectangle"}
        onClick={() => toggle("rectangle")}
      >
        {t("zones.rectangle")}
      </Button>
      {tool === "rectangle" ? <span className="zone-hint">{t("zones.rectangleHint")}</span> : null}
      {tool === "polygon" && !isZoneShape(draft) ? (
        <span className="zone-hint">{t("zones.polygonHint")}</span>
      ) : null}
      {draft.length > 0 ? (
        <Button variant="ghost" size="sm" onClick={() => setDraft(draft.slice(0, -1))}>
          {t("zones.removeLastPoint")}
        </Button>
      ) : null}
      {isZoneShape(draft) ? (
        <Button variant="secondary" size="sm" onClick={() => void finish(draft)}>
          {t("zones.finish")}
        </Button>
      ) : null}
      <Button className="zone-tools-end" size="sm" onClick={stopEditing}>
        {t("zones.done")}
      </Button>
    </div>
  );
}
