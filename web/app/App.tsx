import { useEffect, useMemo, useState } from "react";

import { EventsPage } from "../events";
import { useIsConnectionLost } from "../live";
import { MediaToolsNotice } from "../media-tools";
import { usePath } from "../navigation";
import { Button, Notice, PageNotices } from "../self";
import { OnlyHereNotice, SignInPage, useSession } from "../session";
import { ShortcutsDialog, useShortcuts } from "../shortcuts";
import { BlockedNotice, MuteButton, toggleMute, useZoneSounds } from "../sounds";
import { readStreamId, StreamPage, StreamsPage, useStreams } from "../streams";
import { t } from "../text";
import { Frame, type Place } from "./Frame";
import { SettingsPage } from "./SettingsPage";
import { StyleSheetPage } from "./StyleSheetPage";
import { useHealth } from "./use-health";

const PLACES: readonly Place[] = [
  { href: "/", label: t("streams.title"), icon: "cctv" },
  { href: "/alerts", label: t("events.title"), icon: "bell" },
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

  const streams = list.loaded.state === "loaded" ? list.loaded.streams : undefined;
  const mutedStreams = useMemo(
    () => new Set(streams?.filter((stream) => stream.muted).map((stream) => stream.id)),
    [streams],
  );
  const { areSoundsUsed } = useZoneSounds(mutedStreams);
  const [showsShortcuts, setShowsShortcuts] = useState(false);
  useShortcuts(({ key }) => {
    if (key === "m") toggleMute();
    else if (key === "?") setShowsShortcuts(true);
    else return false;
    return true;
  });

  const streamId = readStreamId(path);
  const stream = streams?.find((other) => other.id === streamId);
  const place = path === "/styles" ? "/settings" : streamId === undefined ? path : "/";
  const title =
    stream?.name ??
    (path === "/styles"
      ? t("styles.title")
      : (PLACES.find((other) => other.href === place)?.label ?? t("streams.title")));
  useEffect(() => {
    document.title = t("app.pageTitle", { page: title });
  }, [title]);

  const notices = (
    <>
      {isConnectionLost ? <Notice tone="warning">{t("app.connectionLost")}</Notice> : null}
      {health.state === "failed" && !isConnectionLost ? (
        <Notice kind="failure" title={t("app.serverFailed")}>
          {health.cause}
        </Notice>
      ) : null}
      {health.state === "loaded" ? <MediaToolsNotice tools={health.mediaTools} /> : null}
      {areSoundsUsed ? <BlockedNotice /> : null}
      {session.state === "noPassword" && streamId === undefined ? <OnlyHereNotice /> : null}
    </>
  );
  return (
    <Frame
      places={PLACES}
      current={place}
      tools={{
        labeled: (
          <>
            <Button
              variant="ghost"
              size="sm"
              icon="keyboard"
              onClick={() => setShowsShortcuts(true)}
            >
              {t("shortcuts.title")}
            </Button>
            <MuteButton look="labeled" />
          </>
        ),
        icon: <MuteButton look="icon" />,
      }}
    >
      <PageNotices value={notices}>
        {path === "/styles" ? (
          <StyleSheetPage />
        ) : path === "/settings" ? (
          <SettingsPage canSignOut={session.state === "signedIn"} onSignedOut={refresh} />
        ) : path === "/alerts" ? (
          <EventsPage />
        ) : streamId === undefined ? (
          <StreamsPage list={list} />
        ) : (
          <StreamPage id={streamId} list={list} />
        )}
      </PageNotices>
      {showsShortcuts ? <ShortcutsDialog onClose={() => setShowsShortcuts(false)} /> : null}
    </Frame>
  );
}
