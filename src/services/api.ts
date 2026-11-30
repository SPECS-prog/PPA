import type { AudioClip, PhotoItem, PropertyFile } from "../types/appraisal";

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("Failed to encode media file."));
        return;
      }
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read media file."));
    reader.readAsDataURL(blob);
  });
}

async function compressPhotoForAi(
  photo: PhotoItem
): Promise<{ imageBase64: string; mimeType: string } | null> {
  try {
    let sourceUrl: string;
    let shouldRevoke = false;

    if (photo.blob) {
      sourceUrl = URL.createObjectURL(photo.blob);
      shouldRevoke = true;
    } else if (photo.assetUrl) {
      sourceUrl = photo.assetUrl;
    } else {
      return null;
    }

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image load failed"));
      el.src = sourceUrl;
    });

    const maxDim = 1280;
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;

    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      if (shouldRevoke) URL.revokeObjectURL(sourceUrl);
      return null;
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    if (shouldRevoke) {
      URL.revokeObjectURL(sourceUrl);
    }

    const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    const commaIdx = dataUrl.indexOf(",");
    return {
      imageBase64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl,
      mimeType: "image/jpeg",
    };
  } catch {
    return null;
  }
}

export async function transcribeAudioClip(clip: AudioClip): Promise<string> {
  if (!clip.blob) {
    throw new Error("Audio data is unavailable for this recording.");
  }

  const audioBase64 = await blobToBase64(clip.blob);
  const res = await fetch("/api/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      audioBase64,
      mimeType: clip.mimeType || "audio/webm",
      clipLabel: clip.label,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    transcript?: string;
    error?: string;
  };

  if (!res.ok) {
    throw new Error(payload.error || `Transcription failed (HTTP ${res.status}).`);
  }

  if (!payload.transcript) {
    throw new Error("No transcript text returned.");
  }

  return payload.transcript;
}

export async function generateAppraisalReport(params: {
  property: PropertyFile;
  clips: AudioClip[];
  photos: PhotoItem[];
}): Promise<string> {
  const { property, clips, photos } = params;

  const photoPayloads = await Promise.all(
    photos.slice(0, 12).map(async (photo) => {
      const encoded = await compressPhotoForAi(photo);
      return {
        tag: photo.tag,
        caption: photo.caption,
        imageBase64: encoded?.imageBase64,
        mimeType: encoded?.mimeType,
      };
    })
  );

  const transcripts = clips
    .filter((c) => c.transcript && c.transcript.trim().length > 0)
    .map((c) => ({
      label: c.label,
      createdAt: c.createdAt,
      text: c.transcript!,
    }));

  const res = await fetch("/api/generate-report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      property: {
        address: property.address,
        fileNumber: property.fileNumber,
        clientName: property.clientName,
        inspectionDate: property.inspectionDate,
      },
      fieldNotes: property.fieldNotes,
      transcripts,
      photos: photoPayloads,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    report?: string;
    error?: string;
  };

  if (!res.ok) {
    throw new Error(payload.error || `Report generation failed (HTTP ${res.status}).`);
  }

  if (!payload.report) {
    throw new Error("Empty report returned from server.");
  }

  return payload.report;
}
