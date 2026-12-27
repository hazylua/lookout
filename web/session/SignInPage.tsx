import { type FormEvent, useEffect, useState } from "react";

import { MAX_PASSWORD_LENGTH } from "../../shared/session";
import { describeError, send } from "../api";
import { Button, Icon, Notice, part, Wordmark } from "../self";
import { t } from "../text";

export function SignInPage({ onSignedIn }: { onSignedIn: () => Promise<void> }) {
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    document.title = t("app.pageTitle", { page: t("session.signIn") });
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    if (password === "") {
      setError(t("session.missingPassword"));
      return;
    }
    setSending(true);
    const answer = await send("POST", "/api/session", { password });
    if (answer.ok) await onSignedIn();
    else setError(describeError(answer.error));
    setSending(false);
  }

  return (
    <div {...part("sign-in-prompt", "screen")}>
      <main {...part("sign-in-prompt", "column")}>
        <Wordmark size="display" held="sign-in-prompt.wordmark" label={t("app.home")} />
        <form {...part("sign-in-prompt", "ask")} onSubmit={(event) => void submit(event)}>
          <div {...part("sign-in-prompt", "command")}>
            <Icon scope="sign-in-prompt" name="command-mark" glyph="dollar-sign" />
            <h1 {...part("sign-in-prompt", "command-text")}>{t("session.command")}</h1>
          </div>
          <div {...part("prompt", "container")} data-held="sign-in-prompt.prompt">
            <Icon scope="prompt" name="mark" glyph="chevron-right" />
            <div {...part("prompt", "entry")}>
              <input
                {...part("prompt", "value")}
                type={shown ? "text" : "password"}
                name="password"
                aria-label={t("session.password")}
                aria-invalid={error !== undefined || undefined}
                autoComplete="current-password"
                // oxlint-disable-next-line jsx-a11y/no-autofocus -- the screen has nothing else
                autoFocus
                maxLength={MAX_PASSWORD_LENGTH}
                value={password}
                onChange={(event) => setPassword(event.currentTarget.value)}
              />
            </div>
            <Button
              variant="icon"
              size="sm"
              held="prompt.reveal"
              icon="eye"
              aria-label={t("session.showPassword")}
              aria-pressed={shown}
              onClick={() => setShown((current) => !current)}
            />
            <Button
              variant="secondary"
              size="sm"
              held="prompt.action"
              icon="corner-down-left"
              type="submit"
              aria-busy={sending || undefined}
            >
              {t("session.signIn")}
            </Button>
          </div>
          {error === undefined ? null : (
            <Notice kind="failure" tone="danger">
              {error}
            </Notice>
          )}
        </form>
      </main>
    </div>
  );
}
