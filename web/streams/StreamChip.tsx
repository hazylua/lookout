import type { StreamState } from "../../shared/streams";
import { Chip, type Tone } from "../self";
import { t } from "../text";

const TONES: Record<StreamState, Tone> = {
  connecting: "neutral",
  live: "success",
  reconnecting: "warning",
  error: "danger",
};

export function StreamChip({ state }: { state: StreamState }) {
  return <Chip tone={TONES[state]}>{t(`streams.states.${state}`)}</Chip>;
}
