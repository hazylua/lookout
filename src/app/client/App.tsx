import { useEffect } from "react";

import { MediaToolsNotice } from "../../media-tools/ui";
import { t } from "../../shared/i18n";
import { Notice } from "../../shared/self";
import { StreamsPage } from "../../streams/ui";
import { Frame, type Place } from "./Frame";
import { StyleSheetPage } from "./StyleSheetPage";
import { useHealth } from "./use-health";

const PLACES: readonly Place[] = [
  { href: "/", label: t("streams.title"), icon: "cctv" },
  { href: "/styles", label: t("styles.title"), icon: "palette" },
];

export function App({ path }: { path: string }) {
  const health = useHealth();
  const title = path === "/styles" ? t("styles.title") : t("streams.title");
  useEffect(() => {
    document.title = t("app.pageTitle", { page: title });
  }, [title]);
  return (
    <Frame places={PLACES} current={path} title={title}>
      {health.state === "failed" ? (
        <Notice kind="failure" title={t("app.serverFailed")}>
          {health.cause ?? t("app.serverUnreachable")}
        </Notice>
      ) : null}
      {health.state === "loaded" ? <MediaToolsNotice tools={health.mediaTools} /> : null}
      {path === "/styles" ? <StyleSheetPage /> : <StreamsPage />}
    </Frame>
  );
}
