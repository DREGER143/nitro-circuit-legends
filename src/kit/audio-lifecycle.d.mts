export interface VoiceNodes {
  node<T extends AudioNode>(node: T): T;
  source<T extends AudioScheduledSourceNode>(source: T): T;
}
export interface AudioLevel {
  /** Register a disposer; the returned function releases early and unregisters. */
  own(cleanup: () => void): () => void;
  listen(target: EventTarget, type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): () => void;
  timeout(callback: () => void, ms: number): () => void;
  /** Register private nodes and every scheduled source before connecting/starting. */
  play(build: (context: AudioContext, output: GainNode, voice: VoiceNodes) => void): (() => void) | null;
  dispose(): void;
}
export interface PageAudio {
  readonly context: AudioContext | null;
  /** Speaker gain controlled by host mute, player mute and volume. */
  readonly output: GainNode | null;
  /** Route custom voices here, upstream of the speaker gain. level.play already uses it. */
  readonly preMuteBus: GainNode | null;
  /** For createCaptureAudioHooks. Release after each take, including a failed start. */
  getCaptureMix(): Promise<{ context: AudioContext | null; output: GainNode | null; release(): void }>;
  unlock(event?: Event): Promise<void>;
  level(): AudioLevel;
  setHostMuted(muted: boolean): Promise<void>;
  setMuted(muted: boolean): Promise<void>;
  setVolume(volume: number): Promise<void>;
  dispose(): Promise<void>;
}
export function getPageAudio(page?: Window): PageAudio;
