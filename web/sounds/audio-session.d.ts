interface AudioSession {
  type: "auto" | "playback" | "transient" | "ambient";
}

interface Navigator {
  readonly audioSession?: AudioSession;
}
