import { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { deleteBatch, uploadBatchFile } from '../api/client.js';

export default function UploadPanel({ onUploadSuccess, onBatchDeleted }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingDup, setDeletingDup] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [duplicateInfo, setDuplicateInfo] = useState(null); // { message, existingBatch, file }

  const handleFile = async (file, { replace = false } = {}) => {
    if (!file) return;
    setError('');
    setNotice('');
    setDuplicateInfo(null);

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setError('Only .xlsx workbooks are supported.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError('File exceeds the 10 MB limit.');
      return;
    }

    setUploading(true);
    try {
      const result = await uploadBatchFile(file, { replace });
      const count = result?.totalInserted ?? result?.batch?.totalRecords ?? 0;
      const replaced = result?.replacedCount > 0;
      setNotice(
        `${replaced ? 'Replaced existing batch with' : 'Imported'} ${count} ${
          result?.batch?.reportType || ''
        } record${count === 1 ? '' : 's'} (${result?.batch?.monthLabel || 'batch'}).`
      );
      if (onUploadSuccess) {
        await onUploadSuccess(result.batch);
      }
    } catch (err) {
      const status = err.response?.status;
      const data = err.response?.data;
      if (status === 409 && data?.existingBatch) {
        setDuplicateInfo({
          message: data.message,
          existingBatch: data.existingBatch,
          file,
        });
      } else {
        setError(
          data?.message || err.message || 'Upload failed. Check the workbook format.'
        );
      }
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDeleteExisting = async () => {
    const existing = duplicateInfo?.existingBatch;
    if (!existing?._id) return;
    setDeletingDup(true);
    setError('');
    try {
      await deleteBatch(existing._id);
      setDuplicateInfo(null);
      setNotice(`Deleted existing batch "${existing.fileName}". You can upload again now.`);
      if (onBatchDeleted) {
        await onBatchDeleted(existing._id);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete existing batch.');
    } finally {
      setDeletingDup(false);
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    if (uploading) return;
    handleFile(e.dataTransfer.files?.[0]);
  };

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-3.5">
      <div className="mb-2.5 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Import
        </h2>
        <span className="text-[11px] text-slate-400">Max 10 MB</span>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!uploading) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`rounded-md border border-dashed px-3 py-4 text-center transition-colors ${
          dragging
            ? 'border-slate-500 bg-slate-100'
            : 'border-slate-300 bg-slate-50/50 hover:bg-slate-50'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Upload className="h-3.5 w-3.5" />
          {uploading ? 'Processing workbook...' : 'Upload .xlsx Report'}
        </button>

        <p className="mt-2 text-[11px] text-slate-500">
          Employee or Trainee monthly workbook
        </p>

        {uploading && (
          <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-slate-200">
            <div className="h-full w-2/3 animate-pulse rounded-full bg-slate-700" />
          </div>
        )}
      </div>

      {duplicateInfo && (
        <div className="mt-2.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
          <div className="flex items-start justify-between gap-1.5">
            <div className="flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>{duplicateInfo.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setDuplicateInfo(null)}
              aria-label="Dismiss duplicate warning"
              className="text-amber-600 hover:text-amber-900"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleFile(duplicateInfo.file, { replace: true })}
              disabled={uploading || deletingDup}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-50"
            >
              <RefreshCw className="h-3 w-3" />
              Replace
            </button>
            <button
              type="button"
              onClick={handleDeleteExisting}
              disabled={uploading || deletingDup}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50"
            >
              <Trash2 className="h-3 w-3" />
              {deletingDup ? 'Deleting...' : 'Delete Existing'}
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div className="mt-2.5 flex items-start justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] text-emerald-700">
          <div className="flex items-start gap-1.5">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice('')}
            aria-label="Dismiss notice"
            className="text-emerald-600 hover:text-emerald-900"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {error && (
        <div className="mt-2.5 flex items-start justify-between gap-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700">
          <div className="flex items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Dismiss error"
            className="text-rose-600 hover:text-rose-900"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
    </section>
  );
}
