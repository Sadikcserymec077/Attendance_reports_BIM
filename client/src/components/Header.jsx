import { RefreshCw } from 'lucide-react';

export default function Header({ health, loading, onRefresh }) {
  const isConnected = health?.status === 'ok' && health?.db === 'connected';
  const isPartial = health?.status === 'ok' && health?.db !== 'connected';

  const statusLabel = loading
    ? 'Checking...'
    : isConnected
      ? 'Connected'
      : isPartial
        ? 'DB Disconnected'
        : 'Offline';

  const dotColor = loading
    ? 'bg-slate-300'
    : isConnected
      ? 'bg-emerald-500'
      : isPartial
        ? 'bg-amber-500'
        : 'bg-rose-500';

  return (
    <header className="sticky top-0 z-30 h-14 w-full border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-900 text-[10px] font-bold tracking-tight text-white">
            BIM
          </div>
          <h1 className="text-sm font-semibold tracking-tight text-slate-900">
            BIM Attendance Reports
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="flex items-center gap-1.5 text-xs text-slate-500"
            title={`API: ${health?.status || 'offline'} | DB: ${health?.db || 'disconnected'}`}
          >
            <span className={`h-2 w-2 rounded-full ${dotColor}`} />
            <span className="font-medium">{statusLabel}</span>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh connection status"
            title="Refresh connection status"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-transparent text-slate-400 transition-colors hover:border-slate-200 hover:bg-slate-50 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>
    </header>
  );
}
