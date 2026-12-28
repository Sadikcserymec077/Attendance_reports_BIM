import { useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';

export default function BatchList({
  batches,
  selectedBatchId,
  loading,
  onSelectBatch,
  onDeleteBatch,
  onDeleteAllBatches,
}) {
  const [deletingId, setDeletingId] = useState(null);
  const [deletingAll, setDeletingAll] = useState(false);

  const handleDelete = async (e, batch) => {
    e.stopPropagation();
    const confirmed = window.confirm(
      `Delete "${batch.fileName}" (${batch.monthLabel}) and all ${batch.totalRecords} records?`
    );
    if (!confirmed) return;

    setDeletingId(batch._id);
    try {
      await onDeleteBatch(batch._id);
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteAll = async () => {
    const confirmed = window.confirm(
      `Delete ALL ${batches.length} uploaded batches and their timesheets? This cannot be undone.`
    );
    if (!confirmed) return;

    setDeletingAll(true);
    try {
      await onDeleteAllBatches();
    } finally {
      setDeletingAll(false);
    }
  };

  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5">
        <div className="flex items-center gap-1.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Batches
          </h2>
          <span className="tabular-nums text-[11px] font-medium text-slate-400">
            ({batches.length})
          </span>
        </div>

        {batches.length > 1 && onDeleteAllBatches && (
          <button
            type="button"
            onClick={handleDeleteAll}
            disabled={deletingAll}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-rose-600 transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
          >
            {deletingAll ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Trash2 className="h-3 w-3" />
            )}
            Clear All
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
          Loading...
        </div>
      ) : batches.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-slate-400">
          No uploaded batches.
        </div>
      ) : (
        <ul className="max-h-[460px] divide-y divide-slate-100 overflow-y-auto">
          {batches.map((batch) => {
            const isSelected = batch._id === selectedBatchId;
            const isDeleting = deletingId === batch._id || deletingAll;

            return (
              <li key={batch._id}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectBatch(batch)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectBatch(batch);
                    }
                  }}
                  className={`flex cursor-pointer items-start justify-between gap-2 border-l-2 px-3 py-2.5 transition-colors ${
                    isSelected
                      ? 'border-l-slate-900 bg-slate-100'
                      : 'border-l-transparent bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {batch.monthLabel}
                      </p>
                      <span className="shrink-0 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        {batch.reportType}
                      </span>
                    </div>

                    <p
                      className="mt-0.5 truncate text-[11px] text-slate-500"
                      title={batch.fileName}
                    >
                      {batch.fileName}
                    </p>

                    <p className="mt-1 tabular-nums text-[11px] text-slate-400">
                      {batch.totalRecords} record{batch.totalRecords === 1 ? '' : 's'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => handleDelete(e, batch)}
                    disabled={isDeleting}
                    aria-label={`Delete ${batch.fileName}`}
                    title="Delete batch"
                    className="mt-0.5 shrink-0 rounded p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                  >
                    {isDeleting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-600" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
