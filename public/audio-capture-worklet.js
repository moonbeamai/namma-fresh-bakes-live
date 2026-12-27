/**
 * AudioWorkletProcessor that captures microphone audio, applies a 100Hz
 * high-pass filter, resamples to 16kHz 20ms frames (320 samples), applies an
 * RMS energy gate (threshold 0.015) emitting zeroed silence buffers below
 * close-range speech volume, and streams 16-bit mono PCM chunks.
 */
class BakeryAudioCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.isStreaming = true;
    this.noiseFilterEnabled = true;
    this.targetSampleRate = 16000;
    this.chunkSamples = 320; // 20ms @ 16kHz
    this.rmsGateThreshold = 0.015;
    this.frameBuffer = new Float32Array(this.chunkSamples);
    this.frameOffset = 0;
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
        if (!this.isStreaming && this.frameOffset > 0) {
          this.flushChunk(true);
        }
      } else if (msg.type === "setNoiseFilter") {
        this.noiseFilterEnabled = Boolean(msg.enabled);
      }
    };
  }

  flushChunk(forceZero = false) {
    if (this.frameOffset <= 0) return;

    let sumSq = 0;
    for (let i = 0; i < this.frameOffset; i++) {
      const s = this.frameBuffer[i];
      sumSq += s * s;
    }
    const frameRms = Math.sqrt(sumSq / this.frameOffset);
    const isGated = forceZero || frameRms < this.rmsGateThreshold;

    const out = new Int16Array(this.chunkSamples);
    if (!isGated) {
      for (let i = 0; i < this.frameOffset; i++) {
        const clamped = Math.max(-1, Math.min(1, this.frameBuffer[i]));
        out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      }
    }

    this.frameOffset = 0;
    this.port.postMessage(
      { type: "audio", pcm16: out.buffer, level: frameRms, gated: isGated },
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

    const quantumRms = Math.sqrt(sumSq / channel.length);

    if (!this.isStreaming) {
      this.port.postMessage({ type: "level", level: quantumRms });
      return true;
    }

    const ratio = sampleRate / this.targetSampleRate;
    let idx = this.resampleCarry;

    while (idx < filtered.length) {
      const i0 = Math.floor(idx);
      const i1 = Math.min(i0 + 1, filtered.length - 1);
      const frac = idx - i0;
      const sample = filtered[i0] * (1 - frac) + filtered[i1] * frac;
      this.frameBuffer[this.frameOffset++] = sample;

      if (this.frameOffset >= this.chunkSamples) {
        this.flushChunk(false);
      }

      idx += ratio;
    }

    this.resampleCarry = idx - filtered.length;
    return true;
  }
}

registerProcessor("bakery-audio-capture", BakeryAudioCaptureProcessor);
