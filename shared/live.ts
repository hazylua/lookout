export type LiveMessage =
  | { type: "changed"; what: "streams" }
  | { type: "changed"; what: "zones"; stream: number };
