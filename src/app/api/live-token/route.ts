import { NextResponse } from "next/server";
import { GoogleGenAI, Modality } from "@google/genai";
import {
  BAKERY_LIVE_REALTIME_INPUT_CONFIG,
  BAKERY_LIVE_TOOLS,
  buildBakerySystemInstruction,
  resolveGeminiLiveModel,
} from "@/lib/bakeryLiveConfig";
import type { PromptCardType, UserRole } from "@/types/bakery";

function readApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() ?? "";
}

export async function GET() {
  const apiKey = readApiKey();
  const model = resolveGeminiLiveModel();

  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    return NextResponse.json(
      {
        ok: false,
        configured: false,
        model,
        error:
          "GEMINI_API_KEY is missing in .env.local. Add GEMINI_API_KEY=your_key and restart the dev server.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      configured: true,
      model,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  const apiKey = readApiKey();
  const model = resolveGeminiLiveModel();

  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    return NextResponse.json(
      {
        ok: false,
        error:
          "GEMINI_API_KEY is missing in .env.local. Add GEMINI_API_KEY=your_key and restart the dev server.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      role?: UserRole;
      activePromptCard?: PromptCardType;
    };

    const role: UserRole =
      body.role === "Bakery Owner" ? "Bakery Owner" : "Dispatch Staff";
    const activePromptCard: PromptCardType =
      body.activePromptCard === "Inventory" ||
      body.activePromptCard === "Approval"
        ? body.activePromptCard
        : "Credit";

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1alpha" },
    });

    const now = Date.now();
    const newSessionExpireTime = new Date(now + 2 * 60 * 1000).toISOString();
    const expireTime = new Date(now + 30 * 60 * 1000).toISOString();

    const authToken = await ai.authTokens.create({
      config: {
        uses: 1,
        newSessionExpireTime,
        expireTime,
        liveConnectConstraints: {
          model,
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            realtimeInputConfig: BAKERY_LIVE_REALTIME_INPUT_CONFIG,
            systemInstruction: {
              parts: [
                {
                  text: buildBakerySystemInstruction(role, activePromptCard),
                },
              ],
            },
            tools: BAKERY_LIVE_TOOLS,
          },
        },
      },
    });

    if (!authToken.name) {
      return NextResponse.json(
        { ok: false, error: "Gemini API returned an empty ephemeral token." },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        token: authToken.name,
        model,
        expiresAt: expireTime,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to mint ephemeral token";
    return NextResponse.json(
      { ok: false, error: message },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
