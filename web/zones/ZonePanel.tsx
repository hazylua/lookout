import { type CSSProperties, useId, useState } from "react";

import { ZONE_COLOR_NAMES, ZONE_COLORS } from "../../shared/palette";
import type { MeasuredZone } from "../../shared/live";
import { type Zone, ZONE_LIMITS, type ZoneFields } from "../../shared/zones";
import { describeError } from "../api";
import {
  Button,
  EmptyState,
  Field,
  Notice,
  Panel,
  Select,
  Slider,
  Switch,
  TextInput,
} from "../self";
import { useMeasurements } from "../live";
import { t } from "../text";
import { TagInput } from "./TagInput";
import type { ZoneEditor } from "./use-zone-editor";

export function ZonePanel({ stream, editor }: { stream: number; editor: ZoneEditor }) {
  const id = useId();
  const [isMeasuring, setMeasuring] = useState(false);
  const measured = useMeasurements(stream, isMeasuring);
  const { zones, isEditing, edit, selected, error, removed, undoRemove } = editor;
  return (
    <div className="zone-panels">
      {selected === undefined ? null : (
        <ZoneSettings key={selected.id} zone={selected} editor={editor} />
      )}
      <Panel
        title={t("zones.title")}
        titleId="zones"
        body="flush"
        actions={
          !isEditing && zones.length > 0 ? (
            <Button variant="secondary" size="sm" onClick={() => edit()}>
              {t("zones.edit")}
            </Button>
          ) : undefined
        }
      >
        {error === undefined ? null : <Notice kind="failure">{describeError(error)}</Notice>}
        {zones.length === 0 && removed === undefined ? (
          <EmptyState
            icon="pentagon"
            title={t("zones.empty")}
            action={
              isEditing ? undefined : (
                <Button onClick={() => edit("polygon")}>{t("zones.draw")}</Button>
              )
            }
          />
        ) : null}
        <ul className="zone-list">
          {zones.map((zone) => (
            <ZoneRow
              key={zone.id}
              zone={zone}
              editor={editor}
              isMeasuring={isMeasuring}
              measured={measured.get(zone.id)}
            />
          ))}
          {removed === undefined ? null : (
            <li className="zone-row zone-row-removed">
              <output>{t("zones.removed", { label: removed.label })}</output>
              <Button variant="secondary" size="sm" onClick={() => void undoRemove()}>
                {t("shared.undo")}
              </Button>
            </li>
          )}
          {zones.length === 0 ? null : (
            <li className="zone-row zone-measuring">
              <Field htmlFor={`${id}measure`} label={t("zones.measure")} className="field-inline">
                <Switch id={`${id}measure`} isOn={isMeasuring} onChange={setMeasuring} />
              </Field>
            </li>
          )}
        </ul>
      </Panel>
    </div>
  );
}

type ZoneRowProps = {
  zone: Zone;
  editor: ZoneEditor;
  isMeasuring: boolean;
  measured: MeasuredZone | undefined;
};

function ZoneRow({ zone, editor, isMeasuring, measured }: ZoneRowProps) {
  const { selected, select, isEditing, edit, pickTool } = editor;
  return (
    <li className="zone-row" style={{ "--zone-color": ZONE_COLORS[zone.color] } as CSSProperties}>
      <button
        type="button"
        className="zone-open"
        aria-current={zone.id === selected?.id || undefined}
        onClick={() => {
          if (isEditing) pickTool("select");
          else edit();
          select(zone.id);
        }}
      >
        <span className="zone-swatch" />
        <span className="zone-row-name">{zone.label}</span>
        <span className="zone-row-about">{describeZone(zone, isMeasuring, measured)}</span>
      </button>
    </li>
  );
}

function describeZone(
  zone: Zone,
  isMeasuring: boolean,
  measured: MeasuredZone | undefined,
): string {
  if (!zone.enabled) return t("zones.off");
  if (!isMeasuring) return zone.tags.join(", ");
  if (measured === undefined) return "";
  return t("zones.measured", {
    moving: percent(measured.moving),
    needed: percent(measured.needed),
  });
}

function percent(share: number): string {
  return (share * 100).toFixed(1);
}

function ZoneSettings({ zone, editor }: { zone: Zone; editor: ZoneEditor }) {
  const id = useId();
  const [label, setLabel] = useState(zone.label);
  const [cooldown, setCooldown] = useState(String(zone.cooldown));
  const change = (changes: Partial<ZoneFields>) => editor.change(zone.id, changes);
  const labelError = label.trim() === "" ? t("errors.nameLength") : undefined;
  const isCooldown = /^\d+$/.test(cooldown) && Number(cooldown) <= ZONE_LIMITS.cooldown;
  const cooldownError = isCooldown
    ? undefined
    : t("zones.cooldownError", { most: ZONE_LIMITS.cooldown });
  return (
    <Panel
      title={t("zones.settings")}
      titleId={`${id}title`}
      actions={
        <Button variant="ghost" size="sm" onClick={() => void editor.remove(zone)}>
          {t("zones.delete")}
        </Button>
      }
    >
      <div className="form">
        <Field
          htmlFor={`${id}label`}
          label={t("zones.name")}
          error={labelError}
          errorId={`${id}label-error`}
        >
          <TextInput
            id={`${id}label`}
            value={label}
            maxLength={ZONE_LIMITS.label}
            autoComplete="off"
            aria-invalid={labelError !== undefined || undefined}
            aria-describedby={labelError && `${id}label-error`}
            onChange={(event) => {
              const { value } = event.currentTarget;
              setLabel(value);
              if (value.trim() !== "") change({ label: value.trim() });
            }}
          />
        </Field>
        <Field htmlFor={`${id}enabled`} label={t("zones.enabled")} className="field-inline">
          <Switch
            id={`${id}enabled`}
            isOn={zone.enabled}
            onChange={(enabled) => change({ enabled })}
          />
        </Field>
        <Field htmlFor={`${id}sensitivity`} label={t("zones.sensitivity")}>
          <Slider
            id={`${id}sensitivity`}
            held="field.control"
            min={0}
            max={ZONE_LIMITS.sensitivity}
            value={zone.sensitivity}
            shown={String(zone.sensitivity)}
            onValue={(sensitivity) => change({ sensitivity })}
          />
        </Field>
        <Field
          htmlFor={`${id}cooldown`}
          label={t("zones.cooldown")}
          error={cooldownError}
          errorId={`${id}cooldown-error`}
        >
          <TextInput
            id={`${id}cooldown`}
            inputMode="numeric"
            value={cooldown}
            aria-invalid={cooldownError !== undefined || undefined}
            aria-describedby={cooldownError && `${id}cooldown-error`}
            onChange={(event) => {
              const { value } = event.currentTarget;
              setCooldown(value);
              if (/^\d+$/.test(value) && Number(value) <= ZONE_LIMITS.cooldown) {
                change({ cooldown: Number(value) });
              }
            }}
          />
        </Field>
        <Field
          htmlFor={`${id}tags`}
          label={t("zones.tags")}
          {...(zone.tags.length < ZONE_LIMITS.tags
            ? {}
            : { description: t("zones.tagsFull", { most: ZONE_LIMITS.tags }) })}
        >
          <TagInput id={`${id}tags`} tags={zone.tags} onChange={(tags) => change({ tags })} />
        </Field>
        <fieldset className="zone-colors-field">
          <legend>{t("zones.color")}</legend>
          <div className="zone-color-options">
            {ZONE_COLOR_NAMES.map((name) => (
              <label
                key={name}
                className="zone-color-option"
                style={{ "--zone-color": ZONE_COLORS[name] } as CSSProperties}
              >
                <input
                  type="radio"
                  name={`${id}color`}
                  aria-label={t(`palette.${name}`)}
                  checked={zone.color === name}
                  onChange={() => change({ color: name })}
                />
              </label>
            ))}
          </div>
        </fieldset>
        <Field htmlFor={`${id}sound`} label={t("zones.sound")}>
          <Select id={`${id}sound`}>
            <option>{t("zones.noSound")}</option>
          </Select>
        </Field>
      </div>
    </Panel>
  );
}
