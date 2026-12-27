import { StorageSection } from "../events";
import { AccessSection, type Session } from "../session";
import { ButtonLink, Page, Section } from "../self";
import { SoundLibrary } from "../sounds";
import { t } from "../text";

export function SettingsPage({ session }: { session: Session }) {
  return (
    <Page title={t("settings.title")}>
      <SoundLibrary />
      <StorageSection />
      <AccessSection session={session} />
      <Section title={t("settings.design")} titleId="design">
        <ButtonLink href="/styles">{t("styles.title")}</ButtonLink>
      </Section>
    </Page>
  );
}
