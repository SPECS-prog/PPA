export type PropertyStatus = "In Progress" | "Draft Ready";

export type WorkspaceTab = "capture" | "gallery" | "report";

export interface AudioClip {
  id: string;
  propertyId: string;
  label: string;
  mimeType: string;
  durationSec: number;
  createdAt: string;
  blob?: Blob;
  transcript?: string;
  addedToNotes?: boolean;
  isTranscribing?: boolean;
}

export interface PhotoItem {
  id: string;
  propertyId: string;
  tag: string;
  caption: string;
  mimeType: string;
  fileName: string;
  createdAt: string;
  blob?: Blob;
  assetUrl?: string;
}

export interface PropertyFile {
  id: string;
  address: string;
  clientName: string;
  fileNumber: string;
  inspectionDate: string;
  status: PropertyStatus;
  fieldNotes: string;
  reportMarkdown: string;
  reportGeneratedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export const PHOTO_TAGS = [
  "Front Elevation",
  "Rear Elevation",
  "Street Scene",
  "Kitchen",
  "Living Area",
  "Primary Bath",
  "Basement / Mechanicals",
  "Deferred Maintenance - Roof",
  "Deferred Maintenance - Exterior",
  "Site / Lot",
] as const;

export const AUDIO_CLIP_PRESETS = [
  "Exterior Walkthrough",
  "Interior Main Level",
  "Upper Level / Bedrooms",
  "Basement & Mechanicals",
  "Site & Neighborhood",
] as const;
