import type { Database } from "bun:sqlite";

import type { Transport } from "../../shared/streams";
import type { VideoInfo } from "./rules/video";

export type StoredStream = VideoInfo & {
  id: number;
  name: string;
  address: string;
  detectionAddress: string | null;
  transport: Transport;
  muted: boolean;
};

type Row = Omit<StoredStream, "converted" | "muted"> & { converted: number; muted: number };

const COLUMNS =
  "id, name, address, detection_address AS detectionAddress, transport, codec, width, height, fps, converted, muted";

export function listStoredStreams(database: Database): StoredStream[] {
  return database
    .query<Row, []>(`SELECT ${COLUMNS} FROM streams ORDER BY id`)
    .all()
    .map((row) => ({ ...row, converted: row.converted === 1, muted: row.muted === 1 }));
}

export function insertStream(database: Database, stream: Omit<StoredStream, "id">): StoredStream {
  const { id } = database
    .query<{ id: number }, ReturnType<typeof toRow>>(
      `INSERT INTO streams (name, address, detection_address, transport, codec, width, height, fps, converted, muted, created_at)
       VALUES ($name, $address, $detectionAddress, $transport, $codec, $width, $height, $fps, $converted, $muted, unixepoch() * 1000)
       RETURNING id`,
    )
    .get(toRow(stream)) as { id: number };
  return { ...stream, id };
}

export function updateStream(database: Database, stream: StoredStream) {
  database
    .query(
      `UPDATE streams SET name = $name, address = $address, detection_address = $detectionAddress,
         transport = $transport, codec = $codec, width = $width, height = $height, fps = $fps,
         converted = $converted, muted = $muted
       WHERE id = $id`,
    )
    .run({ ...toRow(stream), id: stream.id });
}

export function deleteStream(database: Database, id: number) {
  database.query("DELETE FROM streams WHERE id = ?").run(id);
}

function toRow({ converted, muted, ...stream }: Omit<StoredStream, "id">) {
  return { ...stream, converted: converted ? 1 : 0, muted: muted ? 1 : 0 };
}
