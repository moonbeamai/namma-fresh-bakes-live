import { NextResponse } from "next/server";
import {
  getBakeryState,
  getStorageBackend,
  resetBakeryState,
  resolveApprovalRequest,
} from "@/lib/bakeryStore";

export async function GET() {
  const start = performance.now();
  try {
    const state = await getBakeryState();
    const storageBackend = getStorageBackend();
    const latency_ms = Math.max(1, Math.round(performance.now() - start));
    return NextResponse.json(
      { ok: true, latency_ms, storageBackend, state },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load bakery state";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const start = performance.now();
  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      request_id?: string;
      decision?: "approved" | "rejected";
    };

    if (body.action === "reset") {
      const state = await resetBakeryState();
      const storageBackend = getStorageBackend();
      const latency_ms = Math.max(1, Math.round(performance.now() - start));
      return NextResponse.json(
        { ok: true, action: "reset", latency_ms, storageBackend, state },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (
      body.action === "resolve_approval" &&
      body.request_id &&
      (body.decision === "approved" || body.decision === "rejected")
    ) {
      const result = await resolveApprovalRequest(body.request_id, body.decision);
      const storageBackend = getStorageBackend();
      const latency_ms = Math.max(1, Math.round(performance.now() - start));
      return NextResponse.json(
        {
          ok: true,
          action: "resolve_approval",
          latency_ms,
          storageBackend,
          result: { request: result.request, entry: result.entry },
          state: result.state,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported action for /api/state" },
      { status: 400 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "State mutation failed";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
