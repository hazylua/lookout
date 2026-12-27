import type { Zone } from "../../shared/zones";
import { Detector, type Reading } from "./detector";
import type { Grid } from "./rules/mask";

const MEASURED_EVERY_MS = 200;

type Frame = { streamId: number; size: Grid; bytes: Uint8Array; time: number };

type Watched = { detector: Detector; showsLevels: boolean; measuredAt: number };

type DetectionParts = {
  listZones: (streamId: number) => readonly Zone[];
  onLevels: (streamId: number, readings: readonly Reading[]) => void;
  onMeasured: (streamId: number, readings: readonly Reading[]) => void;
  onTrigger: (zone: Zone, frame: Frame) => void;
};

export function createDetection({ listZones, onLevels, onMeasured, onTrigger }: DetectionParts) {
  const watched = new Map<number, Watched>();

  function find({ streamId, size }: Frame): Watched {
    const known = watched.get(streamId);
    if (known?.detector.size.width === size.width && known.detector.size.height === size.height) {
      return known;
    }
    const detector = new Detector(size, listZones(streamId));
    const added = { detector, showsLevels: false, measuredAt: 0 };
    watched.set(streamId, added);
    return added;
  }

  return {
    onFrame(frame: Frame) {
      const { streamId, bytes, time } = frame;
      const stream = find(frame);
      const readings = stream.detector.read(bytes, time);
      const isCharged = readings.some(({ level }) => level > 0);
      if (isCharged || stream.showsLevels) onLevels(streamId, readings);
      stream.showsLevels = isCharged;
      if (time - stream.measuredAt >= MEASURED_EVERY_MS) {
        stream.measuredAt = time;
        onMeasured(streamId, readings);
      }
      for (const { zone, triggers } of readings) if (triggers) onTrigger(zone, frame);
    },

    reloadZones(streamId: number) {
      const stream = watched.get(streamId);
      if (stream === undefined) return;
      const zones = listZones(streamId);
      stream.detector.watch(zones);
      if (zones.every((zone) => !zone.enabled)) onLevels(streamId, []);
    },

    forget(streamId: number) {
      if (watched.get(streamId)?.showsLevels === true) onLevels(streamId, []);
      watched.delete(streamId);
    },
  };
}
