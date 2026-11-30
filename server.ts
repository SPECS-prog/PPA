import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/wav",
  "audio/x-wav",
  "audio/mp3",
  "audio/mpeg",
  "audio/ogg",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/aac",
]);

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("GEMINI_API_KEY_MISSING");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function normalizeMimeType(raw: string): string {
  return raw.split(";")[0].trim().toLowerCase();
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? Number((err as { status?: number }).status)
          : 0;
      const isTransient = status === 429 || status >= 500 || status === 0;
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  if (err instanceof Error && err.message === "GEMINI_API_KEY_MISSING") {
    return {
      status: 503,
      message:
        "Gemini API key is not configured. Please add GEMINI_API_KEY in the Settings > Secrets panel.",
    };
  }
  const status =
    typeof err === "object" && err !== null && "status" in err
      ? Number((err as { status?: number }).status)
      : 500;
  const rawMessage = err instanceof Error ? err.message : "Unknown Gemini API error";

  if (status === 403 || status === 401 || rawMessage.includes("API_KEY_INVALID") || rawMessage.includes("PERMISSION_DENIED")) {
    return {
      status: 403,
      message:
        "Gemini API authentication failed. Please verify your GEMINI_API_KEY in the Settings > Secrets panel.",
    };
  }
  if (status === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message:
        "Gemini API rate limit or quota exceeded. Please retry shortly or check your billing quota in Settings > Secrets.",
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage || "Failed to process Gemini AI request.",
  };
}

interface PhotoInput {
  tag?: string;
  caption?: string;
  imageBase64?: string;
  mimeType?: string;
}

interface GenerateReportBody {
  property?: {
    address?: string;
    fileNumber?: string;
    clientName?: string;
    inspectionDate?: string;
  };
  fieldNotes?: string;
  transcripts?: Array<{ label?: string; createdAt?: string; text?: string }>;
  photos?: PhotoInput[];
}

async function startServer(): Promise<void> {
  const app = express();

  app.use(express.json({ limit: "40mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post("/api/transcribe", async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        audioBase64?: unknown;
        mimeType?: unknown;
        clipLabel?: unknown;
      };

      if (typeof body.audioBase64 !== "string" || body.audioBase64.length === 0) {
        res.status(400).json({ error: "Audio recording payload is required." });
        return;
      }

      const audioBase64 = body.audioBase64;
      if (audioBase64.length > 35_000_000) {
        res.status(413).json({ error: "Audio file is too large. Please keep clips under 25 MB." });
        return;
      }

      const rawMime = typeof body.mimeType === "string" ? body.mimeType : "audio/webm";
      const mimeType = normalizeMimeType(rawMime);
      if (!ALLOWED_AUDIO_MIMES.has(mimeType)) {
        res.status(400).json({ error: `Unsupported audio format: ${mimeType}` });
        return;
      }

      const clipLabel =
        typeof body.clipLabel === "string" && body.clipLabel.trim().length > 0
          ? body.clipLabel.trim().slice(0, 120)
          : "Field Inspection Audio";

      const ai = getAiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-3.5-transcribe",
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: mimeType === "audio/x-wav" ? "audio/wav" : mimeType,
                  data: audioBase64,
                },
              },
              {
                text: `Transcribe this residential real estate appraisal field inspection audio clip ("${clipLabel}") verbatim with clean punctuation. Preserve architectural terminology, room names, materials, dimensions, and condition observations accurately. Output only the clean transcript text without commentary.`,
              },
            ],
          },
        })
      );

      const transcript = (response.text || "").trim();
      if (!transcript) {
        res.status(422).json({
          error: "No speech was detected in this recording. Try recording closer to the microphone.",
        });
        return;
      }

      res.json({ transcript });
    } catch (err: unknown) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post("/api/generate-report", async (req: Request, res: Response) => {
    try {
      const body = req.body as GenerateReportBody;
      const property = body.property;
      if (!property || typeof property.address !== "string" || !property.address.trim()) {
        res.status(400).json({ error: "Property address is required to generate a report." });
        return;
      }

      const address = property.address.trim().slice(0, 300);
      const fileNumber =
        typeof property.fileNumber === "string" ? property.fileNumber.trim().slice(0, 100) : "N/A";
      const clientName =
        typeof property.clientName === "string" ? property.clientName.trim().slice(0, 200) : "N/A";
      const inspectionDate =
        typeof property.inspectionDate === "string"
          ? property.inspectionDate.trim().slice(0, 50)
          : "N/A";

      const fieldNotes =
        typeof body.fieldNotes === "string" ? body.fieldNotes.trim().slice(0, 30_000) : "";

      const transcripts = Array.isArray(body.transcripts)
        ? body.transcripts
            .filter((t) => t && typeof t.text === "string" && t.text.trim().length > 0)
            .slice(0, 30)
            .map((t, idx) => {
              const label = typeof t.label === "string" && t.label.trim() ? t.label.trim() : `Clip ${idx + 1}`;
              return `- [${label}]: ${t.text!.trim().slice(0, 5000)}`;
            })
        : [];

      const photos = Array.isArray(body.photos) ? body.photos.slice(0, 16) : [];

      if (!fieldNotes && transcripts.length === 0 && photos.length === 0) {
        res.status(400).json({
          error:
            "Please add field notes, transcribed audio clips, or inspection photos before generating the appraisal narrative.",
        });
        return;
      }

      const parts: Array<
        | { text: string }
        | { inlineData: { mimeType: string; data: string } }
      > = [];

      const photoDescriptions: string[] = [];
      for (let i = 0; i < photos.length; i++) {
        const photo = photos[i];
        const tag = typeof photo.tag === "string" && photo.tag.trim() ? photo.tag.trim() : "General";
        const caption =
          typeof photo.caption === "string" && photo.caption.trim()
            ? photo.caption.trim()
            : "No caption provided";
        photoDescriptions.push(`Photo ${i + 1} [${tag}]: ${caption}`);

        if (
          typeof photo.imageBase64 === "string" &&
          photo.imageBase64.length > 0 &&
          photo.imageBase64.length < 8_000_000 &&
          typeof photo.mimeType === "string"
        ) {
          const cleanMime = normalizeMimeType(photo.mimeType);
          if (ALLOWED_IMAGE_MIMES.has(cleanMime)) {
            parts.push({
              inlineData: {
                mimeType: cleanMime === "image/jpg" ? "image/jpeg" : cleanMime,
                data: photo.imageBase64,
              },
            });
          }
        }
      }

      const promptText = `Prepare a formal residential appraisal narrative report based strictly on the following inspection record and attached inspection photographs.

SUBJECT PROPERTY METADATA:
- Subject Street Address: ${address}
- File / Case Number: ${fileNumber}
- Client / Lender: ${clientName}
- Inspection Date: ${inspectionDate}

FIELD INSPECTION NOTES:
${fieldNotes || "(None recorded separately)"}

TRANSCRIBED FIELD AUDIO CLIPS:
${transcripts.length > 0 ? transcripts.join("\n") : "(No transcribed audio clips)"}

INSPECTION PHOTOGRAPH LOG:
${photoDescriptions.length > 0 ? photoDescriptions.join("\n") : "(No photos logged)"}

REQUIRED OUTPUT FORMAT (use these exact Markdown H2 headings):
## Subject Property Overview & Neighborhood Context
## Site & Exterior Improvements
## Interior Layout & Condition
## Functional Utility, Deferred Maintenance & Adverse Conditions

INSTRUCTIONS:
1. Synthesize both the written/transcribed observations AND visual details directly observable in the attached photographs (siding type, roof material/wear, cabinetry, countertops, flooring, visible deferred maintenance, etc.).
2. Under "Site & Exterior Improvements", cover construction style, roof, siding, windows, foundation (if observed), and lot/site utility.
3. Under "Interior Layout & Condition", cover flooring, kitchen/bath updates, mechanicals/HVAC/plumbing/electrical (if observed), and provide an objective UAD C1-C6 Condition Rating estimate clearly supported by the observed evidence.
4. Under "Functional Utility, Deferred Maintenance & Adverse Conditions", detail any observed functional obsolescence, deferred maintenance items, or adverse site/environmental conditions (or state explicitly if none were observed during the inspection).
5. Maintain strict USPAP objectivity: third-person, neutral, factual prose. Do NOT fabricate room counts, gross living area (GLA) square footage, site acreage, year built, or comparable sales data if not present in the field notes.`;

      parts.push({ text: promptText });

      const ai = getAiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: { parts },
          config: {
            systemInstruction:
              "You are a Certified Residential Real Estate Appraiser writing USPAP-compliant appraisal narrative addenda suitable for insertion into URAR / Form 1004, TOTAL, ACI, and ClickFORMS software. Write in authoritative, objective, third-person prose. Never invent unverified numerical measurements or market data. Use clear Markdown headings (##) and concise bullet points only where enumerating specific repairs or observed components.",
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
          },
        })
      );

      const report = (response.text || "").trim();
      if (!report) {
        res.status(502).json({ error: "Gemini returned an empty narrative report. Please retry." });
        return;
      }

      res.json({ report });
    } catch (err: unknown) {
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*path}", (_req: Request, res: Response) => {
      const indexHtml = path.join(distPath, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`P.P.A. App server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start P.P.A. App server:", err);
  process.exit(1);
});
