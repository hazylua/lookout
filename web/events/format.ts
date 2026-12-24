import { t } from "../text";
import { daysAgo } from "./rules";

const LANGUAGE = "en";

export function formatTime(time: number): string {
  return new Date(time).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function isToday(day: Date): boolean {
  return daysAgo(day, new Date()) === 0;
}

export function formatDay(day: Date): string {
  const now = new Date();
  const ago = daysAgo(day, now);
  if (ago === 0) return t("events.today");
  if (ago === 1) return t("events.yesterday");
  return day.toLocaleDateString(LANGUAGE, {
    weekday: "long",
    month: "long",
    day: "numeric",
    ...(day.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}
