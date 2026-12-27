import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import { ZONE_COLORS } from "../../shared/palette";
import { type Point, type Zone, ZONE_LIMITS } from "../../shared/zones";
import { type Glow, useGlows } from "../activity";
import { t } from "../text";
import {
  clampPoint,
  drawRectangle,
  findEdgeMiddles,
  findHighestPoint,
  insertPoint,
  movePoint,
  moveShapeInsidePicture,
  removePoint,
} from "./rules";
import type { ZoneEditor } from "./use-zone-editor";

const CLOSING_DISTANCE = { mouse: 14, touch: 26 };
const STILL_DISTANCE = 4;
const DOUBLE_PRESS_MS = 400;
const NUDGE = 0.004;
const BIG_NUDGE = 0.03;
const NUDGES: Readonly<Record<string, Point>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

type Drag = {
  kind: "shape" | "point" | "rectangle";
  id?: number;
  index: number;
  start: Point;
  points: readonly Point[];
  moved: boolean;
};

export function ZoneLayer({ stream, editor }: { stream: number; editor: ZoneEditor }) {
  const { zones, isEditing, selected, select, tool, draft, setDraft, finish, change } = editor;
  const layer = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag>();
  const [pointer, setPointer] = useState<Point>();
  useZoneKeys(editor);
  useGlows(stream, (glows) => {
    for (const shape of layer.current?.querySelectorAll<SVGGElement>("[data-zone]") ?? []) {
      paintGlow(shape, glows.get(Number(shape.dataset["zone"])));
    }
  });

  function locate(event: ReactPointerEvent): Point {
    const box = layer.current?.getBoundingClientRect() ?? new DOMRect(0, 0, 1, 1);
    return [(event.clientX - box.x) / box.width, (event.clientY - box.y) / box.height];
  }

  function measure([ax, ay]: Point, [bx, by]: Point): number {
    const box = layer.current?.getBoundingClientRect() ?? new DOMRect(0, 0, 1, 1);
    return Math.hypot((ax - bx) * box.width, (ay - by) * box.height);
  }

  function begin(event: ReactPointerEvent, next: Omit<Drag, "start" | "moved">) {
    if (event.button !== 0) return;
    event.stopPropagation();
    layer.current?.setPointerCapture(event.pointerId);
    setDrag({ ...next, start: locate(event), moved: false });
  }

  function onPointerDown(event: ReactPointerEvent) {
    if (!isEditing || event.button !== 0) return;
    if (tool === "rectangle") begin(event, { kind: "rectangle", index: 0, points: [] });
    if (tool === "select") select(undefined);
  }

  function onPointerMove(event: ReactPointerEvent) {
    if (!isEditing) return;
    const spot = locate(event);
    if (tool === "polygon") setPointer(clampPoint(spot));
    if (drag === undefined) return;
    if (!drag.moved && measure(drag.start, spot) < STILL_DISTANCE) return;
    setDrag({ ...drag, moved: true, points: reshape(drag, spot) });
  }

  function reshape(moving: Drag, spot: Point): readonly Point[] {
    if (moving.kind === "rectangle") return drawRectangle(moving.start, spot);
    if (moving.kind === "point") return movePoint(moving.points, moving.index, spot);
    const zone = zones.find((other) => other.id === moving.id);
    const [startX, startY] = moving.start;
    return moveShapeInsidePicture(zone?.points ?? [], [spot[0] - startX, spot[1] - startY]);
  }

  function onPointerUp(event: ReactPointerEvent) {
    if (drag !== undefined) {
      setDrag(undefined);
      if (drag.kind === "rectangle") void finish(drag.points);
      else if (drag.moved && drag.id !== undefined) change(drag.id, { points: drag.points });
      return;
    }
    if (isEditing && tool === "polygon" && event.button === 0) addToDraft(event);
  }

  function addToDraft(event: ReactPointerEvent) {
    const spot = clampPoint(locate(event));
    const [first] = draft;
    const last = draft.at(-1);
    const near = event.pointerType === "mouse" ? CLOSING_DISTANCE.mouse : CLOSING_DISTANCE.touch;
    const closes = first !== undefined && draft.length >= 3 && measure(first, spot) <= near;
    const repeats = last !== undefined && measure(last, spot) < STILL_DISTANCE;
    if (closes || (repeats && draft.length >= 3)) void finish(draft);
    else if (!repeats && draft.length < ZONE_LIMITS.points) setDraft([...draft, spot]);
  }

  const shown = zones.map((zone) =>
    drag?.id === zone.id && drag.points.length > 0 ? { ...zone, points: drag.points } : zone,
  );
  const shownSelected = shown.find((zone) => zone.id === selected?.id);
  const outline = drag?.kind === "rectangle" ? drag.points : draft;
  const isDrawing = isEditing && tool !== "select";

  return (
    <div
      ref={layer}
      className="zone-layer"
      data-tool={isEditing ? tool : "none"}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(undefined)}
      onPointerLeave={() => setPointer(undefined)}
    >
      <svg className="zone-shapes" viewBox="0 0 1000 1000" preserveAspectRatio="none">
        <title>{t("zones.title")}</title>
        {[...shown]
          .toSorted((a, b) => Number(a.id === selected?.id) - Number(b.id === selected?.id))
          .map((zone) => (
            <ZoneShape
              key={zone.id}
              zone={zone}
              isSelected={zone.id === selected?.id}
              isEditable={isEditing && !isDrawing}
              onPointerDown={(event) => {
                select(zone.id);
                begin(event, { kind: "shape", id: zone.id, index: 0, points: zone.points });
              }}
              onSelect={() => select(zone.id)}
            />
          ))}
        {outline.length === 0 ? null : (
          <polyline
            className="zone-draft"
            points={write([...outline, ...draftEnd(tool, outline, pointer)])}
          />
        )}
      </svg>
      {shown.map((zone) => {
        const [x, y] = findHighestPoint(zone.points);
        return (
          <span
            key={zone.id}
            className="zone-name"
            style={place([x, y], zone)}
            data-below={y < 0.08}
            data-disabled={!zone.enabled}
          >
            {zone.label}
          </span>
        );
      })}
      {tool === "polygon"
        ? draft.map((point, index) => (
            <span
              // oxlint-disable-next-line react/no-array-index-key -- a draft's points keep their order
              key={index}
              className="zone-draft-point"
              data-closes={index === 0 && draft.length >= 3}
              style={place(point)}
            />
          ))
        : null}
      {shownSelected === undefined || isDrawing ? null : (
        <ZonePoints
          zone={shownSelected}
          onReshape={(points) => change(shownSelected.id, { points })}
          onGrab={(event, points, index) =>
            begin(event, { kind: "point", id: shownSelected.id, index, points })
          }
        />
      )}
    </div>
  );
}

function ZoneShape({
  zone,
  isSelected,
  isEditable,
  onPointerDown,
  onSelect,
}: {
  zone: Zone;
  isSelected: boolean;
  isEditable: boolean;
  onPointerDown: (event: ReactPointerEvent) => void;
  onSelect: () => void;
}) {
  const points = write(zone.points);
  const shape = {
    className: "zone-shape",
    points,
    "data-disabled": !zone.enabled,
    "data-selected": isSelected,
  };
  const body = isEditable ? (
    <polygon
      {...shape}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a button can't be a shape in an SVG
      role="button"
      tabIndex={0}
      aria-label={zone.label}
      aria-pressed={isSelected}
      onPointerDown={onPointerDown}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
    />
  ) : (
    <polygon {...shape} />
  );
  return (
    <g data-zone={zone.id} style={{ "--zone-color": ZONE_COLORS[zone.color] } as CSSProperties}>
      <polygon className="zone-halo zone-halo-wide" points={points} />
      <polygon className="zone-halo" points={points} />
      {body}
    </g>
  );
}

function paintGlow(shape: SVGGElement, glow: Glow = { level: 0, flash: 0 }) {
  shape.style.setProperty("--level", glow.level.toFixed(3));
  shape.style.setProperty("--flash", glow.flash.toFixed(3));
}

type ZonePointsProps = {
  zone: Zone;
  onReshape: (points: readonly Point[]) => void;
  onGrab: (event: ReactPointerEvent, points: readonly Point[], index: number) => void;
};

function ZonePoints({ zone, onReshape, onGrab }: ZonePointsProps) {
  const { points } = zone;
  const lastPress = useRef({ index: -1, time: 0 });
  const edgeMiddles = points.length < ZONE_LIMITS.points ? findEdgeMiddles(points) : [];
  function press(event: ReactPointerEvent, index: number) {
    const { index: lastIndex, time } = lastPress.current;
    const isDouble = lastIndex === index && event.timeStamp - time < DOUBLE_PRESS_MS;
    lastPress.current = isDouble ? { index: -1, time: 0 } : { index, time: event.timeStamp };
    if (!isDouble) {
      onGrab(event, points, index);
      return;
    }
    event.stopPropagation();
    onReshape(removePoint(points, index));
  }
  function editByKey(event: ReactKeyboardEvent, index: number) {
    const direction = NUDGES[event.key];
    const removes = event.key === "Delete" || event.key === "Backspace";
    const point = points[index];
    if (point === undefined || (direction === undefined && !removes)) return;
    event.preventDefault();
    event.stopPropagation();
    if (direction === undefined) {
      onReshape(removePoint(points, index));
      return;
    }
    const step = event.shiftKey ? BIG_NUDGE : NUDGE;
    onReshape(
      movePoint(points, index, [point[0] + direction[0] * step, point[1] + direction[1] * step]),
    );
  }
  return (
    <>
      {edgeMiddles.map((middle, index) => (
        <button
          // oxlint-disable-next-line react/no-array-index-key -- the points keep their order
          key={`edge-${index}`}
          type="button"
          className="zone-point zone-point-new"
          tabIndex={-1}
          aria-label={t("zones.addPoint")}
          style={place(middle, zone)}
          onPointerDown={(event) =>
            onGrab(event, insertPoint(points, index + 1, middle), index + 1)
          }
        />
      ))}
      {points.map((point, index) => (
        <button
          // oxlint-disable-next-line react/no-array-index-key -- the points keep their order
          key={index}
          type="button"
          className="zone-point"
          aria-label={t("zones.point", { number: index + 1 })}
          style={place(point, zone)}
          onPointerDown={(event) => press(event, index)}
          onKeyDown={(event) => editByKey(event, index)}
        />
      ))}
    </>
  );
}

function useZoneKeys(editor: ZoneEditor) {
  const latest = useRef(editor);
  useEffect(() => {
    latest.current = editor;
  });
  const { isEditing } = editor;
  useEffect(() => {
    if (!isEditing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (document.querySelector("dialog[open]") !== null) return;
      const { target } = event;
      const isTyping = target instanceof Element && target.closest("input, select, textarea");
      if (isTyping) return;
      if (handleKey(latest.current, event)) event.preventDefault();
    };
    addEventListener("keydown", onKeyDown);
    return () => removeEventListener("keydown", onKeyDown);
  }, [isEditing]);
}

function handleKey(editor: ZoneEditor, { key, shiftKey, target }: KeyboardEvent): boolean {
  const { tool, draft, selected } = editor;
  const isOnButton = target instanceof HTMLButtonElement;
  if (key === "Escape") {
    if (tool !== "select") editor.pickTool("select");
    else if (selected !== undefined) editor.select(undefined);
    else return false;
    return true;
  }
  if (key === "Enter" && draft.length > 0 && !isOnButton) {
    void editor.finish(draft);
    return true;
  }
  if (key === "Delete" || key === "Backspace") {
    if (draft.length > 0) editor.setDraft(draft.slice(0, -1));
    else if (selected !== undefined) void editor.remove(selected);
    else return false;
    return true;
  }
  const direction = NUDGES[key];
  if (direction === undefined || selected === undefined) return false;
  const step = shiftKey ? BIG_NUDGE : NUDGE;
  const [across, down] = direction;
  editor.change(selected.id, {
    points: moveShapeInsidePicture(selected.points, [across * step, down * step]),
  });
  return true;
}

function draftEnd(
  tool: ZoneEditor["tool"],
  outline: readonly Point[],
  pointer: Point | undefined,
): readonly Point[] {
  if (tool === "rectangle") return outline.slice(0, 1);
  return pointer === undefined ? [] : [pointer];
}

function write(points: readonly Point[]): string {
  return points.map(([x, y]) => `${x * 1000},${y * 1000}`).join(" ");
}

function place([x, y]: Point, zone?: Zone): CSSProperties {
  return {
    left: `${x * 100}%`,
    top: `${y * 100}%`,
    ...(zone === undefined ? {} : { "--zone-color": ZONE_COLORS[zone.color] }),
  } as CSSProperties;
}
