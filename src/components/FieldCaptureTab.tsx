import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  Camera,
  Check,
  FileAudio,
  ImagePlus,
  Loader2,
  Mic,
  Pause,
  Play,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import {
  AUDIO_CLIP_PRESETS,
  PHOTO_TAGS,
  type AudioClip,
  type PhotoItem,
  type PropertyFile,
} from "../types/appraisal";
import { formatDuration, formatPreciseTimer } from "../utils/audio";

interface FieldCaptureTabProps {
  property: PropertyFile;
  clips: AudioClip[];
  photos: PhotoItem[];
  onSaveClip: (clip: AudioClip) => Promise<void>;
  onDeleteClip: (clipId: string) => Promise<void>;
  onTranscribeClip: (clip: AudioClip) => Promise<void>;
  onUpdateFieldNotes: (notes: string) => void;
  onAddPhotos: (files: FileList, tag: string, caption: string) => Promise<void>;
  onUpdatePhoto: (photo: PhotoItem) => Promise<void>;
}

function AudioBlobPlayer({ clip }: { clip: AudioClip }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!clip.blob) {
      setUrl(null);
      return;
    }
    const objUrl = URL.createObjectURL(clip.blob);
    setUrl(objUrl);
    return () => {
      URL.revokeObjectURL(objUrl);
    };
  }, [clip.blob]);

  if (!url) {
    return (
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Audio playback unavailable for this clip.
      </p>
    );
  }

  return (
    <audio
      controls
      preload="metadata"
      src={url}
      className="h-10 w-full rounded-lg"
      aria-label={`Play ${clip.label}`}
    />
  );
}

function PhotoThumbnail({ photo }: { photo: PhotoItem }) {
  const [url, setUrl] = useState<string>(photo.assetUrl || "");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (photo.blob) {
      const objUrl = URL.createObjectURL(photo.blob);
      setUrl(objUrl);
      return () => URL.revokeObjectURL(objUrl);
    }
    setUrl(photo.assetUrl || "");
  }, [photo.blob, photo.assetUrl]);

  if (!url || failed) {
    return (
      <div className="flex h-20 w-24 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
        <Camera className="h-6 w-6" />
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={`${photo.tag}: ${photo.caption || "Inspection photo"}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-20 w-24 shrink-0 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
    />
  );
}

export function FieldCaptureTab({
  property,
  clips,
  photos,
  onSaveClip,
  onDeleteClip,
  onTranscribeClip,
  onUpdateFieldNotes,
  onAddPhotos,
  onUpdatePhoto,
}: FieldCaptureTabProps) {
  // Audio Recorder State
  const [clipLabel, setClipLabel] = useState<string>(AUDIO_CLIP_PRESETS[0]);
  const [recState, setRecState] = useState<"idle" | "recording" | "paused">("idle");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => new Array(20).fill(0.08));
  const [recorderError, setRecorderError] = useState("");
  const [transcribingIds, setTranscribingIds] = useState<Record<string, boolean>>({});

  // Photo Capture State
  const [selectedTag, setSelectedTag] = useState<string>(PHOTO_TAGS[0]);
  const [photoCaption, setPhotoCaption] = useState("");
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef(0);
  const segmentStartRef = useRef(0);
  const clipLabelRef = useRef(clipLabel);

  useEffect(() => {
    clipLabelRef.current = clipLabel;
  }, [clipLabel]);

  const cleanupAudioHardware = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setLevels(new Array(20).fill(0.08));
  };

  useEffect(() => {
    return () => {
      cleanupAudioHardware();
    };
  }, []);

  const startVisualizerLoop = () => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const tick = () => {
      if (!analyserRef.current) return;
      analyserRef.current.getByteFrequencyData(dataArray);
      const bars: number[] = [];
      const step = Math.max(1, Math.floor(bufferLength / 20));
      for (let i = 0; i < 20; i++) {
        let sum = 0;
        for (let j = 0; j < step; j++) {
          sum += dataArray[i * step + j] || 0;
        }
        const avg = sum / step / 255;
        bars.push(Math.max(0.08, Math.min(1, avg * 1.6)));
      }
      setLevels(bars);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const startRecording = async () => {
    setRecorderError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setRecorderError(
        "Audio recording is not supported in this browser. You can still upload an audio file below."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const mimeType =
        preferredTypes.find((type) => MediaRecorder.isTypeSupported(type)) || "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const finalDurationSec = Math.max(
          1,
          Math.round(
            (accumulatedMsRef.current +
              (segmentStartRef.current > 0 ? Date.now() - segmentStartRef.current : 0)) /
              1000
          )
        );
        const resolvedMime = (recorder.mimeType || mimeType || "audio/webm").split(";")[0];
        const blob = new Blob(chunksRef.current, { type: resolvedMime });
        cleanupAudioHardware();
        setRecState("idle");
        setElapsedMs(0);
        accumulatedMsRef.current = 0;
        segmentStartRef.current = 0;

        if (blob.size > 0) {
          const newClip: AudioClip = {
            id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            propertyId: property.id,
            label: clipLabelRef.current.trim() || "Field Walkthrough",
            mimeType: resolvedMime,
            durationSec: finalDurationSec,
            createdAt: new Date().toISOString(),
            blob,
            addedToNotes: false,
          };
          await onSaveClip(newClip);
        }
      };

      // Set up Web Audio API analyser for real-time audio meter
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        audioCtxRef.current = audioCtx;
        analyserRef.current = analyser;
        startVisualizerLoop();
      }

      accumulatedMsRef.current = 0;
      segmentStartRef.current = Date.now();
      setElapsedMs(0);
      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecState("recording");

      timerIntervalRef.current = window.setInterval(() => {
        const current =
          accumulatedMsRef.current +
          (segmentStartRef.current > 0 ? Date.now() - segmentStartRef.current : 0);
        setElapsedMs(current);
      }, 100);
    } catch (err) {
      cleanupAudioHardware();
      setRecState("idle");
      const msg = err instanceof Error ? err.message : "Microphone access denied";
      setRecorderError(
        `Could not access microphone (${msg}). Check browser permissions or upload an audio clip.`
      );
    }
  };

  const pauseOrResumeRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;

    if (recState === "recording" && recorder.state === "recording") {
      recorder.pause();
      if (segmentStartRef.current > 0) {
        accumulatedMsRef.current += Date.now() - segmentStartRef.current;
        segmentStartRef.current = 0;
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      setLevels(new Array(20).fill(0.08));
      setRecState("paused");
    } else if (recState === "paused" && recorder.state === "paused") {
      recorder.resume();
      segmentStartRef.current = Date.now();
      startVisualizerLoop();
      setRecState("recording");
    }
  };

  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    if (recorder.state !== "inactive") {
      if (recState === "recording" && segmentStartRef.current > 0) {
        accumulatedMsRef.current += Date.now() - segmentStartRef.current;
        segmentStartRef.current = 0;
      }
      recorder.stop();
    }
  };

  const handleAudioFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const newClip: AudioClip = {
      id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      propertyId: property.id,
      label: clipLabel.trim() || file.name.replace(/\.[^/.]+$/, ""),
      mimeType: file.type || "audio/mp3",
      durationSec: 0,
      createdAt: new Date().toISOString(),
      blob: file,
      addedToNotes: false,
    };
    await onSaveClip(newClip);
  };

  const handleTranscribeClick = async (clip: AudioClip) => {
    setTranscribingIds((prev) => ({ ...prev, [clip.id]: true }));
    try {
      await onTranscribeClip(clip);
    } finally {
      setTranscribingIds((prev) => ({ ...prev, [clip.id]: false }));
    }
  };

  const handlePhotoFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsSavingPhoto(true);
    try {
      await onAddPhotos(files, selectedTag, photoCaption);
      setPhotoCaption("");
    } finally {
      setIsSavingPhoto(false);
      e.target.value = "";
    }
  };

  const recentPhotos = useMemo(() => photos.slice(0, 4), [photos]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Column (Desktop 7 cols): Audio Recorder & Saved Clips */}
      <div className="space-y-6 lg:col-span-7">
        {/* Voice Recorder Panel */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                Field Voice Recorder
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Dictate exterior, interior, and mechanical observations hands-free.
              </p>
            </div>
            <div className="flex items-center gap-2 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {recState === "recording" && (
                <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                  REC
                </span>
              )}
              {recState === "paused" && (
                <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                  PAUSED
                </span>
              )}
              <span>{formatPreciseTimer(elapsedMs)}</span>
            </div>
          </div>

          {/* Clip Label Presets */}
          <div className="mt-4">
            <label
              htmlFor="clip-label-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Section / Clip Label
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {AUDIO_CLIP_PRESETS.map((preset) => {
                const isSelected = clipLabel === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={recState !== "idle"}
                    onClick={() => setClipLabel(preset)}
                    className={`min-h-[36px] rounded-lg border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                      isSelected
                        ? "border-slate-800 bg-slate-800 text-white dark:border-emerald-600 dark:bg-emerald-600"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            <input
              id="clip-label-input"
              type="text"
              value={clipLabel}
              disabled={recState !== "idle"}
              onChange={(e) => setClipLabel(e.target.value)}
              placeholder="Custom walkthrough label..."
              className="mt-2.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {/* Live Audio Level Visualizer */}
          <div
            className="mt-4 flex h-14 items-end justify-between gap-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950"
            aria-label="Live microphone level meter"
          >
            {levels.map((val, idx) => (
              <div
                key={idx}
                className={`w-full rounded-sm transition-transform duration-75 ${
                  recState === "recording"
                    ? "bg-emerald-600 dark:bg-emerald-500"
                    : recState === "paused"
                    ? "bg-amber-500"
                    : "bg-slate-300 dark:bg-slate-700"
                }`}
                style={{
                  height: `${Math.round(val * 100)}%`,
                }}
              />
            ))}
          </div>

          {recorderError && (
            <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
              {recorderError}
            </p>
          )}

          {/* Thumb-Friendly Recorder Controls */}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            {recState === "idle" ? (
              <>
                <button
                  type="button"
                  onClick={startRecording}
                  className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2.5 rounded-xl bg-slate-800 px-6 text-base font-semibold text-white shadow-sm transition-colors hover:bg-slate-700 active:scale-[0.99] dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  <Mic className="h-5 w-5" aria-hidden="true" />
                  <span>Record Voice Memo</span>
                </button>
                <button
                  type="button"
                  onClick={() => audioFileInputRef.current?.click()}
                  className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Import Audio</span>
                </button>
                <input
                  ref={audioFileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleAudioFileUpload}
                  className="hidden"
                />
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={pauseOrResumeRecording}
                  className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-base font-semibold text-slate-900 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  {recState === "paused" ? (
                    <>
                      <Play className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                      <span>Resume</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-5 w-5 text-amber-600" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 text-base font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 active:scale-[0.99]"
                >
                  <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>Stop &amp; Save Clip</span>
                </button>
              </>
            )}
          </div>
        </section>

        {/* Saved Recordings List */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              Saved Recordings ({clips.length})
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Stored locally in file
            </span>
          </div>

          {clips.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-6 text-center dark:border-slate-800">
              <FileAudio className="mx-auto h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                No audio clips recorded yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Tap Record Voice Memo above to dictate property observations.
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {clips.map((clip) => {
                const isTranscribing = Boolean(transcribingIds[clip.id]);
                const timeFormatted = new Date(clip.createdAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                });
                const dateFormatted = new Date(clip.createdAt).toLocaleDateString();

                return (
                  <div key={clip.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {clip.label}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {dateFormatted} · {timeFormatted}
                          {clip.durationSec > 0 ? ` · ${formatDuration(clip.durationSec)}` : ""}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteClip(clip.id)}
                        aria-label={`Delete ${clip.label}`}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3">
                      <AudioBlobPlayer clip={clip} />
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        disabled={isTranscribing}
                        onClick={() => handleTranscribeClick(clip)}
                        className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors sm:w-auto whitespace-nowrap shrink-0 ${
                          clip.addedToNotes
                            ? "border border-emerald-600/30 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-300"
                            : "bg-slate-800 text-white hover:bg-slate-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                        } disabled:opacity-60`}
                      >
                        {isTranscribing ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            <span>Transcribing via Gemini...</span>
                          </>
                        ) : clip.addedToNotes ? (
                          <>
                            <Check className="h-4 w-4" aria-hidden="true" />
                            <span>Transcribed · Re-Transcribe &amp; Append</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-4 w-4" aria-hidden="true" />
                            <span>Transcribe &amp; Add to Notes</span>
                          </>
                        )}
                      </button>
                    </div>

                    {clip.transcript && (
                      <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:bg-slate-950 dark:text-slate-300">
                        {clip.transcript}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Right Column (Desktop 5 cols): Photo Capture + Field Notes */}
      <div className="space-y-6 lg:col-span-5">
        {/* Photo Capture & Upload Panel */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
            Inspection Photo Capture
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Select a room or feature tag, then snap a photo or upload from gallery.
          </p>

          <div className="mt-4">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Quick Room / Feature Tag
            </span>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PHOTO_TAGS.map((tag) => {
                const active = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(tag)}
                    className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? "border-slate-800 bg-slate-800 text-white dark:border-emerald-600 dark:bg-emerald-600"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-3.5">
            <label
              htmlFor="photo-caption-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Observation Caption (Optional)
            </label>
            <input
              id="photo-caption-input"
              type="text"
              value={photoCaption}
              onChange={(e) => setPhotoCaption(e.target.value)}
              placeholder="e.g., Minor shingle wear near SE valley..."
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={isSavingPhoto}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-700 active:scale-[0.99] dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-60"
            >
              <Camera className="h-5 w-5" aria-hidden="true" />
              <span>Take Photo</span>
            </button>
            <button
              type="button"
              disabled={isSavingPhoto}
              onClick={() => galleryInputRef.current?.click()}
              className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 active:scale-[0.99] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 disabled:opacity-60"
            >
              <ImagePlus className="h-5 w-5" aria-hidden="true" />
              <span>Upload</span>
            </button>

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoFiles}
              className="hidden"
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handlePhotoFiles}
              className="hidden"
            />
          </div>

          {recentPhotos.length > 0 && (
            <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Recent Captures ({photos.length} total)
              </p>
              <div className="mt-3 space-y-3">
                {recentPhotos.map((photo) => (
                  <div
                    key={photo.id}
                    className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <PhotoThumbnail photo={photo} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {photo.tag}
                      </p>
                      <input
                        type="text"
                        value={photo.caption}
                        onChange={(e) =>
                          onUpdatePhoto({ ...photo, caption: e.target.value })
                        }
                        placeholder="Add caption..."
                        aria-label={`Caption for ${photo.tag}`}
                        className="mt-1.5 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Field Inspection Notes */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              Consolidated Field Notes
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {property.fieldNotes.trim()
                ? `${property.fieldNotes.trim().split(/\s+/).length} words`
                : "0 words"}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Transcribed recordings append here automatically. Edit or add direct notes anytime.
          </p>
          <textarea
            value={property.fieldNotes}
            onChange={(e) => onUpdateFieldNotes(e.target.value)}
            rows={9}
            aria-label="Consolidated field inspection notes"
            placeholder="Field inspection observations, room dimensions, updates, mechanical condition, deferred maintenance..."
            className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </section>
      </div>
    </div>
  );
}
