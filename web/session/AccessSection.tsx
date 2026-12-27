import { useEffect, useId, useState } from "react";

import type { NetworkAddresses } from "../../shared/session";
import { type Answer, describeError, send } from "../api";
import { Button, Dialog, Notice, Section } from "../self";
import { t } from "../text";
import { PasswordForm } from "./PasswordForm";
import type { Session } from "./use-session";

export function AccessSection({ session }: { session: Session }) {
  return (
    <Section title={t("session.otherDevices")} titleId="access">
      {session.state === "noPassword" ? (
        <FirstPassword onSaved={session.refresh} />
      ) : (
        <Access session={session} />
      )}
    </Section>
  );
}

function FirstPassword({ onSaved }: { onSaved: () => Promise<void> }) {
  const id = useId();
  const [sending, setSending] = useState(false);
  return (
    <div className="form access">
      <p>{t("session.onlyHere")}</p>
      <PasswordForm id={id} asksForCurrent={false} onSending={setSending} onSaved={onSaved} />
      <div className="access-actions">
        <Button type="submit" form={id} aria-busy={sending || undefined}>
          {t("session.setPassword")}
        </Button>
      </div>
    </div>
  );
}

function Access({ session }: { session: Session }) {
  const [changing, setChanging] = useState(false);
  return (
    <div className="form access">
      <Addresses />
      <div className="access-actions">
        <Button variant="secondary" onClick={() => setChanging(true)}>
          {t("session.changePassword")}
        </Button>
        {session.isDesktop ? null : (
          <Button
            variant="secondary"
            onClick={() => void send("DELETE", "/api/session").then(session.refresh)}
          >
            {t("session.signOut")}
          </Button>
        )}
      </div>
      {changing ? (
        <ChangePassword
          asksForCurrent={!session.isDesktop}
          onClose={() => setChanging(false)}
          onSaved={async () => {
            await session.refresh();
            setChanging(false);
          }}
        />
      ) : null}
    </div>
  );
}

function Addresses() {
  const [answer, setAnswer] = useState<Answer<NetworkAddresses>>();
  useEffect(() => {
    void send<NetworkAddresses>("GET", "/api/addresses").then(setAnswer);
  }, []);
  if (answer === undefined) return null;
  if (!answer.ok) return <Notice kind="failure">{describeError(answer.error)}</Notice>;
  const { addresses } = answer.data;
  if (addresses.length === 0) return <p>{t("session.noAddress")}</p>;
  return (
    <div>
      <p>{t("session.openAt")}</p>
      <ul className="access-addresses">
        {addresses.map((address) => (
          <li key={address}>
            <code>{address}</code>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ChangePassword({
  asksForCurrent,
  onClose,
  onSaved,
}: {
  asksForCurrent: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const id = useId();
  const [sending, setSending] = useState(false);
  return (
    <Dialog
      title={t("session.changePassword")}
      onClose={onClose}
      action={
        <Button type="submit" form={id} held="dialog.primary" aria-busy={sending || undefined}>
          {t("session.changePassword")}
        </Button>
      }
    >
      <PasswordForm
        id={id}
        asksForCurrent={asksForCurrent}
        onSending={setSending}
        onSaved={onSaved}
      />
    </Dialog>
  );
}
