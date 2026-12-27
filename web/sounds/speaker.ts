const MUTED = "lookout.muted";
const GESTURES = ["pointerup", "keydown", "touchend"] as const;

export type SpeakerState = {
  isBlocked: boolean;
  isMuted: boolean;
  previewed: number | undefined;
};

class Speaker {
  #state: SpeakerState = {
    isBlocked: false,
    isMuted: localStorage.getItem(MUTED) !== null,
    previewed: undefined,
  };
  #context: AudioContext | undefined;
  readonly #listeners = new Set<() => void>();
  readonly #sounds = new Map<number, Promise<AudioBuffer>>();
  readonly #zoneVoices = new Map<number, AudioBufferSourceNode>();
  #preview: AudioBufferSourceNode | undefined;

  readonly subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  readonly read = () => this.#state;

  readonly unblock = () => {
    if (this.#context !== undefined && this.#context.state !== "running") {
      void this.#context.resume();
    }
  };

  start(): () => void {
    this.#open();
    const followOtherTabs = (event: StorageEvent) => {
      if (event.key === MUTED) this.#applyMuted(event.newValue !== null);
    };
    for (const gesture of GESTURES) addEventListener(gesture, this.unblock, { capture: true });
    addEventListener("storage", followOtherTabs);
    return () => {
      for (const gesture of GESTURES) removeEventListener(gesture, this.unblock, { capture: true });
      removeEventListener("storage", followOtherTabs);
    };
  }

  setMuted(isMuted: boolean) {
    if (isMuted) localStorage.setItem(MUTED, "yes");
    else localStorage.removeItem(MUTED);
    this.#applyMuted(isMuted);
  }

  prepare(sounds: Iterable<number>) {
    for (const sound of sounds) this.#load(sound).catch(() => {});
  }

  async playForZone(sound: number, zone: number) {
    if (this.#state.isMuted || this.#state.isBlocked) return;
    const buffer = await this.#load(sound);
    this.#zoneVoices.get(zone)?.stop();
    const voice = this.#play(buffer, () => {
      if (this.#zoneVoices.get(zone) === voice) this.#zoneVoices.delete(zone);
    });
    this.#zoneVoices.set(zone, voice);
  }

  async preview(sound: number) {
    this.unblock();
    this.stopPreview();
    this.#change({ previewed: sound });
    try {
      const buffer = await this.#load(sound);
      if (this.#state.previewed !== sound) return;
      const voice = this.#play(buffer, () => {
        if (this.#preview === voice) this.stopPreview();
      });
      this.#preview = voice;
    } catch (error) {
      if (this.#state.previewed === sound) this.#change({ previewed: undefined });
      throw error;
    }
  }

  readonly stopPreview = () => {
    const voice = this.#preview;
    this.#preview = undefined;
    voice?.stop();
    this.#change({ previewed: undefined });
  };

  #applyMuted(isMuted: boolean) {
    if (isMuted) for (const voice of this.#zoneVoices.values()) voice.stop();
    this.#change({ isMuted });
  }

  #open(): AudioContext {
    if (this.#context !== undefined) return this.#context;
    if (navigator.audioSession !== undefined) navigator.audioSession.type = "playback";
    const context = new AudioContext();
    const showState = () => this.#change({ isBlocked: context.state !== "running" });
    context.addEventListener("statechange", showState);
    this.#context = context;
    showState();
    return context;
  }

  #load(sound: number): Promise<AudioBuffer> {
    const known = this.#sounds.get(sound);
    if (known !== undefined) return known;
    const context = this.#open();
    const loaded = fetch(`/api/sounds/${sound}/file`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.arrayBuffer();
      })
      .then((bytes) => context.decodeAudioData(bytes));
    this.#sounds.set(sound, loaded);
    loaded.catch(() => this.#sounds.delete(sound));
    return loaded;
  }

  #play(buffer: AudioBuffer, onEnded: () => void): AudioBufferSourceNode {
    const context = this.#open();
    const voice = context.createBufferSource();
    voice.buffer = buffer;
    voice.connect(context.destination);
    voice.addEventListener("ended", onEnded);
    voice.start();
    return voice;
  }

  #change(changes: Partial<SpeakerState>) {
    this.#state = { ...this.#state, ...changes };
    for (const listener of this.#listeners) listener();
  }
}

export const speaker = new Speaker();

export function toggleMute() {
  speaker.setMuted(!speaker.read().isMuted);
}
