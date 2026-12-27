import {
  GoogleGenAI,
  Modality,
  type FunctionCall,
  type LiveServerMessage,
  type Session,
  type UsageMetadata,
} from "@google/genai";
import {
  BAKERY_LIVE_REALTIME_INPUT_CONFIG,
  BAKERY_LIVE_TOOLS,
  buildBakerySystemInstruction,
} from "@/lib/bakeryLiveConfig";
import type {
  BakeryDatabase,
  MicMode,
  PromptCardType,
  UserRole,
} from "@/types/bakery";

export type LiveConnectionState =
  | "idle"
  | "connecting"
  | "listening"
  | "speaking"
  | "error";

export interface LiveToolApiResponse {
  ok: boolean;
  tool?: string;
  latency_ms?: number;
  result?: Record<string, unknown>;
  state?: BakeryDatabase;
  error?: string;
}

export interface LiveTelemetryUpdate {
  latencyMs?: number;
  turnCostInr?: string;
  incrementTurn?: boolean;
}

export interface LiveVoiceClientCallbacks {
  onStateChange: (state: LiveConnectionState, errorMessage?: string) => void;
  onModelConnected: (model: string) => void;
  onMicLevel: (level: number) => void;
  onBargeIn: (source: "server" | "voice") => void;
  onTranscript: (speaker: "user" | "model", text: string) => void;
  onToolCallStart: (call: FunctionCall) => string;
  onToolCallResult: (
    feedId: string,
    call: FunctionCall,
    response: LiveToolApiResponse
  ) => void;
  onTelemetry: (telemetry: LiveTelemetryUpdate) => void;
}

export interface StartLiveSessionOptions {
  role: UserRole;
  activePromptCard: PromptCardType;
  micMode: MicMode;
  rnnoiseActive: boolean;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const int16 = view.getInt16(i * 2, true);
    out[i] = int16 / 32768;
  }
  return out;
}

/**
 * Estimates INR cost per Live turn from Gemini usageMetadata.
 * Uses audio/text token rates converted to INR (~₹85/USD), falling back
 * cleanly when detailed token counts are omitted.
 */
export function estimateTurnCostInr(usage?: UsageMetadata): string {
  if (!usage) return "₹0.15";
  const promptTokens = usage.promptTokenCount ?? 0;
  const responseTokens = usage.responseTokenCount ?? 0;
  const totalTokens = usage.totalTokenCount ?? promptTokens + responseTokens;
  if (totalTokens <= 0) return "₹0.15";

  let inputUsd = 0;
  if (usage.promptTokensDetails && usage.promptTokensDetails.length > 0) {
    for (const d of usage.promptTokensDetails) {
      const count = d.tokenCount ?? 0;
      const isAudio = String(d.modality ?? "").toUpperCase() === "AUDIO";
      inputUsd += (count / 1_000_000) * (isAudio ? 3.0 : 0.5);
    }
  } else {
    inputUsd = (promptTokens / 1_000_000) * 1.5;
  }

  let outputUsd = 0;
  if (usage.responseTokensDetails && usage.responseTokensDetails.length > 0) {
    for (const d of usage.responseTokensDetails) {
      const count = d.tokenCount ?? 0;
      const isAudio = String(d.modality ?? "").toUpperCase() === "AUDIO";
      outputUsd += (count / 1_000_000) * (isAudio ? 12.0 : 2.0);
    }
  } else {
    outputUsd = (responseTokens / 1_000_000) * 10.0;
  }

  const inr = Math.max(0.01, (inputUsd + outputUsd) * 85);
  return `₹${inr.toFixed(2)}`;
}

export class LiveVoiceClient {
  private callbacks: LiveVoiceClientCallbacks;
  private session: Session | null = null;
  private micStream: MediaStream | null = null;
  private captureContext: AudioContext | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private playbackContext: AudioContext | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextPlayTime = 0;
  private state: LiveConnectionState = "idle";
  private isDisconnecting = false;

  private micMode: MicMode = "Hands-Free";
  private pttHeld = false;
  private rnnoiseActive = true;

  private inputTranscriptBuffer = "";
  private outputTranscriptBuffer = "";
  private lastUserActivityAt: number | null = null;
  private awaitingFirstReplyChunk = false;
  private lastBargeInAt = 0;
  private modelTurnInFlight = false;
  private ignoringCurrentModelTurnAudio = false;
  private readonly zeroSilencePcmBase64 = arrayBufferToBase64(
    new Int16Array(320).buffer
  );

  constructor(callbacks: LiveVoiceClientCallbacks) {
    this.callbacks = callbacks;
  }

  getConnectionState(): LiveConnectionState {
    return this.state;
  }

  isModelSpeaking(): boolean {
    return this.activeSources.size > 0 || this.state === "speaking";
  }

  private setState(next: LiveConnectionState, errorMessage?: string) {
    this.state = next;
    this.callbacks.onStateChange(next, errorMessage);
  }

  async connect(options: StartLiveSessionOptions): Promise<void> {
    if (this.state === "connecting" || this.state === "listening" || this.state === "speaking") {
      return;
    }

    this.isDisconnecting = false;
    this.micMode = options.micMode;
    this.rnnoiseActive = options.rnnoiseActive;
    this.pttHeld = false;
    this.inputTranscriptBuffer = "";
    this.outputTranscriptBuffer = "";
    this.lastUserActivityAt = null;
    this.awaitingFirstReplyChunk = false;
    this.modelTurnInFlight = false;
    this.ignoringCurrentModelTurnAudio = false;
    this.setState("connecting");

    try {
      // 1. Mint short-lived ephemeral token server-side
      const tokenRes = await fetch("/api/live-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: options.role,
          activePromptCard: options.activePromptCard,
        }),
      });
      const tokenData = (await tokenRes.json()) as {
        ok: boolean;
        token?: string;
        model?: string;
        error?: string;
      };

      if (!tokenRes.ok || !tokenData.ok || !tokenData.token || !tokenData.model) {
        throw new Error(
          tokenData.error ||
            "Failed to mint Gemini Live ephemeral token. Check GEMINI_API_KEY in .env.local."
        );
      }

      const model = tokenData.model;
      this.callbacks.onModelConnected(model);

      // 2. Request microphone access & setup AudioWorklet capture
      await this.initAudioPipelines();

      // 3. Connect directly to Gemini Live API using the ephemeral token
      const ai = new GoogleGenAI({
        apiKey: tokenData.token,
        httpOptions: { apiVersion: "v1alpha" },
      });

      const session = await ai.live.connect({
        model,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          realtimeInputConfig: BAKERY_LIVE_REALTIME_INPUT_CONFIG,
          systemInstruction: {
            parts: [
              {
                text: buildBakerySystemInstruction(
                  options.role,
                  options.activePromptCard
                ),
              },
            ],
          },
          tools: BAKERY_LIVE_TOOLS,
        },
        callbacks: {
          onopen: () => {
            if (!this.isDisconnecting) {
              this.setState("listening");
            }
          },
          onmessage: (msg: LiveServerMessage) => {
            void this.handleServerMessage(msg);
          },
          onerror: (err: ErrorEvent) => {
            if (!this.isDisconnecting) {
              this.setState(
                "error",
                err.message || "Gemini Live WebSocket error occurred."
              );
            }
          },
          onclose: (event: CloseEvent) => {
            this.flushTranscripts();
            if (!this.isDisconnecting) {
              const reason = event.reason ? ` (${event.reason})` : "";
              if (event.code !== 1000 && event.code !== 1005) {
                this.setState(
                  "error",
                  `Live session closed [${event.code}]${reason}`
                );
              } else {
                this.setState("idle");
              }
            }
            void this.cleanupResources();
          },
        },
      });

      if (this.isDisconnecting) {
        session.close();
        return;
      }

      this.session = session;
      this.syncWorkletStreaming();
      if (this.getConnectionState() === "connecting") {
        this.setState("listening");
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to start Live voice session.";
      this.setState("error", msg);
      await this.cleanupResources();
    }
  }

  private async initAudioPipelines(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Microphone capture is not supported in this browser.");
    }

    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        autoGainControl: false,
        noiseSuppression: true,
      },
    });

    const AudioCtx = window.AudioContext;
    this.captureContext = new AudioCtx();
    if (this.captureContext.state === "suspended") {
      await this.captureContext.resume();
    }

    await this.captureContext.audioWorklet.addModule(
      "/audio-capture-worklet.js"
    );

    const source = this.captureContext.createMediaStreamSource(this.micStream);
    this.workletNode = new AudioWorkletNode(
      this.captureContext,
      "bakery-audio-capture"
    );

    // Silent sink keeps the AudioWorklet graph active without mic loopback
    const silentGain = this.captureContext.createGain();
    silentGain.gain.value = 0;

    source.connect(this.workletNode);
    this.workletNode.connect(silentGain);
    silentGain.connect(this.captureContext.destination);

    this.workletNode.port.postMessage({
      type: "setNoiseFilter",
      enabled: this.rnnoiseActive,
    });
    this.syncWorkletStreaming();

    this.workletNode.port.onmessage = (event) => {
      const payload = event.data as
        | { type: "audio"; pcm16: ArrayBuffer; level: number; gated?: boolean }
        | { type: "level"; level: number };
      if (!payload) return;

      const modelSpeaking = this.isModelSpeaking();
      const normalizedLevel = modelSpeaking
        ? 0
        : Math.min(1, payload.level * 6);
      this.callbacks.onMicLevel(normalizedLevel);

      if (payload.type !== "audio" || !this.session) return;

      // Anti-barge-in isolation: mute outgoing mic audio while the model playback
      // queue is actively speaking, and forward zeroed silence buffers when gated.
      if (modelSpeaking) {
        this.session.sendRealtimeInput({
          audio: {
            data: this.zeroSilencePcmBase64,
            mimeType: "audio/pcm;rate=16000",
          },
        });
        return;
      }

      if (!payload.gated && payload.level >= 0.015) {
        this.lastUserActivityAt = performance.now();
        this.awaitingFirstReplyChunk = true;
      }

      const base64 = payload.gated
        ? this.zeroSilencePcmBase64
        : arrayBufferToBase64(payload.pcm16);
      this.session.sendRealtimeInput({
        audio: {
          data: base64,
          mimeType: "audio/pcm;rate=16000",
        },
      });
    };

    try {
      this.playbackContext = new AudioCtx({ sampleRate: 24000 });
    } catch {
      this.playbackContext = new AudioCtx();
    }
    if (this.playbackContext.state === "suspended") {
      await this.playbackContext.resume();
    }
  }

  private emitBargeIn(source: "server" | "voice") {
    const now = Date.now();
    if (now - this.lastBargeInAt < 1000) return;
    this.lastBargeInAt = now;
    this.callbacks.onBargeIn(source);
  }

  setMicMode(mode: MicMode) {
    this.micMode = mode;
    if (mode === "Hands-Free") {
      this.pttHeld = false;
    }
    this.syncWorkletStreaming();
  }

  setPushToTalkActive(held: boolean) {
    this.pttHeld = held;
    this.syncWorkletStreaming();
    if (!held && this.micMode === "Hold-to-Talk" && this.session) {
      this.lastUserActivityAt = performance.now();
      this.awaitingFirstReplyChunk = true;
      this.session.sendRealtimeInput({ audioStreamEnd: true });
    }
  }

  sendTextPrompt(text: string): boolean {
    if (!this.session || !text.trim()) return false;
    try {
      this.lastUserActivityAt = performance.now();
      this.awaitingFirstReplyChunk = true;
      this.session.sendClientContent({
        turns: [{ role: "user", parts: [{ text: text.trim() }] }],
        turnComplete: true,
      });
      return true;
    } catch {
      return false;
    }
  }

  async setNoiseFilter(enabled: boolean): Promise<void> {
    this.rnnoiseActive = enabled;
    this.workletNode?.port.postMessage({
      type: "setNoiseFilter",
      enabled,
    });
    const track = this.micStream?.getAudioTracks()[0];
    if (track?.applyConstraints) {
      try {
        await track.applyConstraints({
          noiseSuppression: true,
          echoCancellation: true,
          autoGainControl: false,
        });
      } catch {
        // Ignore constraint errors on browsers that disallow mid-stream updates
      }
    }
  }

  private syncWorkletStreaming() {
    const streaming =
      this.micMode === "Hands-Free" ? true : this.pttHeld;
    this.workletNode?.port.postMessage({
      type: "setStreaming",
      streaming,
    });
  }

  private async handleServerMessage(message: LiveServerMessage): Promise<void> {
    const sc = message.serverContent;

    if (sc?.interrupted) {
      this.modelTurnInFlight = false;
      this.ignoringCurrentModelTurnAudio = false;
      this.stopPlayback();
      this.flushTranscripts();
      this.emitBargeIn("server");
    }

    if (sc?.inputTranscription?.text) {
      this.inputTranscriptBuffer += sc.inputTranscription.text;
    }

    if (sc?.outputTranscription?.text && !this.ignoringCurrentModelTurnAudio) {
      this.outputTranscriptBuffer += sc.outputTranscription.text;
    }

    if (sc?.modelTurn?.parts) {
      this.modelTurnInFlight = true;
      if (!this.ignoringCurrentModelTurnAudio) {
        for (const part of sc.modelTurn.parts) {
          if (part.inlineData?.data) {
            this.recordReplyLatencyIfAwaiting();
            this.enqueuePcm24kAudio(part.inlineData.data);
          }
        }
      }
    }

    if (message.toolCall?.functionCalls?.length) {
      // Flush pending user transcript before showing tool cards
      if (this.inputTranscriptBuffer.trim()) {
        this.callbacks.onTranscript("user", this.inputTranscriptBuffer.trim());
        this.inputTranscriptBuffer = "";
      }

      const functionResponses = [];
      for (const call of message.toolCall.functionCalls) {
        const feedId = this.callbacks.onToolCallStart(call);
        const start = performance.now();
        const rawArgs = (call.args as Record<string, unknown>) ?? {};
        let toolName = call.name || "";
        let toolArgs: Record<string, unknown> = rawArgs;

        switch (call.name) {
          case "listAllInventory":
            toolName = "listAllInventory";
            toolArgs = {};
            break;
          case "checkItemStock":
            toolName = "checkItemStock";
            toolArgs = {
              itemName: rawArgs.itemName ?? rawArgs.item_name ?? "",
            };
            break;
          case "checkPartyBalance":
            toolName = "checkPartyBalance";
            toolArgs = {
              partyName: rawArgs.partyName ?? rawArgs.party_name ?? "",
            };
            break;
          case "getFinancialOverview":
            toolName = "getFinancialOverview";
            toolArgs = {};
            break;
          case "getDailyProfitAndCashflowPulse":
            toolName = "getDailyProfitAndCashflowPulse";
            toolArgs = {};
            break;
          case "getGstAndAccountantSummary":
            toolName = "getGstAndAccountantSummary";
            toolArgs = {};
            break;
          case "getCreditReminders":
            toolName = "getCreditReminders";
            toolArgs = {};
            break;
          case "captureOvernightOrder":
            toolName = "captureOvernightOrder";
            toolArgs = {
              retailerName: rawArgs.retailerName ?? rawArgs.retailer_name ?? "",
              items: Array.isArray(rawArgs.items) ? rawArgs.items : [],
              source: "voice",
            };
            break;
          case "getMorningBriefing":
            toolName = "getMorningBriefing";
            toolArgs = {};
            break;
          case "dispatchOvernightOrders":
            toolName = "dispatchOvernightOrders";
            toolArgs = {};
            break;
          case "prepareWhatsAppNudge":
            toolName = "prepareWhatsAppNudge";
            toolArgs = {
              partyName:
                rawArgs.partyName ??
                rawArgs.party_name ??
                rawArgs.retailerName ??
                "",
              ...(rawArgs.language ? { language: rawArgs.language } : {}),
            };
            break;
          case "logProductionBatch":
            toolName = "logProductionBatch";
            toolArgs = {
              itemName: rawArgs.itemName ?? rawArgs.item_name ?? "",
              quantityProduced: Number(
                rawArgs.quantityProduced ?? rawArgs.qty ?? rawArgs.quantity ?? 0
              ),
              ...(rawArgs.notes ? { notes: String(rawArgs.notes) } : {}),
            };
            break;
          case "recordDayEndCloseout":
            toolName = "recordDayEndCloseout";
            toolArgs = {
              itemName: rawArgs.itemName ?? rawArgs.item_name ?? "",
              quantity: Number(rawArgs.quantity ?? rawArgs.qty ?? 0),
              disposition:
                rawArgs.disposition === "clearance_discount"
                  ? "clearance_discount"
                  : "wastage_spoiled",
              ...(rawArgs.discountedUnitPrice !== undefined
                ? { discountedUnitPrice: Number(rawArgs.discountedUnitPrice) }
                : {}),
              ...(rawArgs.notes ? { notes: String(rawArgs.notes) } : {}),
            };
            break;
          case "generateDeliveryChallan":
            toolName = "generateDeliveryChallan";
            toolArgs = {
              partyName:
                rawArgs.partyName ??
                rawArgs.party_name ??
                rawArgs.retailerName ??
                "",
              ...(Array.isArray(rawArgs.items) ? { items: rawArgs.items } : {}),
            };
            break;
          default:
            toolName = call.name || "";
            toolArgs = rawArgs;
            break;
        }

        let apiRes: LiveToolApiResponse;
        try {
          const res = await fetch("/api/tools", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              tool: toolName,
              args: toolArgs,
            }),
          });
          apiRes = (await res.json()) as LiveToolApiResponse;
        } catch (err) {
          apiRes = {
            ok: false,
            latency_ms: Math.round(performance.now() - start),
            error: err instanceof Error ? err.message : "Tool request failed",
          };
        }

        this.callbacks.onToolCallResult(feedId, call, apiRes);
        this.callbacks.onTelemetry({
          latencyMs: apiRes.latency_ms,
          incrementTurn: true,
        });

        functionResponses.push({
          id: call.id,
          name: call.name,
          response: apiRes.ok
            ? apiRes.result ?? { ok: true }
            : { ok: false, error: apiRes.error ?? "Tool execution failed" },
        });
      }

      if (this.session && functionResponses.length > 0) {
        this.session.sendToolResponse({ functionResponses });
      }
    }

    if (message.usageMetadata) {
      this.callbacks.onTelemetry({
        turnCostInr: estimateTurnCostInr(message.usageMetadata),
      });
    }

    if (sc?.turnComplete || sc?.generationComplete) {
      this.modelTurnInFlight = false;
      this.ignoringCurrentModelTurnAudio = false;
      this.flushTranscripts();
      if (sc.turnComplete) {
        this.callbacks.onTelemetry({ incrementTurn: true });
        if (this.activeSources.size === 0 && this.state === "speaking") {
          this.setState("listening");
        }
      }
    }
  }

  private recordReplyLatencyIfAwaiting() {
    if (!this.awaitingFirstReplyChunk || this.lastUserActivityAt === null) {
      return;
    }
    this.awaitingFirstReplyChunk = false;
    const latencyMs = Math.max(
      1,
      Math.round(performance.now() - this.lastUserActivityAt)
    );
    this.callbacks.onTelemetry({ latencyMs });
  }

  private flushTranscripts() {
    const userText = this.inputTranscriptBuffer.trim();
    if (userText) {
      this.callbacks.onTranscript("user", userText);
      this.inputTranscriptBuffer = "";
    }
    const modelText = this.outputTranscriptBuffer.trim();
    if (modelText) {
      this.callbacks.onTranscript("model", modelText);
      this.outputTranscriptBuffer = "";
    }
  }

  private enqueuePcm24kAudio(base64Pcm: string) {
    if (!this.playbackContext) return;
    if (this.playbackContext.state === "suspended") {
      void this.playbackContext.resume();
    }

    const floatSamples = base64Pcm16ToFloat32(base64Pcm);
    if (floatSamples.length === 0) return;

    const buffer = this.playbackContext.createBuffer(
      1,
      floatSamples.length,
      24000
    );
    buffer.getChannelData(0).set(floatSamples);

    const source = this.playbackContext.createBufferSource();
    source.buffer = buffer;
    source.connect(this.playbackContext.destination);

    const now = this.playbackContext.currentTime;
    const startAt = Math.max(now + 0.015, this.nextPlayTime);
    this.nextPlayTime = startAt + buffer.duration;

    this.activeSources.add(source);
    if (this.state === "listening") {
      this.setState("speaking");
    }

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0 && this.state === "speaking") {
        this.setState("listening");
      }
    };

    source.start(startAt);
  }

  manualInterrupt(): void {
    this.ignoringCurrentModelTurnAudio = this.modelTurnInFlight;
    this.stopPlayback();
    this.flushTranscripts();
    this.emitBargeIn("voice");
  }

  stopPlayback() {
    for (const source of this.activeSources) {
      try {
        source.onended = null;
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeSources.clear();
    this.nextPlayTime = 0;
    if (this.state === "speaking") {
      this.setState("listening");
    }
  }

  async disconnect(): Promise<void> {
    this.isDisconnecting = true;
    this.flushTranscripts();
    this.stopPlayback();

    const sess = this.session;
    this.session = null;
    if (sess) {
      try {
        sess.close();
      } catch {
        // Ignore close errors
      }
    }

    await this.cleanupResources();
    this.callbacks.onMicLevel(0);
    this.setState("idle");
  }

  private async cleanupResources(): Promise<void> {
    this.stopPlayback();

    if (this.workletNode) {
      try {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
      } catch {
        // Ignore
      }
      this.workletNode = null;
    }

    if (this.micStream) {
      for (const track of this.micStream.getTracks()) {
        track.stop();
      }
      this.micStream = null;
    }

    if (this.captureContext) {
      try {
        await this.captureContext.close();
      } catch {
        // Ignore
      }
      this.captureContext = null;
    }

    if (this.playbackContext) {
      try {
        await this.playbackContext.close();
      } catch {
        // Ignore
      }
      this.playbackContext = null;
    }
  }
}
