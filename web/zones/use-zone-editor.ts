import { useState } from "react";

import { isZoneShape, type Point, type Zone, ZONE_DEFAULTS } from "../../shared/zones";
import { t } from "../text";
import { pickColor, pickLabel } from "./rules";
import { useZones } from "./use-zones";

export type Tool = "select" | "polygon" | "rectangle";

export type ZoneEditor = ReturnType<typeof useZoneEditor>;

export function useZoneEditor(streamId: number) {
  const list = useZones(streamId);
  const [isEditing, setEditing] = useState(false);
  const [selectedId, setSelectedId] = useState<number>();
  const [tool, setTool] = useState<Tool>("select");
  const [draft, setDraft] = useState<readonly Point[]>([]);
  const [removed, setRemoved] = useState<Zone>();
  const selected = isEditing ? list.zones.find((zone) => zone.id === selectedId) : undefined;

  function pickTool(next: Tool) {
    setTool(next);
    setDraft([]);
    if (next !== "select") setSelectedId(undefined);
  }

  function edit(next: Tool = "select") {
    setEditing(true);
    pickTool(next);
  }

  function stopEditing() {
    setEditing(false);
    setSelectedId(undefined);
    setRemoved(undefined);
    pickTool("select");
  }

  async function finish(points: readonly Point[]) {
    if (!isZoneShape(points)) return;
    pickTool("select");
    const zone = await list.add({
      ...ZONE_DEFAULTS,
      points,
      label: pickLabel(
        list.zones.map((other) => other.label),
        (number) => t("zones.newName", { number }),
      ),
      color: pickColor(list.zones.map((other) => other.color)),
    });
    if (zone !== undefined) setSelectedId(zone.id);
  }

  async function remove(zone: Zone) {
    if (await list.remove(zone.id)) {
      setRemoved(zone);
      setSelectedId(undefined);
    }
  }

  async function undoRemove() {
    if (removed === undefined) return;
    const { id: _, streamId: __, ...fields } = removed;
    const zone = await list.add(fields);
    if (zone === undefined) return;
    setRemoved(undefined);
    if (isEditing) setSelectedId(zone.id);
  }

  return {
    ...list,
    isEditing,
    edit,
    stopEditing,
    selected,
    select: setSelectedId,
    tool,
    pickTool,
    draft,
    setDraft,
    finish,
    remove,
    removed,
    undoRemove,
  };
}
