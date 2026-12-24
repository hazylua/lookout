import { SignOutButton } from "../session";
import { ButtonLink, PageHead, Panel } from "../self";
import { t } from "../text";

export function SettingsPage({
  canSignOut,
  onSignedOut,
}: {
  canSignOut: boolean;
  onSignedOut: () => Promise<void>;
}) {
  return (
    <>
      <PageHead title={t("settings.title")} />
      {canSignOut ? (
        <Panel title={t("settings.session")} titleId="session">
          <SignOutButton onSignedOut={onSignedOut} />
        </Panel>
      ) : null}
      <Panel title={t("settings.design")} titleId="design">
        <ButtonLink href="/styles">{t("styles.title")}</ButtonLink>
      </Panel>
    </>
  );
}
