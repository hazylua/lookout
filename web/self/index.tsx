import { createContext, createElement, useContext, useEffect, useId, useRef } from "react";
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  CSSProperties,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";

import { composeWordmark } from "../../vendor/self-web/wordmark";
import { t } from "../text";
import { GLYPHS, type Glyph } from "./icons";

export type { Glyph } from "./icons";

const ADDRESS = "://lookout";
const WORDMARK = composeWordmark(ADDRESS);

export function part(scope: string, name: string) {
  return { "data-scope": scope, "data-part": name } as const;
}

export type Tone = "neutral" | "accent" | "success" | "warning" | "danger";

export function Icon({ scope, name, glyph }: { scope: string; name: string; glyph: Glyph }) {
  return (
    <svg {...part(scope, name)} viewBox="0 0 24 24" aria-hidden="true">
      {GLYPHS[glyph].map(([element, attributes], index) =>
        createElement(element, {
          // oxlint-disable-next-line react/no-array-index-key -- a glyph's elements never move
          key: index,
          fill: "none",
          stroke: "currentColor",
          ...attributes,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          vectorEffect: "non-scaling-stroke",
          style: { strokeWidth: "var(--size-icon-stroke)" },
        }),
      )}
    </svg>
  );
}

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost" | "link" | "icon";

type ButtonLook = {
  variant?: ButtonVariant | undefined;
  size?: "md" | "sm" | undefined;
  held?: string | undefined;
  icon?: Glyph | undefined;
};

export type ButtonProps = ButtonLook & ButtonHTMLAttributes<HTMLButtonElement>;

export function Button({
  variant,
  size,
  held,
  icon,
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  return (
    // oxlint-disable-next-line react/button-has-type -- type is a prop with a safe default
    <button
      {...part("button", "container")}
      data-variant={variant}
      data-size={size}
      data-held={held}
      type={type}
      {...rest}
    >
      {icon === undefined ? null : <Icon scope="button" name="icon" glyph={icon} />}
      {children === undefined ? null : <span {...part("button", "label")}>{children}</span>}
    </button>
  );
}

export function ButtonLink({
  variant = "link",
  size,
  held,
  icon,
  children,
  ...rest
}: ButtonLook & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      {...part("button", "container")}
      data-variant={variant}
      data-size={size}
      data-held={held}
      {...rest}
    >
      {icon === undefined ? null : <Icon scope="button" name="icon" glyph={icon} />}
      <span {...part("button", "label")}>{children}</span>
    </a>
  );
}

export type SectionProps = {
  title: ReactNode;
  titleId: string;
  level?: 2 | 3 | undefined;
  actions?: ReactNode | undefined;
  body?: "padded" | "flush" | undefined;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLElement>, "title">;

export function Section({
  title,
  titleId,
  level = 2,
  actions,
  body,
  children,
  ...rest
}: SectionProps) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <section {...part("section", "container")} data-body={body} aria-labelledby={titleId} {...rest}>
      <div {...part("section", "head")}>
        <div {...part("section", "heading")}>
          <Heading {...part("section", "title")} id={titleId}>
            {title}
          </Heading>
        </div>
        {actions === undefined ? null : <div {...part("section", "actions")}>{actions}</div>}
      </div>
      <div {...part("section", "body")}>
        <div {...part("section", "content")}>{children}</div>
      </div>
    </section>
  );
}

export function SectionPair({
  main,
  side,
  ...rest
}: { main: ReactNode; side: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...part("section-pair", "container")} data-share="wide" {...rest}>
      <div {...part("section-pair", "row")}>
        <div {...part("section-pair", "main")}>{main}</div>
        <div {...part("section-pair", "side")}>{side}</div>
      </div>
    </div>
  );
}

export type ChipProps = {
  tone?: Tone | undefined;
  content?: "word" | "technical" | undefined;
  held?: string | undefined;
  children?: ReactNode;
} & HTMLAttributes<HTMLSpanElement>;

export function Chip({ tone, content, held, children, ...rest }: ChipProps) {
  return (
    <span
      {...part("chip", "container")}
      data-tone={tone}
      data-content={content}
      data-held={held}
      {...rest}
    >
      <span {...part("chip", "label")}>{children}</span>
    </span>
  );
}

export type NoticeProps = {
  tone?: Tone | undefined;
  kind?: "notice" | "failure" | undefined;
  title?: ReactNode | undefined;
  children: ReactNode;
  detail?: ReactNode | undefined;
  action?: ReactNode | undefined;
  icon?: Glyph | undefined;
} & HTMLAttributes<HTMLDivElement>;

const NOTICE_GLYPHS: Record<Tone, Glyph> = {
  neutral: "info",
  accent: "info",
  success: "circle-check",
  warning: "triangle-alert",
  danger: "circle-alert",
};

export function Notice({
  tone,
  kind,
  title,
  children,
  detail,
  action,
  icon,
  ...rest
}: NoticeProps) {
  const shownTone: Tone = tone ?? (kind === "failure" ? "danger" : "neutral");
  return (
    <div
      {...part("notice", "container")}
      data-tone={shownTone}
      data-kind={kind}
      role={kind === "failure" ? "alert" : "status"}
      {...rest}
    >
      <Icon scope="notice" name="icon" glyph={icon ?? NOTICE_GLYPHS[shownTone]} />
      <div {...part("notice", "body")}>
        {title === undefined ? null : (
          <div {...part("notice", "head")}>
            <span {...part("notice", "title")}>{title}</span>
          </div>
        )}
        <span {...part("notice", "message")}>{children}</span>
        {detail === undefined ? null : (
          <span {...part("notice", "detail")} dir="ltr">
            {detail}
          </span>
        )}
      </div>
      {action === undefined ? null : <span data-held="notice.action">{action}</span>}
    </div>
  );
}

type ControlLook = {
  content?: "text" | "technical" | undefined;
  width?: "fill" | "hug" | undefined;
  held?: string | undefined;
  style?: CSSProperties | undefined;
  className?: string | undefined;
};

export function TextInput({
  content,
  width,
  held = "field.control",
  style,
  className,
  ...input
}: ControlLook & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div
      {...part("text-control", "container")}
      data-content={content}
      data-width={width}
      data-held={held}
      style={style}
      className={className}
    >
      <input {...part("text-control", "value")} {...input} />
    </div>
  );
}

export function Select({
  content,
  width,
  held = "field.control",
  style,
  className,
  children,
  ...select
}: ControlLook & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div
      {...part("text-control", "container")}
      data-kind="select"
      data-content={content}
      data-width={width}
      data-held={held}
      style={style}
      className={className}
    >
      <select {...part("text-control", "value")} {...select}>
        {children}
      </select>
      <Icon scope="text-control" name="chevron" glyph="chevron-down" />
    </div>
  );
}

export type FieldProps = {
  htmlFor: string;
  label: ReactNode;
  description?: ReactNode | undefined;
  descriptionId?: string | undefined;
  error?: ReactNode | undefined;
  errorId?: string | undefined;
  failing?: "never" | "can" | "failed" | undefined;
  held?: string | undefined;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, "children">;

export function Field({
  htmlFor,
  label,
  description,
  descriptionId,
  error,
  errorId,
  failing,
  held,
  children,
  ...rest
}: FieldProps) {
  const failingValue = error === undefined || error === null ? failing : "failed";
  return (
    <div {...part("field", "container")} data-failing={failingValue} data-held={held} {...rest}>
      <div {...part("field", "head")}>
        <label {...part("field", "label")} htmlFor={htmlFor}>
          {label}
        </label>
        {description === undefined ? null : (
          <span {...part("field", "description")} id={descriptionId}>
            {description}
          </span>
        )}
      </div>
      {children}
      {failingValue === "can" || failingValue === "failed" ? (
        <div {...part("field", "errorline")}>
          <span {...part("field", "error")} id={errorId}>
            {error}
          </span>
        </div>
      ) : null}
    </div>
  );
}

export const PageNotices = createContext<ReactNode>(null);

export function Page({
  title,
  back,
  actions,
  lead,
  width,
  children,
}: {
  title: ReactNode;
  back?: { href: string; label: string } | undefined;
  actions?: ReactNode;
  lead?: ReactNode;
  width?: "column" | "full" | undefined;
  children?: ReactNode;
}) {
  const notices = useContext(PageNotices);
  return (
    <div {...part("page", "container")} data-width={width}>
      <div {...part("page", "head")}>
        <div {...part("page", "heading")}>
          {back === undefined ? null : (
            <a className="page-back" href={back.href}>
              {back.label}
            </a>
          )}
          <h1 {...part("page", "title")}>{title}</h1>
        </div>
        {actions === undefined ? null : <div {...part("page", "actions")}>{actions}</div>}
      </div>
      <div {...part("page", "lead")}>
        {notices}
        {lead}
      </div>
      <div {...part("page", "sheet")}>{children}</div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
  ...rest
}: {
  icon: Glyph;
  title: ReactNode;
  message?: ReactNode;
  action?: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, "title">) {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- SELF announces an empty state politely
    <div {...part("empty-state", "container")} role="status" {...rest}>
      <Icon scope="empty-state" name="icon" glyph={icon} />
      <span {...part("empty-state", "title")}>{title}</span>
      {message === undefined ? null : <span {...part("empty-state", "message")}>{message}</span>}
      {action}
    </div>
  );
}

export function NavItem({
  href,
  icon,
  current,
  count,
  children,
}: {
  href: string;
  icon?: Glyph | undefined;
  current?: boolean | undefined;
  count?: ReactNode;
  children: ReactNode;
}) {
  return (
    <a {...part("nav-item", "container")} href={href} aria-current={current ? "page" : undefined}>
      <span {...part("nav-item", "lead")}>
        {icon === undefined ? null : <Icon scope="nav-item" name="icon" glyph={icon} />}
        <span {...part("nav-item", "name")}>{children}</span>
      </span>
      {count === undefined ? null : (
        <span {...part("nav-item", "count")} dir="ltr">
          {count}
        </span>
      )}
    </a>
  );
}

export function TabBarItem({
  href,
  icon,
  current,
  children,
}: {
  href: string;
  icon: Glyph;
  current?: boolean | undefined;
  children: ReactNode;
}) {
  return (
    <a
      {...part("tab-bar-item", "container")}
      href={href}
      aria-current={current ? "page" : undefined}
    >
      <Icon scope="tab-bar-item" name="icon" glyph={icon} />
      <span {...part("tab-bar-item", "label")}>{children}</span>
    </a>
  );
}

export type SliderProps = {
  value: number;
  min: number;
  max: number;
  step?: number | undefined;
  shown: string;
  held?: string | undefined;
  onValue: (value: number) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "min" | "max" | "step">;

export function Slider({ value, min, max, step, shown, held, onValue, ...input }: SliderProps) {
  const share = max === min ? 0 : (value - min) / (max - min);
  return (
    <div
      {...part("slider", "container")}
      data-held={held}
      style={{ "--value": share } as CSSProperties}
    >
      <div {...part("slider", "control")}>
        <div {...part("slider", "track")} />
        <div {...part("slider", "thumb")} />
        <input
          type="range"
          data-scope="slider"
          data-native
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={shown}
          onChange={(event) => onValue(event.currentTarget.valueAsNumber)}
          {...input}
        />
      </div>
      <span {...part("slider", "value")} dir="ltr">
        {shown}
      </span>
    </div>
  );
}

export function Switch({
  isOn,
  onChange,
  ...rest
}: { isOn: boolean; onChange: (isOn: boolean) => void } & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "onChange"
>) {
  return (
    <button
      {...part("switch", "container")}
      type="button"
      role="switch"
      data-on={isOn ? "on" : "off"}
      aria-checked={isOn}
      onClick={() => onChange(!isOn)}
      {...rest}
    >
      <span {...part("switch", "knob")} />
    </button>
  );
}

export function Checkbox({
  isChecked,
  onChange,
  disabled,
  children,
}: {
  isChecked: boolean;
  onChange: (isChecked: boolean) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <label {...part("checkbox", "container")} data-checked={isChecked ? "on" : undefined}>
      <input
        {...part("checkbox", "input")}
        type="checkbox"
        checked={isChecked}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <span {...part("checkbox", "box")}>
        <Icon scope="checkbox" name="mark" glyph="square-filled" />
      </span>
      <span {...part("checkbox", "label")}>{children}</span>
    </label>
  );
}

export function RemovableChip({
  removeLabel,
  onRemove,
  children,
}: {
  removeLabel: string;
  onRemove: () => void;
  children: ReactNode;
}) {
  return (
    <button
      {...part("filter-chip", "container")}
      type="button"
      aria-label={removeLabel}
      onClick={onRemove}
    >
      <span {...part("filter-chip", "value")}>{children}</span>
      <Icon scope="filter-chip" name="remove" glyph="x" />
    </button>
  );
}

export type DialogProps = {
  title: ReactNode;
  children: ReactNode;
  action?: ReactNode;
  size?: "wide" | undefined;
  closeLabel?: string | undefined;
  onClose: () => void;
};

export function Dialog({
  title,
  children,
  action,
  size,
  closeLabel = t("shared.cancel"),
  onClose,
}: DialogProps) {
  const page = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const opened = page.current;
    opened?.showModal();
    return () => opened?.close();
  }, []);
  return (
    <dialog
      ref={page}
      {...part("dialog", "page")}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div {...part("dialog", "container")} data-surface="desk" data-size={size}>
        <div {...part("dialog", "head")}>
          <h2 {...part("dialog", "title")} id={titleId}>
            {title}
          </h2>
          <button
            {...part("button", "container")}
            data-variant="icon"
            data-held="dialog.close"
            type="button"
            aria-label={t("shared.close")}
            onClick={onClose}
          >
            <Icon scope="button" name="icon" glyph="x" />
          </button>
        </div>
        <div {...part("dialog", "body")}>
          <div {...part("dialog", "content")}>{children}</div>
        </div>
        <div {...part("dialog", "actions")}>
          <Button variant="secondary" held="dialog.secondary" onClick={onClose}>
            {closeLabel}
          </Button>
          {action}
        </div>
      </div>
    </dialog>
  );
}

export type StatusMessage = { text: string; tone: Tone };

export function Statusarea({
  message,
  onClose,
}: {
  message: StatusMessage | undefined;
  onClose: () => void;
}) {
  return (
    <div
      {...part("statusarea", "area")}
      data-content={message === undefined ? "empty" : "message"}
      data-tone={message?.tone}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- output is for a form's result; this holds a button
      role="status"
    >
      <div {...part("statusarea", "message")}>
        <span {...part("statusarea", "text")}>{message?.text}</span>
        {message === undefined ? null : (
          <button
            {...part("button", "container")}
            data-variant="icon"
            data-held="statusarea.close"
            type="button"
            aria-label={t("shared.close")}
            onClick={onClose}
          >
            <Icon scope="button" name="icon" glyph="x" />
          </button>
        )}
      </div>
    </div>
  );
}

export function ToolIcon({ ground, figure }: { ground: string; figure: string }) {
  return (
    <div {...part("tool-icon", "container")} aria-hidden="true">
      <svg {...part("tool-icon", "mark")} viewBox="1 1 46 46" aria-hidden="true">
        <path {...part("tool-icon", "ground")} fill="currentColor" d={ground} />
        <path {...part("tool-icon", "figure")} fill="currentColor" d={figure} />
      </svg>
    </div>
  );
}

export function Wordmark({
  size = "title",
  held,
  label,
}: {
  size?: "title" | "sidebar" | "display";
  held?: string | undefined;
  label: string;
}) {
  return (
    <a
      {...part("wordmark", "container")}
      data-size={size}
      data-held={held}
      href="/"
      aria-label={label}
      translate="no"
    >
      <svg {...part("wordmark", "mark")} viewBox={WORDMARK.viewBox} aria-hidden="true">
        {WORDMARK.shapes.map((shape) => (
          <path
            key={shape.part}
            {...part("wordmark", shape.part)}
            fill="currentColor"
            d={shape.d}
          />
        ))}
      </svg>
      <span {...part("wordmark", "name")} dir="ltr">
        {ADDRESS}
      </span>
    </a>
  );
}
