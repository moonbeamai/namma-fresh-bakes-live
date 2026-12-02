/**
 * AudioWorkletProcessor that captures microphone audio, applies an optional
 * 100Hz high-pass speech filter + soft noise gate (when RNNoise/Noise Filter
 * is active), resamples to 16kHz 16-bit mono PCM, and emits chunks + live RMS.
 */
class BakeryAudioCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.isStreaming = true;
    this.noiseFilterEnabled = true;
    this.targetSampleRate = 16000;
    this.chunkSamples = 640; // 40ms @ 16kHz
    this.buffer = new Int16Array(this.chunkSamples);
    this.bufferOffset = 0;
    this.resampleCarry = 0;

    // 1st-order high-pass filter state (~100Hz cutoff to trim bakery oven/fan hum)
    this.hpPrevIn = 0;
    this.hpPrevOut = 0;
    const rc = 1 / (2 * Math.PI * 100);
    const dt = 1 / sampleRate;
    this.hpAlpha = rc / (rc + dt);

    this.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "setStreaming") {
        this.isStreaming = Boolean(msg.streaming);
        if (!this.isStreaming && this.bufferOffset > 0) {
          this.flushChunk(0);
        }
      } else if (msg.type === "setNoiseFilter") {
        this.noiseFilterEnabled = Boolean(msg.enabled);
      }
    };
  }

  flushChunk(rms) {
    if (this.bufferOffset <= 0) return;
    const out = this.buffer.slice(0, this.bufferOffset);
    this.bufferOffset = 0;
    this.port.postMessage(
      { type: "audio", pcm16: out.buffer, level: rms },
      [out.buffer]
    );
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) {
      return true;
    }

    const channel = input[0];
    let sumSq = 0;
    const filtered = new Float32Array(channel.length);

    for (let i = 0; i < channel.length; i++) {
      let s = channel[i];
      if (this.noiseFilterEnabled) {
        const hp = this.hpAlpha * (this.hpPrevOut + s - this.hpPrevIn);
        this.hpPrevIn = s;
        this.hpPrevOut = hp;
        s = hp;
      }
      filtered[i] = s;
      sumSq += s * s;
    }

    const rms = Math.sqrt(sumSq / channel.length);

    if (!this.isStreaming) {
      this.port.postMessage({ type: "level", level: rms });
      return true;
    }

    // Soft noise gate when kitchen noise filter is ON
    const gatedGain =
      this.noiseFilterEnabled && rms < 0.0045 ? 0.15 : 1.0;

    const ratio = sampleRate / this.targetSampleRate;
    let idx = this.resampleCarry;

    while (idx < filtered.length) {
      const i0 = Math.floor(idx);
      const i1 = Math.min(i0 + 1, filtered.length - 1);
      const frac = idx - i0;
      const sample =
        (filtered[i0] * (1 - frac) + filtered[i1] * frac) * gatedGain;
      const clamped = Math.max(-1, Math.min(1, sample));
      this.buffer[this.bufferOffset++] =
        clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;

      if (this.bufferOffset >= this.chunkSamples) {
        this.flushChunk(rms);
      }

      idx += ratio;
    }

    this.resampleCarry = idx - filtered.length;
    return true;
  }
}

registerProcessor("bakery-audio-capture", BakeryAudioCaptureProcessor);
