import { useCallback, useEffect, useState } from 'react';
import { Archive, FileSpreadsheet, Loader2, Search } from 'lucide-react';
import {
  deleteAllBatches,
  deleteBatch,
  downloadBatchSummary,
  downloadBatchZip,
  fetchBatches,
  fetchHealth,
  fetchTimesheets,
} from './api/client.js';
import Header from './components/Header.jsx';
import UploadPanel from './components/UploadPanel.jsx';
import BatchList from './components/BatchList.jsx';
import TimesheetPreview from './components/TimesheetPreview.jsx';

const netOtTextClass = (text) => {
  if (!text || text === '(0m)') return 'text-slate-400';
  if (text.startsWith('(+')) return 'text-emerald-700';
  if (text.startsWith('(-')) return 'text-rose-700';
  return 'text-slate-600';
};

export default function App() {
  const [health, setHealth] = useState(null);
  const [healthLoading, setHealthLoading] = useState(true);

  const [batches, setBatches] = useState([]);
  const [batchesLoading, setBatchesLoading] = useState(true);
  const [selectedBatch, setSelectedBatch] = useState(null);

  const [selectedSite, setSelectedSite] = useState('All Sites');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [timesheets, setTimesheets] = useState([]);
  const [timesheetsLoading, setTimesheetsLoading] = useState(false);
  const [selectedTimesheetId, setSelectedTimesheetId] = useState(null);

  const [zipLoading, setZipLoading] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [actionError, setActionError] = useState('');

  const checkHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const data = await fetchHealth();
      setHealth(data);
    } catch {
      setHealth({ status: 'error', db: 'disconnected' });
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const loadBatches = useCallback(async (selectBatchId = null) => {
    setBatchesLoading(true);
    try {
      const list = await fetchBatches();
      setBatches(list);
      if (selectBatchId) {
        const match = list.find((b) => b._id === selectBatchId);
        if (match) setSelectedBatch(match);
      } else if (list.length > 0) {
        setSelectedBatch((prev) =>
          prev && list.some((b) => b._id === prev._id) ? prev : list[0]
        );
      } else {
        setSelectedBatch(null);
      }
    } catch (err) {
      setActionError(
        err.response?.data?.message || 'Unable to load batches.'
      );
    } finally {
      setBatchesLoading(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
    loadBatches();
  }, [checkHealth, loadBatches]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 200);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const loadTimesheets = useCallback(async () => {
    if (!selectedBatch?._id) {
      setTimesheets([]);
      setSelectedTimesheetId(null);
      return;
    }

    setTimesheetsLoading(true);
    setActionError('');
    try {
      const list = await fetchTimesheets(selectedBatch._id, {
        site: selectedSite,
        search: debouncedSearch,
      });
      setTimesheets(list);
      setSelectedTimesheetId((prev) =>
        prev && list.some((t) => t._id === prev) ? prev : list[0]?._id || null
      );
    } catch (err) {
      setActionError(
        err.response?.data?.message || 'Unable to load timesheets.'
      );
    } finally {
      setTimesheetsLoading(false);
    }
  }, [selectedBatch, selectedSite, debouncedSearch]);

  useEffect(() => {
    loadTimesheets();
  }, [loadTimesheets]);

  const handleSelectBatch = (batch) => {
    setSelectedBatch(batch);
    setSelectedSite('All Sites');
    setSearchTerm('');
    setDebouncedSearch('');
  };

  const handleUploadSuccess = async (newBatch) => {
    setSelectedSite('All Sites');
    setSearchTerm('');
    setDebouncedSearch('');
    await loadBatches(newBatch?._id);
  };

  const syncAfterDelete = (deletedId) => {
    setBatches((prev) => {
      const remaining = prev.filter((b) => b._id !== deletedId);
      setSelectedBatch((curr) =>
        curr?._id === deletedId ? remaining[0] || null : curr
      );
      return remaining;
    });
  };

  const handleDeleteBatch = async (batchId) => {
    setActionError('');
    try {
      await deleteBatch(batchId);
      syncAfterDelete(batchId);
      if (selectedBatch?._id === batchId) {
        setSelectedSite('All Sites');
        setSearchTerm('');
      }
    } catch (err) {
      setActionError(err.response?.data?.message || 'Failed to delete batch.');
    }
  };

  const handleDeleteAllBatches = async () => {
    setActionError('');
    try {
      await deleteAllBatches();
      setBatches([]);
      setSelectedBatch(null);
      setTimesheets([]);
      setSelectedTimesheetId(null);
      setSelectedSite('All Sites');
      setSearchTerm('');
    } catch (err) {
      setActionError(
        err.response?.data?.message || 'Failed to delete all batches.'
      );
    }
  };

  const handleDownloadSummary = async () => {
    if (!selectedBatch?._id) return;
    setSummaryLoading(true);
    setActionError('');
    try {
      const siteTag =
        selectedSite === 'All Sites' ? 'ALL' : selectedSite.replace(/\s+/g, '_');
      const fallback = `BIM_Summary_${selectedBatch.monthLabel}_${siteTag}.xlsx`
        .replace(/[^a-zA-Z0-9._-]+/g, '_');
      await downloadBatchSummary(selectedBatch._id, selectedSite, fallback);
    } catch (err) {
      setActionError(
        err.response?.data?.message || 'Failed to export summary Excel.'
      );
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleDownloadZip = async () => {
    if (!selectedBatch?._id) return;
    setZipLoading(true);
    setActionError('');
    try {
      const siteTag =
        selectedSite === 'All Sites' ? 'ALL' : selectedSite.replace(/\s+/g, '_');
      const fallback = `BIM_Timesheets_${selectedBatch.monthLabel}_${siteTag}.zip`
        .replace(/[^a-zA-Z0-9._-]+/g, '_');
      await downloadBatchZip(selectedBatch._id, selectedSite, fallback);
    } catch (err) {
      setActionError(
        err.response?.data?.message || 'Failed to export ZIP archive.'
      );
    } finally {
      setZipLoading(false);
    }
  };

  const selectedTimesheet =
    timesheets.find((t) => t._id === selectedTimesheetId) || null;
  const siteOptions = ['All Sites', ...(selectedBatch?.sites || [])];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <Header
        health={health}
        loading={healthLoading}
        onRefresh={checkHealth}
      />

      <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6">
        {actionError && (
          <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
            {actionError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[264px_minmax(0,1fr)]">
          {/* Left column: Upload & Batch list */}
          <aside className="flex flex-col gap-4">
            <UploadPanel
              onUploadSuccess={handleUploadSuccess}
              onBatchDeleted={syncAfterDelete}
            />
            <BatchList
              batches={batches}
              selectedBatchId={selectedBatch?._id}
              loading={batchesLoading}
              onSelectBatch={handleSelectBatch}
              onDeleteBatch={handleDeleteBatch}
              onDeleteAllBatches={handleDeleteAllBatches}
            />
          </aside>

          {/* Main workspace */}
          <section className="flex min-w-0 flex-col gap-4">
            {!selectedBatch ? (
              <div className="flex min-h-[460px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white p-10 text-center">
                <FileSpreadsheet className="mb-3 h-7 w-7 text-slate-400" />
                <h2 className="text-sm font-semibold text-slate-900">
                  No batch selected
                </h2>
                <p className="mt-1 max-w-xs text-xs text-slate-500">
                  Upload an Employee or Trainee monthly Excel workbook to review
                  timesheets and export PDFs.
                </p>
              </div>
            ) : (
              <>
                {/* Top toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
                  {/* Segmented site filter tabs */}
                  <div className="flex flex-wrap items-center gap-0.5 rounded-md border border-slate-200 bg-slate-100 p-0.5">
                    {siteOptions.map((site) => {
                      const active = selectedSite === site;
                      return (
                        <button
                          key={site}
                          type="button"
                          onClick={() => setSelectedSite(site)}
                          className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {site}
                        </button>
                      );
                    })}
                  </div>

                  {/* Search + Export ZIP */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search name or code"
                        className="h-8 w-52 rounded-md border border-slate-200 bg-white pr-2.5 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleDownloadSummary}
                      disabled={summaryLoading || timesheets.length === 0}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {summaryLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" />
                      ) : (
                        <FileSpreadsheet className="h-3.5 w-3.5 text-slate-500" />
                      )}
                      {summaryLoading ? 'Exporting...' : 'Summary (.xlsx)'}
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadZip}
                      disabled={zipLoading || timesheets.length === 0}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {zipLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" />
                      ) : (
                        <Archive className="h-3.5 w-3.5 text-slate-500" />
                      )}
                      {zipLoading ? 'Exporting...' : 'Export ZIP'}
                    </button>
                  </div>
                </div>

                {/* Master-detail split */}
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-[288px_minmax(0,1fr)]">
                  {/* Employee / Trainee list */}
                  <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <span>
                        {selectedBatch.reportType === 'Trainee'
                          ? 'Trainees'
                          : 'Employees'}
                      </span>
                      <span className="tabular-nums text-slate-400">
                        {timesheets.length}
                      </span>
                    </div>

                    {timesheetsLoading ? (
                      <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                        Loading...
                      </div>
                    ) : timesheets.length === 0 ? (
                      <div className="px-4 py-10 text-center text-xs text-slate-400">
                        No matching records.
                      </div>
                    ) : (
                      <ul className="max-h-[700px] divide-y divide-slate-100 overflow-y-auto">
                        {timesheets.map((ts) => {
                          const active = ts._id === selectedTimesheetId;
                          const sum = ts.summary || {};

                          return (
                            <li key={ts._id}>
                              <button
                                type="button"
                                onClick={() => setSelectedTimesheetId(ts._id)}
                                className={`flex w-full items-center justify-between gap-2 border-l-2 px-3 py-2.5 text-left transition-colors ${
                                  active
                                    ? 'border-l-slate-900 bg-slate-50'
                                    : 'border-l-transparent bg-white hover:bg-slate-50/70'
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-medium text-slate-900">
                                    {ts.name}
                                  </p>
                                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                    <span className="tabular-nums">{ts.code}</span>
                                    <span className="mx-1 text-slate-300">&middot;</span>
                                    <span>{ts.site}</span>
                                  </p>
                                  <p className="mt-0.5 tabular-nums text-[10px] text-slate-400">
                                    Break {sum.totalBreakFormatted || '0:00'}
                                  </p>
                                </div>

                                <div className="shrink-0 text-right tabular-nums">
                                  <p className="text-xs font-semibold text-slate-900">
                                    {sum.totalWorkedFormatted || '0:00'}
                                  </p>
                                  <p
                                    className={`mt-0.5 text-[11px] font-medium ${netOtTextClass(
                                      sum.netActualHoursFormatted
                                    )}`}
                                  >
                                    {sum.netActualHoursFormatted || '(0m)'}
                                  </p>
                                </div>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* Timesheet document pane */}
                  <div className="min-w-0">
                    <TimesheetPreview
                      timesheet={selectedTimesheet}
                      batch={selectedBatch}
                    />
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
