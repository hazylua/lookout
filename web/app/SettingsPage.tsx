import { StorageSection } from "../events";
import { SignOutButton } from "../session";
import { ButtonLink, Page, Section } from "../self";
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
    <Page title={t("settings.title")}>
      <SoundLibrary />
      <StorageSection />
      {canSignOut ? (
        <Section title={t("settings.session")} titleId="session">
          <SignOutButton onSignedOut={onSignedOut} />
        </Section>
      ) : null}
      <Section title={t("settings.design")} titleId="design">
        <ButtonLink href="/styles">{t("styles.title")}</ButtonLink>
      </Section>
    </Page>
  );
}
