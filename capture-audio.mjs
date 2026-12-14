// Each start opens a fresh tap on the game's full mix, upstream of speaker policy.
export function createCaptureAudioHooks(getMix) {
  let take = null;
  return {
    async startAudioCapture() {
      if (take) throw new Error('audio: recording already started');
      const current = {};
      take = current;
      let mix, destination, silence, connected = false;
      function release() {
        take = null;
        try {
          if (silence) {
            silence.stop();
            silence.disconnect();
          }
          if (connected) mix.output.disconnect(destination);
        } finally {
          try {
            for (const track of destination?.stream.getTracks() ?? []) track.stop();
          } finally { mix?.release?.(); }
        }
      }
      try {
        mix = await getMix();
        const context = mix?.context;
        if (!context) throw new Error('audio: game AudioContext is unavailable');
        if (!mix.output) throw new Error('audio: pre-mute mix node is unavailable');
        if (context.state === 'suspended') {
          let failure;
          try { await context.resume(); } catch (error) { failure = error; }
          if (context.state === 'suspended') throw new Error('audio: game AudioContext stayed suspended after resume()', { cause: failure });
        }
        if (context.state !== 'running') throw new Error(`audio: game AudioContext state is ${context.state}`);
        destination = context.createMediaStreamDestination();
        mix.output.connect(destination);
        connected = true;
        // Browsers can stop delivering PCM when the last game voice ends. Keep actual
        // silence on the recorder timeline between cues and through the end of the take.
        silence = context.createConstantSource();
        silence.offset.value = 0;
        silence.connect(destination);
        silence.start();
        const recorder = new MediaRecorder(destination.stream), chunks = [];
        recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        const stopped = new Promise((resolve, reject) => {
          recorder.onstop = resolve;
          recorder.onerror = event => reject(event.error ?? new Error('audio: MediaRecorder failed'));
        });
        stopped.catch(() => {}); // An error can arrive before the CLI calls stop.
        recorder.start();
        Object.assign(current, { recorder, stopped, chunks, release });
      } catch (error) { release(); throw error; }
    },
    async stopAudioCapture() {
      if (!take?.recorder) throw new Error('audio: no active recording');
      if (take.stopping) throw new Error('audio: recording is already stopping');
      take.stopping = true;
      const { recorder, stopped, release, chunks } = take;
      try {
        if (recorder.state !== 'inactive') recorder.stop();
        await stopped;
        const blob = new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type });
        if (!blob.size) throw new Error('audio: recording is empty');
        if (!blob.type) throw new Error('audio: recording MIME type is missing');
        const data = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
        return { mimeType: blob.type, base64: data.slice(data.indexOf(',') + 1) };
      } finally { release(); }
    },
  };
}
