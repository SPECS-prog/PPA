import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  Images,
  Mic,
  Moon,
  Sun,
} from "lucide-react";
import { AppraisalReportTab } from "./components/AppraisalReportTab";
import { FieldCaptureTab } from "./components/FieldCaptureTab";
import { MediaGalleryTab } from "./components/MediaGalleryTab";
import { NewPropertyModal } from "./components/NewPropertyModal";
import { PropertyListView } from "./components/PropertyListView";
import { generateAppraisalReport, transcribeAudioClip } from "./services/api";
import {
  deleteAudioClip,
  deletePhoto,
  deletePropertyCascade,
  getAllPropertyMediaCounts,
  getSavedTheme,
  listProperties,
  listPropertyAudioClips,
  listPropertyPhotos,
  saveAudioClip,
  savePhoto,
  saveProperty,
  saveTheme,
} from "./services/storage";
import type {
  AudioClip,
  PhotoItem,
  PropertyFile,
  PropertyStatus,
  WorkspaceTab,
} from "./types/appraisal";

export default function App() {
  const [theme, setTheme] = useState<"light" | "dark">(() => getSavedTheme());
  const [properties, setProperties] = useState<PropertyFile[]>([]);
  const [mediaCounts, setMediaCounts] = useState<
    Record<string, { photos: number; clips: number }>
  >({});
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("capture");
  const [clips, setClips] = useState<AudioClip[]>([]);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: "info" | "error" } | null>(
    null
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    saveTheme(theme);
  }, [theme]);

  const showToast = useCallback((message: string, tone: "info" | "error" = "info") => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refreshHomeList = useCallback(async () => {
    const [propsList, counts] = await Promise.all([
      listProperties(),
      getAllPropertyMediaCounts(),
    ]);
    setProperties(propsList);
    setMediaCounts(counts);
  }, []);

  useEffect(() => {
    refreshHomeList()
      .catch(() => showToast("Could not load local property storage.", "error"))
      .finally(() => setIsLoading(false));
  }, [refreshHomeList, showToast]);

  const activeProperty = useMemo(
    () => properties.find((p) => p.id === selectedPropertyId) || null,
    [properties, selectedPropertyId]
  );

  const loadPropertyWorkspace = useCallback(async (propertyId: string) => {
    const [propClips, propPhotos] = await Promise.all([
      listPropertyAudioClips(propertyId),
      listPropertyPhotos(propertyId),
    ]);
    setClips(propClips);
    setPhotos(propPhotos);
  }, []);

  const handleSelectProperty = async (propertyId: string) => {
    setSelectedPropertyId(propertyId);
    setActiveTab("capture");
    await loadPropertyWorkspace(propertyId);
  };

  const handleCreateProperty = async (input: {
    address: string;
    clientName: string;
    fileNumber: string;
    inspectionDate: string;
  }) => {
    const now = new Date().toISOString();
    const created: PropertyFile = {
      id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      address: input.address,
      clientName: input.clientName,
      fileNumber: input.fileNumber,
      inspectionDate: input.inspectionDate,
      status: "In Progress",
      fieldNotes: "",
      reportMarkdown: "",
      createdAt: now,
      updatedAt: now,
    };
    await saveProperty(created);
    await refreshHomeList();
    setSelectedPropertyId(created.id);
    setActiveTab("capture");
    setClips([]);
    setPhotos([]);
    showToast(`Created file ${created.fileNumber}`);
  };

  const handleDeleteProperty = async (propertyId: string) => {
    await deletePropertyCascade(propertyId);
    if (selectedPropertyId === propertyId) {
      setSelectedPropertyId(null);
      setClips([]);
      setPhotos([]);
    }
    await refreshHomeList();
    showToast("Property file deleted.");
  };

  const persistPropertyUpdate = useCallback(
    async (updated: PropertyFile) => {
      const stamped: PropertyFile = {
        ...updated,
        updatedAt: new Date().toISOString(),
      };
      setProperties((prev) => prev.map((p) => (p.id === stamped.id ? stamped : p)));
      await saveProperty(stamped);
    },
    []
  );

  const handleSaveClip = async (clip: AudioClip) => {
    await saveAudioClip(clip);
    setClips((prev) => [clip, ...prev]);
    await refreshHomeList();
    showToast(`Saved "${clip.label}" recording.`);
  };

  const handleDeleteClip = async (clipId: string) => {
    await deleteAudioClip(clipId);
    setClips((prev) => prev.filter((c) => c.id !== clipId));
    await refreshHomeList();
    showToast("Audio clip removed.");
  };

  const handleTranscribeClip = async (clip: AudioClip) => {
    if (!activeProperty) return;
    try {
      const transcript = await transcribeAudioClip(clip);
      const updatedClip: AudioClip = {
        ...clip,
        transcript,
        addedToNotes: true,
      };
      await saveAudioClip(updatedClip);
      setClips((prev) => prev.map((c) => (c.id === clip.id ? updatedClip : c)));

      const timeLabel = new Date(clip.createdAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      const entry = `[${clip.label} — ${timeLabel}]\n${transcript}`;
      const combinedNotes = activeProperty.fieldNotes.trim()
        ? `${activeProperty.fieldNotes.trim()}\n\n${entry}`
        : entry;

      await persistPropertyUpdate({
        ...activeProperty,
        fieldNotes: combinedNotes,
      });
      showToast(`Transcribed "${clip.label}" and appended to field notes.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Transcription failed.";
      showToast(msg, "error");
    }
  };

  const handleAddPhotos = async (files: FileList, tag: string, caption: string) => {
    if (!activeProperty) return;
    const added: PhotoItem[] = [];
    for (const file of Array.from(files)) {
      const photo: PhotoItem = {
        id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        propertyId: activeProperty.id,
        tag: tag || "General",
        caption: caption.trim(),
        mimeType: file.type || "image/jpeg",
        fileName: file.name || `inspection-${Date.now()}.jpg`,
        createdAt: new Date().toISOString(),
        blob: file,
      };
      await savePhoto(photo);
      added.push(photo);
    }
    setPhotos((prev) => [...added.reverse(), ...prev]);
    await refreshHomeList();
    showToast(`Added ${added.length} ${added.length === 1 ? "photo" : "photos"} to file.`);
  };

  const handleUpdatePhoto = async (updatedPhoto: PhotoItem) => {
    await savePhoto(updatedPhoto);
    setPhotos((prev) => prev.map((p) => (p.id === updatedPhoto.id ? updatedPhoto : p)));
  };

  const handleDeletePhoto = async (photoId: string) => {
    await deletePhoto(photoId);
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    await refreshHomeList();
    showToast("Photo removed.");
  };

  const handleGenerateReport = async () => {
    if (!activeProperty) return;
    setIsGeneratingReport(true);
    try {
      const reportMarkdown = await generateAppraisalReport({
        property: activeProperty,
        clips,
        photos,
      });
      await persistPropertyUpdate({
        ...activeProperty,
        reportMarkdown,
        status: "Draft Ready",
        reportGeneratedAt: new Date().toISOString(),
      });
      showToast("USPAP narrative report generated.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Report generation failed.";
      showToast(msg, "error");
    } finally {
      setIsGeneratingReport(false);
    }
  };

  const handleToggleStatus = async (status: PropertyStatus) => {
    if (!activeProperty) return;
    await persistPropertyUpdate({ ...activeProperty, status });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-150 dark:bg-slate-950 dark:text-slate-100">
      {/* Compact Sticky Top Header (<= 56px for mobile sticky cap compliance) */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand or Back Navigation */}
          <div className="flex min-w-0 items-center gap-3">
            {activeProperty ? (
              <button
                type="button"
                onClick={() => setSelectedPropertyId(null)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Files</span>
              </button>
            ) : (
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0">
                P.P.A. App
              </span>
            )}
          </div>

          {/* Zone 2: Active Property Context Title (when inside workspace) */}
          {activeProperty && (
            <div className="min-w-0 flex-1 text-center md:text-left">
              <p className="truncate font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                {activeProperty.address}
              </p>
            </div>
          )}

          {/* Zone 3: Theme Toggle + Single Context Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className={activeProperty ? "pb-24 md:pb-10" : "pb-10"}>
        {isLoading ? (
          <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading property inspection workspace...
          </div>
        ) : !activeProperty ? (
          <PropertyListView
            properties={properties}
            mediaCounts={mediaCounts}
            onSelectProperty={handleSelectProperty}
            onOpenNewProperty={() => setIsNewModalOpen(true)}
            onDeleteProperty={handleDeleteProperty}
          />
        ) : (
          <div className="mx-auto w-full max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
            {/* Property File Summary & Status Bar */}
            <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 dark:border-slate-800 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                    {activeProperty.fileNumber}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeProperty.clientName}</span>
                  <span aria-hidden="true">·</span>
                  <span>Inspected {activeProperty.inspectionDate}</span>
                </div>
                <h1 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-slate-50 sm:text-2xl">
                  {activeProperty.address}
                </h1>
              </div>

              {/* Status Switcher */}
              <div
                className="inline-grid grid-cols-2 gap-1 self-start rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900 md:self-auto"
                role="group"
                aria-label="Property file status"
              >
                <button
                  type="button"
                  onClick={() => handleToggleStatus("In Progress")}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeProperty.status === "In Progress"
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>In Progress</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleStatus("Draft Ready")}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    activeProperty.status === "Draft Ready"
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Draft Ready</span>
                </button>
              </div>
            </div>

            {/* Desktop / Tablet Segmented Workspace Tabs */}
            <nav
              className="mt-5 hidden grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-slate-100 p-1.5 dark:border-slate-800 dark:bg-slate-900 md:grid"
              aria-label="Property workspace sections"
            >
              <button
                type="button"
                onClick={() => setActiveTab("capture")}
                className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === "capture"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-emerald-400"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
                <span>Field Capture</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("gallery")}
                className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  activeTab === "gallery"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-emerald-400"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                <Images className="h-4 w-4" aria-hidden="true" />
                <span>Media Gallery ({photos.length + clips.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("report")}
                className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === "report"
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-emerald-400"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>Appraisal Narrative Report</span>
              </button>
            </nav>

            {/* Active Tab Content */}
            <div className="mt-5">
              {activeTab === "capture" && (
                <FieldCaptureTab
                  property={activeProperty}
                  clips={clips}
                  photos={photos}
                  onSaveClip={handleSaveClip}
                  onDeleteClip={handleDeleteClip}
                  onTranscribeClip={handleTranscribeClip}
                  onUpdateFieldNotes={(notes) =>
                    persistPropertyUpdate({ ...activeProperty, fieldNotes: notes })
                  }
                  onAddPhotos={handleAddPhotos}
                  onUpdatePhoto={handleUpdatePhoto}
                />
              )}

              {activeTab === "gallery" && (
                <MediaGalleryTab
                  photos={photos}
                  clips={clips}
                  onAddPhotos={handleAddPhotos}
                  onUpdatePhoto={handleUpdatePhoto}
                  onDeletePhoto={handleDeletePhoto}
                  onDeleteClip={handleDeleteClip}
                />
              )}

              {activeTab === "report" && (
                <AppraisalReportTab
                  property={activeProperty}
                  clips={clips}
                  photos={photos}
                  isGenerating={isGeneratingReport}
                  onGenerateReport={handleGenerateReport}
                  onUpdateReportMarkdown={(md) =>
                    persistPropertyUpdate({ ...activeProperty, reportMarkdown: md })
                  }
                  onNotify={(msg) => showToast(msg)}
                />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (Inside Property Workspace only) */}
      {activeProperty && (
        <nav
          className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe dark:border-slate-800 dark:bg-slate-900/95 md:hidden"
          aria-label="Mobile workspace tabs"
        >
          <div className="grid h-[60px] grid-cols-3 items-center">
            <button
              type="button"
              onClick={() => setActiveTab("capture")}
              className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                activeTab === "capture"
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <Mic className="h-5 w-5" aria-hidden="true" />
              <span>Capture</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("gallery")}
              className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors tabular-nums ${
                activeTab === "gallery"
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <Images className="h-5 w-5" aria-hidden="true" />
              <span>Gallery ({photos.length + clips.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("report")}
              className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                activeTab === "report"
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <FileText className="h-5 w-5" aria-hidden="true" />
              <span>Report</span>
            </button>
          </div>
        </nav>
      )}

      {/* New Property Modal */}
      <NewPropertyModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        onCreate={handleCreateProperty}
      />

      {/* Non-blocking Toast Banner */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-20 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg md:bottom-6 ${
            toast.tone === "error"
              ? "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200"
              : "border-slate-700 bg-slate-900 text-white dark:border-slate-700 dark:bg-slate-800"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
