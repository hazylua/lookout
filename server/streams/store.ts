import type { Database } from "bun:sqlite";

import type { Transport } from "../../shared/streams";
import type { VideoInfo } from "./rules/video";

export type StoredStream = VideoInfo & {
  id: number;
  name: string;
  address: string;
  detectionAddress: string | null;
  transport: Transport;
};

type Row = Omit<StoredStream, "converted"> & { converted: number };

const COLUMNS =
  "id, name, address, detection_address AS detectionAddress, transport, codec, width, height, fps, converted";

export function listStoredStreams(database: Database): StoredStream[] {
  return database
    .query<Row, []>(`SELECT ${COLUMNS} FROM streams ORDER BY id`)
    .all()
    .map((row) => ({ ...row, converted: row.converted === 1 }));
}

export function insertStream(database: Database, stream: Omit<StoredStream, "id">): StoredStream {
  const { id } = database
    .query<{ id: number }, ReturnType<typeof toRow>>(
      `INSERT INTO streams (name, address, detection_address, transport, codec, width, height, fps, converted, created_at)
       VALUES ($name, $address, $detectionAddress, $transport, $codec, $width, $height, $fps, $converted, unixepoch() * 1000)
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
         converted = $converted
       WHERE id = $id`,
    )
    .run({ ...toRow(stream), id: stream.id });
}

export function deleteStream(database: Database, id: number) {
  database.query("DELETE FROM streams WHERE id = ?").run(id);
}

function toRow({ converted, ...stream }: Omit<StoredStream, "id">) {
  return { ...stream, converted: converted ? 1 : 0 };
}
