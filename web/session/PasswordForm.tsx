import { type FormEvent, useId, useState } from "react";

import { MAX_PASSWORD_LENGTH } from "../../shared/session";
import { describeError, type RequestError, send } from "../api";
import { Checkbox, Field, Notice, TextInput } from "../self";
import { t } from "../text";

type PasswordFormProps = {
  id: string;
  asksForCurrent: boolean;
  onSending: (sending: boolean) => void;
  onSaved: () => void | Promise<void>;
};

export function PasswordForm({ id, asksForCurrent, onSending, onSaved }: PasswordFormProps) {
  const [password, setPassword] = useState("");
  const [next, setNext] = useState("");
  const [shown, setShown] = useState(false);
  const [error, setError] = useState<RequestError>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    onSending(true);
    setError(undefined);
    const answer = await send("POST", "/api/password", { password, next });
    if (answer.ok) await onSaved();
    else setError(answer.error);
    onSending(false);
  }

  const message = error && describeError(error);
  const currentError = error?.code === "wrongPassword" ? message : undefined;
  const nextError = error?.code === "passwordLength" ? message : undefined;
  const isElsewhere = message !== undefined && (currentError ?? nextError) === undefined;
  return (
    <form id={id} className="form" onSubmit={(event) => void submit(event)}>
      {asksForCurrent ? (
        <PasswordField
          label={t("session.currentPassword")}
          autoComplete="current-password"
          value={password}
          shown={shown}
          error={currentError}
          onValue={setPassword}
        />
      ) : null}
      <PasswordField
        label={t("session.newPassword")}
        description={t("session.length")}
        autoComplete="new-password"
        value={next}
        shown={shown}
        error={nextError}
        onValue={setNext}
      />
      <Checkbox isChecked={shown} onChange={setShown}>
        {t("session.showPassword")}
      </Checkbox>
      {isElsewhere ? <Notice kind="failure">{message}</Notice> : null}
    </form>
  );
}

type PasswordFieldProps = {
  label: string;
  description?: string;
  autoComplete: "current-password" | "new-password";
  value: string;
  shown: boolean;
  error: string | undefined;
  onValue: (value: string) => void;
};

function PasswordField({
  label,
  description,
  autoComplete,
  value,
  shown,
  error,
  onValue,
}: PasswordFieldProps) {
  const id = useId();
  const described = [description && `${id}about`, error && `${id}error`].filter(Boolean).join(" ");
  return (
    <Field
      htmlFor={id}
      label={label}
      description={description}
      descriptionId={`${id}about`}
      error={error}
      errorId={`${id}error`}
    >
      <TextInput
        id={id}
        type={shown ? "text" : "password"}
        autoComplete={autoComplete}
        maxLength={MAX_PASSWORD_LENGTH}
        value={value}
        aria-invalid={error !== undefined || undefined}
        aria-describedby={described || undefined}
        onChange={(event) => onValue(event.currentTarget.value)}
      />
    </Field>
  );
}
