type Mix = { context: AudioContext | null; output: GainNode | null; release(): void };
export function createCaptureAudioHooks(getMix: () => Promise<Mix>): {
  startAudioCapture(): Promise<void>;
  stopAudioCapture(): Promise<{ mimeType:string; base64:string }>;
};
