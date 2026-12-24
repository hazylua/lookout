import { useId, useState, type CSSProperties, type ReactNode } from "react";

import { t } from "../text";
import { ZONE_COLOR_NAMES, ZONE_COLORS } from "../../shared/palette";
import {
  Button,
  Chip,
  Dialog,
  Field,
  Notice,
  PageHead,
  Panel,
  Select,
  Slider,
  Statusarea,
  TextInput,
  type StatusMessage,
} from "../self";

export function StyleSheetPage() {
  return (
    <>
      <PageHead
        title={t("styles.title")}
        back={{ href: "/settings", label: t("settings.title") }}
      />
      <Panel title={t("styles.zoneColors")} titleId="zone-colors" body="flush">
        <ul className="zone-colors" data-mode="dark">
          {ZONE_COLOR_NAMES.map((name) => (
            <li
              key={name}
              className="zone-color"
              style={{ "--zone-color": ZONE_COLORS[name] } as CSSProperties}
            >
              {t(`palette.${name}`)}
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title={t("styles.components")} titleId="components" body="flush">
        <div className="modes">
          <Specimens mode="light" />
          <Specimens mode="dark" />
        </div>
      </Panel>
    </>
  );
}

function Specimen({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="specimen">
      <h3 className="specimen-name">{name}</h3>
      {children}
    </div>
  );
}

function Specimens({ mode }: { mode: "light" | "dark" }) {
  const id = useId();
  const [sensitivity, setSensitivity] = useState(50);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [message, setMessage] = useState<StatusMessage>();
  const closeDialog = () => setDialogOpen(false);
  return (
    <section className="mode" data-mode={mode} aria-label={t(`styles.${mode}`)}>
      <Specimen name={t("styles.parts.button")}>
        <div className="row wrap gap-2">
          <Button icon="plus">{t("styles.samples.primary")}</Button>
          <Button variant="secondary">{t("styles.samples.secondary")}</Button>
          <Button variant="danger">{t("styles.samples.danger")}</Button>
          <Button variant="ghost">{t("styles.samples.ghost")}</Button>
          <Button variant="secondary" size="sm">
            {t("styles.samples.small")}
          </Button>
          <Button disabled>{t("styles.samples.disabled")}</Button>
        </div>
      </Specimen>
      <Specimen name={t("styles.parts.input")}>
        <Field htmlFor={`${id}name`} label={t("styles.samples.name")}>
          <TextInput id={`${id}name`} defaultValue={t("styles.samples.nameValue")} />
        </Field>
        <Field
          htmlFor={`${id}address`}
          label={t("styles.samples.address")}
          error={t("styles.samples.addressError")}
          errorId={`${id}address-error`}
        >
          <TextInput
            id={`${id}address`}
            content="technical"
            defaultValue="http://192.168.0.20"
            aria-invalid
            aria-describedby={`${id}address-error`}
          />
        </Field>
      </Specimen>
      <Specimen name={t("styles.parts.slider")}>
        <Field htmlFor={`${id}sensitivity`} label={t("styles.samples.sensitivity")}>
          <Slider
            id={`${id}sensitivity`}
            held="field.control"
            min={0}
            max={100}
            value={sensitivity}
            shown={String(sensitivity)}
            onValue={setSensitivity}
          />
        </Field>
      </Specimen>
      <Specimen name={t("styles.parts.select")}>
        <Field htmlFor={`${id}sound`} label={t("styles.samples.sound")}>
          <Select id={`${id}sound`}>
            <option>{t("styles.samples.soundNone")}</option>
            <option>{t("styles.samples.soundBell")}</option>
          </Select>
        </Field>
      </Specimen>
      <Specimen name={t("styles.parts.chip")}>
        <div className="row wrap gap-2">
          <Chip tone="success">{t("styles.samples.live")}</Chip>
          <Chip tone="warning">{t("styles.samples.reconnecting")}</Chip>
          <Chip tone="danger">{t("styles.samples.offline")}</Chip>
          <Chip content="technical">1920×1080</Chip>
        </div>
      </Specimen>
      <Specimen name={t("styles.parts.panel")}>
        <Panel
          level={3}
          title={t("styles.samples.panelTitle")}
          titleId={`${id}panel`}
          actions={<Chip tone="success">{t("styles.samples.live")}</Chip>}
        >
          {t("styles.samples.panelBody")}
        </Panel>
      </Specimen>
      <Specimen name={t("styles.parts.dialog")}>
        <div>
          <Button variant="danger" onClick={() => setDialogOpen(true)}>
            {t("styles.samples.open")}
          </Button>
        </div>
        {dialogOpen ? (
          <Dialog
            title={t("styles.samples.dialogTitle")}
            onClose={closeDialog}
            action={
              <Button variant="danger" held="dialog.primary" onClick={closeDialog}>
                {t("styles.samples.danger")}
              </Button>
            }
          >
            {t("styles.samples.dialogBody")}
          </Dialog>
        ) : null}
      </Specimen>
      <Specimen name={t("styles.parts.status")}>
        <div>
          <Button
            variant="secondary"
            onClick={() => setMessage({ text: t("styles.samples.saved"), tone: "success" })}
          >
            {t("styles.samples.save")}
          </Button>
        </div>
        <Statusarea message={message} onClose={() => setMessage(undefined)} />
      </Specimen>
      <Specimen name={t("styles.parts.notice")}>
        <Notice kind="failure" title={t("styles.samples.noticeTitle")}>
          {t("styles.samples.noticeBody")}
        </Notice>
      </Specimen>
    </section>
  );
}
