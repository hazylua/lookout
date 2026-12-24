import { useEffect } from "react";

import { useIsConnectionLost } from "../live";
import { MediaToolsNotice } from "../media-tools";
import { usePath } from "../navigation";
import { Notice } from "../self";
import { OnlyHereNotice, SignInPage, useSession } from "../session";
import { readStreamId, StreamPage, StreamsPage, useStreams } from "../streams";
import { t } from "../text";
import { Frame, type Place } from "./Frame";
import { SettingsPage } from "./SettingsPage";
import { StyleSheetPage } from "./StyleSheetPage";
import { useHealth } from "./use-health";

const PLACES: readonly Place[] = [
  { href: "/", label: t("streams.title"), icon: "cctv" },
  { href: "/settings", label: t("settings.title"), icon: "settings" },
];

export function App() {
  const session = useSession();
  if (session.state === "loading") return null;
  if (session.state === "signedOut") return <SignInPage onSignedIn={session.refresh} />;
  return <SignedIn session={session} />;
}

function SignedIn({ session }: { session: ReturnType<typeof useSession> }) {
  const path = usePath();
  const health = useHealth();
  const list = useStreams();
  const isConnectionLost = useIsConnectionLost();
  const { refresh } = session;
  useEffect(() => {
    if (isConnectionLost) void refresh();
  }, [isConnectionLost, refresh]);

  const streamId = readStreamId(path);
  const stream =
    list.loaded.state === "loaded"
      ? list.loaded.streams.find((other) => other.id === streamId)
      : undefined;
  const place = path === "/styles" || path === "/settings" ? "/settings" : "/";
  const title =
    stream?.name ??
    (path === "/styles"
      ? t("styles.title")
      : path === "/settings"
        ? t("settings.title")
        : t("streams.title"));
  useEffect(() => {
    document.title = t("app.pageTitle", { page: title });
  }, [title]);

  return (
    <Frame places={PLACES} current={place}>
      {isConnectionLost ? <Notice tone="warning">{t("app.connectionLost")}</Notice> : null}
      {health.state === "failed" && !isConnectionLost ? (
        <Notice kind="failure" title={t("app.serverFailed")}>
          {health.cause}
        </Notice>
      ) : null}
      {health.state === "loaded" ? <MediaToolsNotice tools={health.mediaTools} /> : null}
      {session.state === "noPassword" && streamId === undefined ? <OnlyHereNotice /> : null}
      {path === "/styles" ? (
        <StyleSheetPage />
      ) : path === "/settings" ? (
        <SettingsPage canSignOut={session.state === "signedIn"} onSignedOut={refresh} />
      ) : streamId === undefined ? (
        <StreamsPage list={list} />
      ) : (
        <StreamPage id={streamId} list={list} />
      )}
    </Frame>
  );
}
