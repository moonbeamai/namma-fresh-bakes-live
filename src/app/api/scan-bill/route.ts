import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import {
  getBakeryState,
  type ScannedBillDocType,
  type ScannedBillExtraction,
  type ScannedBillLineItem,
  type ScannedItemInventoryCategory,
} from "@/lib/bakeryStore";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

function readApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() ?? "";
}

function normalizeMimeType(rawMime: string): string {
  const cleaned = rawMime.trim().toLowerCase().split(";")[0];
  if (cleaned === "image/jpg") return "image/jpeg";
  return cleaned;
}

function stripDataUrlPrefix(
  value: string,
  providedMime?: string
): { base64: string; mimeType: string } {
  const trimmed = value.trim();
  const dataUrlMatch = /^data:([^;]+);base64,([\s\S]+)$/i.exec(trimmed);
  if (dataUrlMatch) {
    return {
      mimeType: normalizeMimeType(dataUrlMatch[1]),
      base64: dataUrlMatch[2].replace(/\s+/g, ""),
    };
  }
  return {
    mimeType: normalizeMimeType(providedMime ?? ""),
    base64: trimmed.replace(/\s+/g, ""),
  };
}

function sanitizeDocType(raw: unknown): ScannedBillDocType {
  if (
    raw === "supplier_challan" ||
    raw === "utility_bill" ||
    raw === "expense_slip"
  ) {
    return raw;
  }
  return "expense_slip";
}

function sanitizeInventoryCategory(raw: unknown): ScannedItemInventoryCategory {
  if (
    raw === "raw_material" ||
    raw === "baked_product" ||
    raw === "non_inventory"
  ) {
    return raw;
  }
  return "non_inventory";
}

function toFiniteNumber(raw: unknown, fallback = 0): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim() !== "") {
    const cleaned = raw.replace(/[₹,\s]/g, "");
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function extractTextFromInteraction(interaction: unknown): string {
  if (!interaction || typeof interaction !== "object") return "";
  const rec = interaction as {
    output_text?: string | null;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    }>;
    outputs?: Array<{ type?: string; text?: string }>;
  };

  if (typeof rec.output_text === "string" && rec.output_text.trim()) {
    return rec.output_text.trim();
  }

  if (Array.isArray(rec.outputs)) {
    const joined = rec.outputs
      .filter((c) => c?.type === "text" && typeof c.text === "string")
      .map((c) => c.text ?? "")
      .join("")
      .trim();
    if (joined) return joined;
  }

  if (Array.isArray(rec.steps)) {
    for (let i = rec.steps.length - 1; i >= 0; i -= 1) {
      const step = rec.steps[i];
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        const joined = step.content
          .filter((c) => c?.type === "text" && typeof c.text === "string")
          .map((c) => c.text ?? "")
          .join("")
          .trim();
        if (joined) return joined;
      }
    }
  }

  return "";
}

function parseExtractedJson(rawText: string): ScannedBillExtraction {
  const unfenced = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  const parsed = JSON.parse(unfenced) as Record<string, unknown>;

  const documentType = sanitizeDocType(parsed.documentType);
  const partyOrBillerName =
    typeof parsed.partyOrBillerName === "string" &&
    parsed.partyOrBillerName.trim()
      ? parsed.partyOrBillerName.trim()
      : "Unknown Biller";
  const billDate =
    typeof parsed.billDate === "string" && parsed.billDate.trim()
      ? parsed.billDate.trim()
      : new Date().toISOString().slice(0, 10);

  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
  const items: ScannedBillLineItem[] = rawItems
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === "object")
    )
    .map((entry) => {
      const quantity = Math.max(0, toFiniteNumber(entry.quantity, 1));
      const unitPrice = Math.max(0, toFiniteNumber(entry.unitPrice, 0));
      const rawLineTotal = Math.max(0, toFiniteNumber(entry.lineTotal, 0));
      const lineTotal =
        rawLineTotal > 0
          ? Math.round(rawLineTotal)
          : Math.round(quantity * unitPrice);

      return {
        name:
          typeof entry.name === "string" && entry.name.trim()
            ? entry.name.trim()
            : "Item",
        quantity: quantity > 0 ? quantity : 1,
        unit:
          typeof entry.unit === "string" && entry.unit.trim()
            ? entry.unit.trim()
            : documentType === "supplier_challan"
            ? "kg"
            : "unit",
        unitPrice:
          unitPrice > 0
            ? unitPrice
            : quantity > 0 && lineTotal > 0
            ? Math.round((lineTotal / quantity) * 100) / 100
            : 0,
        lineTotal,
        inventoryCategory: sanitizeInventoryCategory(entry.inventoryCategory),
      };
    });

  const computedSum = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const parsedTotal = Math.max(0, Math.round(toFiniteNumber(parsed.totalAmountInr, 0)));
  const totalAmountInr = parsedTotal > 0 ? parsedTotal : computedSum;

  const confidenceNotes =
    typeof parsed.confidenceNotes === "string" && parsed.confidenceNotes.trim()
      ? parsed.confidenceNotes.trim()
      : "All printed/handwritten figures appear legible. Verify total before posting.";

  return {
    documentType,
    partyOrBillerName,
    billDate,
    items,
    totalAmountInr,
    confidenceNotes,
  };
}

export async function POST(request: Request) {
  const start = performance.now();
  const apiKey = readApiKey();

  if (!apiKey || apiKey === "your_gemini_api_key_here") {
    return NextResponse.json(
      {
        ok: false,
        error:
          "GEMINI_API_KEY is missing in .env.local. Add GEMINI_API_KEY on the server to scan bills.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    let base64Image = "";
    let mimeType = "";

    const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const fileEntry = formData.get("file") ?? formData.get("image");
      if (!(fileEntry instanceof Blob)) {
        return NextResponse.json(
          { ok: false, error: "Missing image file in multipart FormData." },
          { status: 400 }
        );
      }

      mimeType = normalizeMimeType(fileEntry.type || "");
      const arrayBuffer = await fileEntry.arrayBuffer();
      if (arrayBuffer.byteLength === 0) {
        return NextResponse.json(
          { ok: false, error: "Uploaded image file is empty." },
          { status: 400 }
        );
      }
      if (arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { ok: false, error: "Image exceeds 10 MB size limit." },
          { status: 400 }
        );
      }
      base64Image = Buffer.from(arrayBuffer).toString("base64");
    } else {
      const body = (await request.json().catch(() => null)) as {
        imageBase64?: string;
        image?: string;
        dataUrl?: string;
        mimeType?: string;
      } | null;

      if (!body) {
        return NextResponse.json(
          { ok: false, error: "Invalid request payload. Expected FormData or JSON." },
          { status: 400 }
        );
      }

      const rawInput = body.imageBase64 || body.dataUrl || body.image || "";
      if (!rawInput || typeof rawInput !== "string") {
        return NextResponse.json(
          { ok: false, error: "Missing base64 image payload." },
          { status: 400 }
        );
      }

      const stripped = stripDataUrlPrefix(rawInput, body.mimeType);
      base64Image = stripped.base64;
      mimeType = stripped.mimeType || "image/jpeg";

      const decodedBytes = Buffer.from(base64Image, "base64").byteLength;
      if (decodedBytes === 0) {
        return NextResponse.json(
          { ok: false, error: "Provided base64 image could not be decoded." },
          { status: 400 }
        );
      }
      if (decodedBytes > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { ok: false, error: "Image exceeds 10 MB size limit." },
          { status: 400 }
        );
      }
    }

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        {
          ok: false,
          error: `Unsupported image type "${mimeType || "unknown"}". Please upload JPEG, PNG, or WebP.`,
        },
        { status: 400 }
      );
    }

    // Fetch existing bakery names so Gemini maps known suppliers, raw materials, and billers consistently
    let catalogHint = "";
    try {
      const db = await getBakeryState();
      catalogHint = [
        `Known raw_materials: ${db.raw_materials.map((r) => `${r.name} (${r.unit})`).join(", ")}`,
        `Known suppliers: ${db.suppliers.map((s) => s.name).join(", ")}`,
        `Known utility_bills: ${db.utility_bills.map((b) => b.name).join(", ")}`,
      ].join("\n");
    } catch {
      catalogHint = "";
    }

    const prompt = [
      "You are the accounting & inventory OCR assistant for Namma Fresh Bakes, a wholesale bakery in Bengaluru, India.",
      "Examine the uploaded supplier challan, delivery slip, utility bill, or expense receipt image (printed or handwritten, in English, Kannada, Hindi, Tamil, or Telugu).",
      "Extract structured data in JSON matching the response schema:",
      "- documentType: 'supplier_challan' for raw material/ingredient/packaging delivery invoices or challans; 'utility_bill' for BESCOM/electricity, BWSSB/water, shop rent, LPG/gas cylinder, or internet bills; 'expense_slip' for miscellaneous cash/UPI bakery expenses.",
      "- partyOrBillerName: supplier or utility/biller name (normalize to a matching known name if clearly the same entity).",
      "- billDate: YYYY-MM-DD if legible, else readable date string.",
      "- items: list of line items. Map ingredients/packaging (e.g., Maida, Sugar, Nandini Ghee, Sunflower Oil, Butter, Yeast) to inventoryCategory='raw_material'; finished bakery items to 'baked_product'; electricity/water/rent/gas/delivery/GST/misc charges to 'non_inventory'. Use units like bag, tin, kg, pcs, box, or unit.",
      "- totalAmountInr: final payable grand total in INR.",
      "- confidenceNotes: briefly flag any blurry, smudged, cut-off, or handwritten digits that the owner should double-check before posting.",
      catalogHint ? `\nBakery Master Catalog Reference:\n${catalogHint}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const configuredModel = process.env.GEMINI_VISION_MODEL?.trim();
    const candidateModels = Array.from(
      new Set(
        [
          configuredModel,
          "gemini-3.5-flash-lite",
          "gemini-4-hydrogen",
          "gemini-4-argon",
        ].filter((m): m is string => Boolean(m))
      )
    );

    const ai = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });

    let usedModel = candidateModels[0];
    let rawText = "";
    let lastError: unknown = null;

    for (let idx = 0; idx < candidateModels.length; idx += 1) {
      const candidate = candidateModels[idx];
      try {
        const interaction = await ai.interactions.create({
          model: candidate,
          store: false,
          input: [
            { type: "text", text: prompt },
            {
              type: "image",
              data: base64Image,
              mime_type: mimeType,
            },
          ],
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                documentType: {
                  type: "string",
                  enum: ["supplier_challan", "utility_bill", "expense_slip"],
                },
                partyOrBillerName: { type: "string" },
                billDate: { type: "string" },
                items: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      name: { type: "string" },
                      quantity: { type: "number" },
                      unit: { type: "string" },
                      unitPrice: { type: "number" },
                      lineTotal: { type: "number" },
                      inventoryCategory: {
                        type: "string",
                        enum: ["raw_material", "baked_product", "non_inventory"],
                      },
                    },
                    required: [
                      "name",
                      "quantity",
                      "unit",
                      "unitPrice",
                      "lineTotal",
                      "inventoryCategory",
                    ],
                  },
                },
                totalAmountInr: { type: "number" },
                confidenceNotes: { type: "string" },
              },
              required: [
                "documentType",
                "partyOrBillerName",
                "billDate",
                "items",
                "totalAmountInr",
                "confidenceNotes",
              ],
            },
          },
        });

        const candidateText = extractTextFromInteraction(interaction);
        if (candidateText) {
          usedModel = candidate;
          rawText = candidateText;
          break;
        }
        lastError = new Error(
          `Model ${candidate} returned an empty extraction response.`
        );
      } catch (modelErr) {
        lastError = modelErr;
        const msg =
          modelErr instanceof Error ? modelErr.message : String(modelErr);
        const isTransientOverload =
          msg.includes("503") ||
          msg.includes("429") ||
          msg.toLowerCase().includes("high demand") ||
          msg.toLowerCase().includes("unavailable");
        if (!isTransientOverload || idx === candidateModels.length - 1) {
          throw modelErr;
        }
      }
    }

    if (!rawText) {
      if (lastError instanceof Error) throw lastError;
      return NextResponse.json(
        {
          ok: false,
          error: "Gemini vision model returned an empty extraction response.",
        },
        { status: 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    const extracted = parseExtractedJson(rawText);
    const latency_ms = Math.max(1, Math.round(performance.now() - start));

    return NextResponse.json(
      {
        ok: true,
        latency_ms,
        model: usedModel,
        extracted,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const latency_ms = Math.max(1, Math.round(performance.now() - start));
    const message =
      err instanceof Error ? err.message : "Failed to extract bill image.";
    return NextResponse.json(
      { ok: false, latency_ms, error: message },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
