import en from "./locales/en.json" with { type: "json" };
import { fillIn, lookUp, type MessageKey, type Values } from "./rules";

export type { MessageKey } from "./rules";

export function t(key: MessageKey<typeof en>, values: Values = {}): string {
  return fillIn(lookUp(en, key) ?? key, values);
}
