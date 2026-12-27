import { StoragePanel } from "../events";
import { SignOutButton } from "../session";
import { ButtonLink, PageHead, Panel } from "../self";
import { SoundLibrary } from "../sounds";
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
      <SoundLibrary />
      <StoragePanel />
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
