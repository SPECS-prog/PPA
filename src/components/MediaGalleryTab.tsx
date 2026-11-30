import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  Camera,
  Download,
  Expand,
  FileAudio,
  ImagePlus,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { PHOTO_TAGS, type AudioClip, type PhotoItem } from "../types/appraisal";
import { formatDuration } from "../utils/audio";

interface MediaGalleryTabProps {
  photos: PhotoItem[];
  clips: AudioClip[];
  onAddPhotos: (files: FileList, tag: string, caption: string) => Promise<void>;
  onUpdatePhoto: (photo: PhotoItem) => Promise<void>;
  onDeletePhoto: (photoId: string) => Promise<void>;
  onDeleteClip: (clipId: string) => Promise<void>;
}

function usePhotoUrl(photo: PhotoItem | null): string {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!photo) {
      setUrl("");
      return;
    }
    if (photo.blob) {
      const obj = URL.createObjectURL(photo.blob);
      setUrl(obj);
      return () => URL.revokeObjectURL(obj);
    }
    setUrl(photo.assetUrl || "");
  }, [photo]);
  return url;
}

function GalleryPhotoCard({
  photo,
  onView,
  onUpdatePhoto,
  onDeletePhoto,
}: {
  photo: PhotoItem;
  onView: (photo: PhotoItem) => void;
  onUpdatePhoto: (photo: PhotoItem) => Promise<void>;
  onDeletePhoto: (photoId: string) => Promise<void>;
}) {
  const url = usePhotoUrl(photo);
  const [imgError, setImgError] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [tagDraft, setTagDraft] = useState(photo.tag);
  const [captionDraft, setCaptionDraft] = useState(photo.caption);

  const handleSaveEdit = async () => {
    await onUpdatePhoto({
      ...photo,
      tag: tagDraft,
      caption: captionDraft.trim(),
    });
    setIsEditing(false);
  };

  const handleDownload = async () => {
    if (!url) return;
    const link = document.createElement("a");
    link.href = url;
    link.download = photo.fileName || `${photo.tag.toLowerCase().replace(/\s+/g, "-")}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800">
        {url && !imgError ? (
          <img
            src={url}
            alt={`${photo.tag} — ${photo.caption || "Property inspection"}`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            onClick={() => onView(photo)}
            className="h-full w-full cursor-pointer object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center text-slate-400 dark:text-slate-500">
            <Camera className="h-8 w-8" />
            <span className="mt-1.5 text-xs font-medium">{photo.tag}</span>
          </div>
        )}

        <button
          type="button"
          onClick={() => onView(photo)}
          aria-label={`View full size ${photo.tag}`}
          className="absolute right-2.5 top-2.5 flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl bg-slate-900/75 text-white backdrop-blur-sm transition-colors hover:bg-slate-900"
        >
          <Expand className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-1 flex-col justify-between p-4">
        {isEditing ? (
          <div className="space-y-2.5">
            <select
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              aria-label="Photo category tag"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {PHOTO_TAGS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <textarea
              rows={2}
              value={captionDraft}
              onChange={(e) => setCaptionDraft(e.target.value)}
              placeholder="Enter observation caption..."
              className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setTagDraft(photo.tag);
                  setCaptionDraft(photo.caption);
                  setIsEditing(false);
                }}
                className="min-h-[36px] rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className="min-h-[36px] rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Save
              </button>
            </div>
          </div>
        ) : (
          <>
            <div>
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {photo.tag}
                </span>
                <span className="tabular-nums">
                  {new Date(photo.createdAt).toLocaleDateString()}
                </span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {photo.caption || "No observation caption added."}
              </p>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit</span>
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleDownload}
                  aria-label={`Download ${photo.fileName}`}
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Download className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePhoto(photo.id)}
                  aria-label={`Delete ${photo.tag} photo`}
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </article>
  );
}

function AudioArchiveRow({
  clip,
  onDeleteClip,
}: {
  clip: AudioClip;
  onDeleteClip: (clipId: string) => Promise<void>;
}) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!clip.blob) {
      setUrl("");
      return;
    }
    const obj = URL.createObjectURL(clip.blob);
    setUrl(obj);
    return () => URL.revokeObjectURL(obj);
  }, [clip.blob]);

  const handleDownload = () => {
    if (!url) return;
    const ext = clip.mimeType.includes("wav")
      ? "wav"
      : clip.mimeType.includes("mp4")
      ? "m4a"
      : "webm";
    const link = document.createElement("a");
    link.href = url;
    link.download = `${clip.label.toLowerCase().replace(/\s+/g, "-")}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {clip.label}
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            · {new Date(clip.createdAt).toLocaleString()}
            {clip.durationSec > 0 ? ` · ${formatDuration(clip.durationSec)}` : ""}
          </span>
        </div>
        {clip.transcript && (
          <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
            {clip.transcript}
          </p>
        )}
        {url && (
          <audio
            controls
            preload="metadata"
            src={url}
            className="mt-2.5 h-9 w-full max-w-md"
          />
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleDownload}
          disabled={!url}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Download</span>
        </button>
        <button
          type="button"
          onClick={() => onDeleteClip(clip.id)}
          aria-label={`Delete ${clip.label}`}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function MediaGalleryTab({
  photos,
  clips,
  onAddPhotos,
  onUpdatePhoto,
  onDeletePhoto,
  onDeleteClip,
}: MediaGalleryTabProps) {
  const [filter, setFilter] = useState<"all" | "photos" | "audio">("all");
  const [lightboxPhoto, setLightboxPhoto] = useState<PhotoItem | null>(null);
  const lightboxUrl = usePhotoUrl(lightboxPhoto);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await onAddPhotos(files, PHOTO_TAGS[0], "");
    e.target.value = "";
  };

  const showPhotos = filter === "all" || filter === "photos";
  const showAudio = filter === "all" || filter === "audio";

  const photoCountLabel = useMemo(
    () => `Photos (${photos.length})`,
    [photos.length]
  );
  const audioCountLabel = useMemo(
    () => `Audio (${clips.length})`,
    [clips.length]
  );

  return (
    <div className="space-y-6">
      {/* Gallery Filter & Upload Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900 sm:inline-grid sm:w-auto"
          role="group"
          aria-label="Filter media archive"
        >
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              filter === "all"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
            }`}
          >
            All ({photos.length + clips.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("photos")}
            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
              filter === "photos"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
            }`}
          >
            {photoCountLabel}
          </button>
          <button
            type="button"
            onClick={() => setFilter("audio")}
            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
              filter === "audio"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
            }`}
          >
            {audioCountLabel}
          </button>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-slate-800 px-5 text-sm font-semibold text-white transition-colors hover:bg-slate-700 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap shrink-0"
        >
          <ImagePlus className="h-4 w-4" aria-hidden="true" />
          <span>Add Photos</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleUpload}
          className="hidden"
        />
      </div>

      {/* Inspection Photos Grid */}
      {showPhotos && (
        <section>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            Inspection Photographs
          </h2>
          {photos.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
              <Camera className="mx-auto h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                No inspection photos saved yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Capture photos in Field Capture or click Add Photos above.
              </p>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {photos.map((photo) => (
                <GalleryPhotoCard
                  key={photo.id}
                  photo={photo}
                  onView={setLightboxPhoto}
                  onUpdatePhoto={onUpdatePhoto}
                  onDeletePhoto={onDeletePhoto}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Audio Archive List */}
      {showAudio && (
        <section>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            Audio Recordings Archive
          </h2>
          {clips.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
              <FileAudio className="mx-auto h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                No saved audio clips for this property
              </p>
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              {clips.map((clip) => (
                <AudioArchiveRow
                  key={clip.id}
                  clip={clip}
                  onDeleteClip={onDeleteClip}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Full-Size Lightbox Modal */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={lightboxPhoto.tag}
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5 text-white">
              <div>
                <h3 className="font-display text-sm font-bold">{lightboxPhoto.tag}</h3>
                <p className="text-xs text-slate-400 tabular-nums">
                  {new Date(lightboxPhoto.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Close full-size viewer"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-black p-2">
              {lightboxUrl && (
                <img
                  src={lightboxUrl}
                  alt={lightboxPhoto.caption || lightboxPhoto.tag}
                  referrerPolicy="no-referrer"
                  className="max-h-[68vh] w-auto rounded-lg object-contain"
                />
              )}
            </div>
            {lightboxPhoto.caption && (
              <div className="border-t border-slate-800 bg-slate-900 px-5 py-3 text-sm text-slate-200">
                {lightboxPhoto.caption}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
