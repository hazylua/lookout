import { t } from "../shared/i18n";
import { ButtonLink, Notice } from "../shared/self";
import { listUnusable, type UnusableTool } from "./rules";
import type { MediaTools } from "./types";

const GUIDE = "https://github.com/hazylua/lookout#install-ffmpeg";

export function MediaToolsNotice({ tools }: { tools: MediaTools }) {
  const unusable = listUnusable(tools);
  if (unusable.length === 0) return null;
  const names = new Intl.ListFormat("en").format(unusable.map((tool) => tool.name));
  return (
    <Notice
      kind="failure"
      title={t("mediaTools.title", { names })}
      action={
        <ButtonLink href={GUIDE} variant="secondary" size="sm" target="_blank" rel="noreferrer">
          {t("mediaTools.guide")}
        </ButtonLink>
      }
    >
      {unusable.map((tool) => (
        <span key={tool.name} className="notice-line">
          {describe(tool)}
        </span>
      ))}
      {unusable.some((tool) => tool.state === "missing") ? (
        <span className="notice-line">{t("mediaTools.restart")}</span>
      ) : null}
    </Notice>
  );
}

function describe(tool: UnusableTool): string {
  const { name } = tool;
  switch (tool.state) {
    case "missing":
      return tool.configuredPath === undefined
        ? t("mediaTools.missing", { name })
        : t("mediaTools.missingAt", { name, path: tool.configuredPath });
    case "exited":
      return t("mediaTools.exited", { name, code: tool.code });
    case "unrecognized":
      return t("mediaTools.unrecognized", { name, path: tool.path });
    case "failed":
      return t("mediaTools.failed", { name, cause: tool.cause });
  }
}
