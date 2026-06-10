// ─────────────────────────────────────────────────────────────────────────────
// components/BiometricUpload.jsx
// ─────────────────────────────────────────────────────────────────────────────

import { useRef } from "react";
import { Upload, FileText, CheckCircle2, AlertCircle, Loader2, X, RefreshCw } from "lucide-react";
import { useBiometricUpload } from "../hooks/useAttendance";

export default function BiometricUpload() {
  const { file, loading, result, error, selectFile, processFile, reset } = useBiometricUpload();
  const inputRef = useRef();

  const handleDrop = (e) => {
    e.preventDefault();
    selectFile(e.dataTransfer.files[0]);
  };

  const isDone = !!result;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
      {/* Header */}
      <div className="flex items-center gap-2.5 mb-4">
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-2 shrink-0">
          <Upload size={16} className="text-emerald-500" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-slate-800 text-sm">Biometric Log Upload</h3>
          <p className="text-slate-400 text-xs">HR only · Accepts .txt device exports</p>
        </div>
        {isDone && (
          <span className="flex items-center gap-1 text-emerald-700 text-xs font-bold bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full whitespace-nowrap">
            <CheckCircle2 size={12} />
            {result.imported} records imported
          </span>
        )}
      </div>

      {/* Drop zone / file preview */}
      {!file ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => inputRef.current.click()}
          className="border-2 border-dashed border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer transition-all"
        >
          <FileText size={26} className="text-slate-300 mb-2" />
          <p className="text-sm text-slate-500 font-medium">
            Drag & drop <span className="text-emerald-500 font-bold">.txt</span> log file
          </p>
          <p className="text-xs text-slate-400 mt-0.5">or click to browse</p>
          <input
            ref={inputRef}
            type="file"
            accept=".txt"
            className="hidden"
            onChange={(e) => selectFile(e.target.files[0])}
          />
        </div>
      ) : (
        <div className="flex items-center gap-3 bg-slate-50 rounded-xl px-4 py-3 border border-slate-200">
          <FileText size={16} className="text-emerald-500 shrink-0" />
          <span className="text-slate-700 text-sm font-semibold flex-1 truncate">{file.name}</span>
          <span className="text-slate-400 text-xs shrink-0">{(file.size / 1024).toFixed(1)} KB</span>
          {!isDone && (
            <button onClick={reset} className="text-slate-400 hover:text-rose-400 transition-colors">
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 mt-2 text-rose-600 text-xs bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
          <AlertCircle size={12} />
          {error}
        </div>
      )}

      {/* Process button */}
      <button
        onClick={isDone ? reset : processFile}
        disabled={!file || loading}
        className={`mt-3 w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition-all
          ${!file || loading
            ? "bg-slate-100 text-slate-400 cursor-not-allowed"
            : isDone
              ? "bg-slate-800 hover:bg-slate-700 text-white"
              : "bg-emerald-500 hover:bg-emerald-600 text-white shadow-sm shadow-emerald-500/30"
          }`}
      >
        {loading ? (
          <><Loader2 size={15} className="animate-spin" /> Processing…</>
        ) : isDone ? (
          <><RefreshCw size={14} /> Upload Another</>
        ) : (
          <><RefreshCw size={14} /> Process Logs</>
        )}
      </button>
    </div>
  );
}
