import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  FolderPlus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { PropertyFile, PropertyStatus } from "../types/appraisal";

interface PropertyListViewProps {
  properties: PropertyFile[];
  mediaCounts: Record<string, { photos: number; clips: number }>;
  onSelectProperty: (propertyId: string) => void;
  onOpenNewProperty: () => void;
  onDeleteProperty: (propertyId: string) => void;
}

export function PropertyListView({
  properties,
  mediaCounts,
  onSelectProperty,
  onOpenNewProperty,
  onDeleteProperty,
}: PropertyListViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | PropertyStatus>("All");
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const filteredProperties = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return properties.filter((item) => {
      const matchesStatus = statusFilter === "All" || item.status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        item.address.toLowerCase().includes(q) ||
        item.fileNumber.toLowerCase().includes(q) ||
        item.clientName.toLowerCase().includes(q)
      );
    });
  }, [properties, searchQuery, statusFilter]);

  const counts = useMemo(() => {
    let inProgress = 0;
    let draftReady = 0;
    for (const p of properties) {
      if (p.status === "Draft Ready") draftReady++;
      else inProgress++;
    }
    return { total: properties.length, inProgress, draftReady };
  }, [properties]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Workspace Header & Primary Action */}
      <div className="flex flex-col gap-5 border-b border-slate-200 pb-6 dark:border-slate-800 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
            Property Inspection Files
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Select an active assignment for field capture or start a new appraisal folder.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewProperty}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl bg-slate-800 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-700 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500 md:w-auto shrink-0 whitespace-nowrap"
        >
          <FolderPlus className="h-5 w-5" aria-hidden="true" />
          <span>+ New Property</span>
        </button>
      </div>

      {/* Search & Status Filter Toolbar */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search address, file number, or lender..."
            aria-label="Search property files"
            className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div
          className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900 sm:inline-grid sm:w-auto"
          role="group"
          aria-label="Filter properties by status"
        >
          {(["All", "In Progress", "Draft Ready"] as const).map((status) => {
            const active = statusFilter === status;
            const count =
              status === "All"
                ? counts.total
                : status === "In Progress"
                ? counts.inProgress
                : counts.draftReady;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  active
                    ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                {status} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Property Cards Grid */}
      {filteredProperties.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            No matching property files
          </p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {searchQuery || statusFilter !== "All"
              ? "Adjust your search query or status filter to view assignments."
              : "Create your first property file to start capturing field audio and photos."}
          </p>
          <button
            type="button"
            onClick={onOpenNewProperty}
            className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            <span>+ New Property</span>
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredProperties.map((property) => {
            const media = mediaCounts[property.id] || { photos: 0, clips: 0 };
            const isDraftReady = property.status === "Draft Ready";
            const isConfirmingDelete = pendingDeleteId === property.id;

            return (
              <article
                key={property.id}
                className="group relative flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div
                  onClick={() => onSelectProperty(property.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectProperty(property.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className="cursor-pointer focus:outline-none"
                >
                  {/* Unboxed Status & File Number Top Metadata Line */}
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-mono font-medium text-slate-500 dark:text-slate-400 tabular-nums truncate">
                      {property.fileNumber}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap shrink-0 ${
                        isDraftReady
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {isDraftReady ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{property.status}</span>
                    </span>
                  </div>

                  {/* Property Street Address */}
                  <h2 className="mt-2.5 font-display text-lg font-bold leading-snug text-slate-900 group-hover:text-emerald-700 dark:text-slate-50 dark:group-hover:text-emerald-400">
                    {property.address}
                  </h2>

                  {/* Client / Lender */}
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 truncate">
                    {property.clientName}
                  </p>

                  {/* Clean Unboxed Metadata Row */}
                  <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>Inspected {property.inspectionDate}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {media.photos} {media.photos === 1 ? "photo" : "photos"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {media.clips} {media.clips === 1 ? "clip" : "clips"}
                    </span>
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                  {isConfirmingDelete ? (
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-xs font-medium text-rose-700 dark:text-rose-400">
                        Delete folder?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(null)}
                          className="min-h-[36px] rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteProperty(property.id);
                            setPendingDeleteId(null);
                          }}
                          className="min-h-[36px] rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          Confirm
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(property.id)}
                        aria-label={`Delete ${property.address}`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectProperty(property.id)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-800 hover:text-white dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-emerald-600 whitespace-nowrap shrink-0"
                      >
                        <span>Open Workspace</span>
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
