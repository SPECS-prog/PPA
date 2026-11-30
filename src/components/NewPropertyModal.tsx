import { useState, type FormEvent } from "react";
import { X } from "lucide-react";

interface NewPropertyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (input: {
    address: string;
    clientName: string;
    fileNumber: string;
    inspectionDate: string;
  }) => void;
}

export function NewPropertyModal({
  isOpen,
  onClose,
  onCreate,
}: NewPropertyModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [address, setAddress] = useState("");
  const [clientName, setClientName] = useState("");
  const [fileNumber, setFileNumber] = useState("");
  const [inspectionDate, setInspectionDate] = useState(today);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!address.trim() || !clientName.trim() || !fileNumber.trim()) {
      setError("Please complete Property Address, Client/Lender Name, and File Number.");
      return;
    }
    onCreate({
      address: address.trim(),
      clientName: clientName.trim(),
      fileNumber: fileNumber.trim(),
      inspectionDate: inspectionDate || today,
    });
    setAddress("");
    setClientName("");
    setFileNumber("");
    setInspectionDate(today);
    setError("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-property-title"
    >
      <div className="w-full max-w-lg rounded-t-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700 sm:hidden" />

        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <h2
              id="new-property-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-50"
            >
              New Property Appraisal File
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Create an organized local inspection folder for audio, photos, and reporting.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="prop-address"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Property Street Address
            </label>
            <input
              id="prop-address"
              type="text"
              required
              autoFocus
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g., 742 Evergreen Terrace, Portland, OR 97205"
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="prop-client"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Client / Lender Name
              </label>
              <input
                id="prop-client"
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g., Cascade Federal Credit Union"
                className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="prop-file"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                File / Case Number
              </label>
              <input
                id="prop-file"
                type="text"
                required
                value={fileNumber}
                onChange={(e) => setFileNumber(e.target.value)}
                placeholder="e.g., FHA-2026-8841"
                className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="prop-date"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Inspection Date
            </label>
            <input
              id="prop-date"
              type="date"
              value={inspectionDate}
              onChange={(e) => setInspectionDate(e.target.value)}
              className="mt-1.5 min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[46px] rounded-xl bg-slate-800 px-6 text-sm font-semibold text-white hover:bg-slate-700 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              Create Property File
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
