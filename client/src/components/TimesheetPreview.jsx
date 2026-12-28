import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { downloadTimesheetPdf } from '../api/client.js';

const isHolidayRow = (day) =>
  day.dayType === 'Sunday' ||
  day.dayType === '2nd Saturday (Holiday)' ||
  /^sunday$/i.test(day.dayName || '');

const getStatusCellClass = (status, offRow) => {
  const s = status || '';
  if (/absent/i.test(s)) return 'bg-[#FF0000] font-bold text-white';
  if (/incomplete/i.test(s)) return 'bg-[#FFE699] font-bold text-amber-950';
  if (/late/i.test(s)) return 'bg-[#FFE699] font-bold text-black';
  if (offRow) return 'bg-[#00B050] font-semibold text-black';
  return 'bg-[#BDD7EE] text-black';
};

const otTextClass = (label, mins) => {
  if (!label || label === '(0m)') return 'text-black';
  if (mins > 0 || label.startsWith('(+')) return 'font-semibold text-[#008000]';
  if (mins < 0 || label.startsWith('(-')) return 'font-semibold text-[#FF0000]';
  return 'text-black';
};

function SlotCells({ slot, greenRow }) {
  const punchBg = greenRow ? 'bg-[#00B050]' : 'bg-[#BDD7EE]';
  const timeBg = greenRow ? 'bg-[#00B050]' : 'bg-[#F8CBAD]';

  if (!slot) {
    return (
      <>
        <td className={`border-r border-slate-800 px-1.5 py-1.5 text-center ${punchBg}`} />
        <td className={`border-r border-slate-800 px-1.5 py-1.5 text-center ${punchBg}`} />
        <td className={`border-r border-slate-800 px-1.5 py-1.5 text-right tabular-nums text-black ${timeBg}`}>
          0:00
        </td>
      </>
    );
  }

  const isOpen = String(slot.checkOut || '').toUpperCase() === 'OPEN';
  return (
    <>
      <td className={`border-r border-slate-800 px-1.5 py-1.5 text-right tabular-nums text-black ${punchBg}`}>
        {slot.checkIn}
      </td>
      <td
        className={`border-r border-slate-800 px-1.5 py-1.5 text-right tabular-nums ${
          isOpen
            ? 'bg-[#FFE699] font-bold text-amber-950 text-center'
            : `${punchBg} text-black`
        }`}
      >
        {slot.checkOut}
      </td>
      <td className={`border-r border-slate-800 px-1.5 py-1.5 text-right tabular-nums text-black ${timeBg}`}>
        {isOpen ? '0:00' : slot.duration || '0:00'}
      </td>
    </>
  );
}

export default function TimesheetPreview({ timesheet, batch }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  if (!timesheet) {
    return (
      <div className="flex min-h-[420px] items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
        Select an employee or trainee to inspect their monthly timesheet.
      </div>
    );
  }

  const summary = timesheet.summary || {};
  const threshold = batch?.rules?.otThresholdMinutes ?? 25;
  const days = timesheet.days || [];
  const netOt = summary.netActualHoursFormatted || '(0m)';

  const handleDownload = async () => {
    setError('');
    setDownloading(true);
    try {
      const fallback = `${timesheet.name}_${batch?.monthLabel || 'Month'}.pdf`
        .replace(/[^a-zA-Z0-9._-]+/g, '_');
      await downloadTimesheetPdf(timesheet._id, fallback);
    } catch (err) {
      setError(
        err.response?.data?.message || err.message || 'Failed to download PDF.'
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-xs">
      {/* Sticky top action bar */}
      <div className="sticky top-14 z-20 flex flex-wrap items-center justify-between gap-3 rounded-t-lg border-b border-slate-200 bg-white px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
            <h3 className="truncate font-semibold text-slate-900">
              {timesheet.name}
            </h3>
            <span className="text-slate-300">&bull;</span>
            <span className="tabular-nums text-xs font-medium text-slate-600">
              {timesheet.code}
            </span>
            <span className="text-slate-300">&bull;</span>
            <span className="text-xs text-slate-500">{timesheet.site}</span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {batch?.monthLabel} &middot; {timesheet.employeeType} &middot;{' '}
            <span className="tabular-nums">{summary.totalDaysInMonth ?? days.length}</span>{' '}
            days
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading}
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {downloading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          {downloading ? 'Generating...' : 'Download PDF'}
        </button>
      </div>

      {error && (
        <div className="border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}

      {/* Compact 6-metric summary strip */}
      <div className="grid grid-cols-3 divide-y divide-slate-200 border-b border-slate-200 sm:grid-cols-6 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Present</p>
          <p className="mt-0.5 tabular-nums text-sm font-semibold text-slate-900">
            {summary.daysPresent ?? 0}
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Absent</p>
          <p className="mt-0.5 tabular-nums text-sm font-semibold text-rose-700">
            {summary.absentDays ?? 0}
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Incomplete</p>
          <p className="mt-0.5 tabular-nums text-sm font-semibold text-amber-700">
            {summary.incompleteDays ?? 0}
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Total Break</p>
          <p className="mt-0.5 tabular-nums text-sm font-semibold text-slate-900">
            {summary.totalBreakFormatted || '0:00'}
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Total Worked</p>
          <p className="mt-0.5 tabular-nums text-sm font-semibold text-slate-900">
            {summary.totalWorkedFormatted || '0:00'}
          </p>
        </div>
        <div className="px-4 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Net OT</p>
          <p
            className={`mt-0.5 tabular-nums text-sm font-semibold ${
              !netOt || netOt === '(0m)'
                ? 'text-slate-400'
                : netOt.startsWith('(+')
                  ? 'text-emerald-700'
                  : 'text-rose-700'
            }`}
          >
            {netOt}
          </p>
        </div>
      </div>

      {/* Printable Excel-colored timesheet matching reference screenshot */}
      <div className="p-4">
        <div className="overflow-x-auto">
          <div className="min-w-[820px]">
            {/* Light blue header info grid */}
            <table className="w-full border-collapse border border-slate-800 bg-[#BDD7EE] text-xs font-semibold text-black">
              <tbody>
                <tr className="border-b border-slate-800">
                  <td className="w-[10%] border-r border-slate-800 px-2 py-1.5 text-center">
                    Name
                  </td>
                  <td className="w-[26%] border-r border-slate-800 px-2 py-1.5 text-center font-bold uppercase">
                    {timesheet.name}
                  </td>
                  <td className="w-[24%] border-r border-slate-800 px-2 py-1.5 text-center tabular-nums">
                    {timesheet.code} ({timesheet.employeeType})
                  </td>
                  <td className="w-[40%] px-2 py-1.5 text-center tabular-nums">
                    {batch?.monthLabel} &bull; {summary.totalDaysInMonth ?? days.length} Days &bull;{' '}
                    {summary.daysPresent ?? 0} Present
                  </td>
                </tr>
                <tr>
                  <td className="border-r border-slate-800 px-2 py-1.5 text-center">
                    Site
                  </td>
                  <td className="border-r border-slate-800 px-2 py-1.5 text-center">
                    {timesheet.site}
                  </td>
                  <td className="border-r border-slate-800 px-2 py-1.5 text-center tabular-nums">
                    Absent: {summary.absentDays ?? 0} &bull; Late:{' '}
                    {summary.lateMarks ?? 0}
                  </td>
                  <td className="px-2 py-1.5 text-center tabular-nums">
                    Incomplete: {summary.incompleteDays ?? 0} &bull; Worked:{' '}
                    {summary.totalWorkedFormatted || '0:00'} &bull; Break:{' '}
                    {summary.totalBreakFormatted || '0:00'}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* 15-column color-coded table */}
            <table className="w-full border-collapse border-x border-b border-slate-800 text-[11px]">
              <thead>
                <tr className="border-b border-slate-800 bg-[#8EA9DB] text-[10px] font-bold text-black">
                  <th className="border-r border-slate-800 px-1.5 py-2 text-center">Date</th>
                  <th className="border-r border-slate-800 px-1.5 py-2 text-center">Day</th>
                  <th className="border-r border-slate-800 px-1.5 py-2 text-center">Status</th>
                  <th className="border-r border-slate-800 px-1 py-2 text-center">Check In</th>
                  <th className="border-r border-slate-800 px-1 py-2 text-center">Check Out</th>
                  <th className="border-r border-slate-800 px-1 py-2 text-center">Time</th>
                  <th className="border-r border-slate-800 px-1 py-2 text-center">Check In</th>
                  <th className="border-r border-slate-800 px-1 py-2 text-center">Check Out</th>
                  <th className="border-r border-slate-800 px-1 py-2 text-center">Time</th>
                  <th className="border-r border-slate-800 px-1 py-2 text-center">Check In</th>
                  <th className="border-r border-slate-800 px-1 py-2 text-center">Check Out</th>
                  <th className="border-r border-slate-800 px-1 py-2 text-center">Time</th>
                  <th className="border-r border-slate-800 px-1.5 py-2 text-center">Break</th>
                  <th className="border-r border-slate-800 px-1.5 py-2 text-center leading-tight">
                    Total Working Hours
                  </th>
                  <th className="px-1.5 py-2 text-center">OT</th>
                </tr>
              </thead>

              <tbody>
                {days.map((day) => {
                  const offRow = isHolidayRow(day);
                  const workedOnOffDay = offRow && (day.totalWorkedMins || 0) > 0;
                  const greenSlots = offRow && !workedOnOffDay;
                  const baseFill = offRow
                    ? 'bg-[#00B050] font-semibold'
                    : 'bg-[#BDD7EE]';
                  const slots = day.slots || [];
                  const dayLabel =
                    day.dayType === '2nd Saturday (Holiday)'
                      ? `${(day.dayName || '').slice(0, 3)}*`
                      : day.dayName || '';

                  return (
                    <tr
                      key={day.date}
                      className="border-b border-slate-800 last:border-b-0"
                    >
                      <td
                        className={`border-r border-slate-800 px-1.5 py-1.5 text-center tabular-nums whitespace-nowrap text-black ${baseFill}`}
                      >
                        {day.displayDate}
                      </td>
                      <td
                        className={`border-r border-slate-800 px-1.5 py-1.5 text-center whitespace-nowrap text-black ${baseFill}`}
                      >
                        {dayLabel}
                      </td>
                      <td
                        className={`border-r border-slate-800 px-1.5 py-1.5 text-center leading-tight ${getStatusCellClass(
                          day.status,
                          offRow
                        )}`}
                      >
                        <div>{day.status}</div>
                        {day.extraBreaksNote && (
                          <div className="text-[9px] font-normal opacity-80">
                            {day.extraBreaksNote}
                          </div>
                        )}
                      </td>
                      <SlotCells slot={slots[0]} greenRow={greenSlots} />
                      <SlotCells slot={slots[1]} greenRow={greenSlots} />
                      <SlotCells slot={slots[2]} greenRow={greenSlots} />
                      <td
                        className={`border-r border-slate-800 px-1.5 py-1.5 text-right tabular-nums whitespace-nowrap text-black ${
                          greenSlots ? 'bg-[#00B050]' : 'bg-[#FFF2CC]'
                        }`}
                      >
                        {day.totalBreak || '0:00'}
                      </td>
                      <td
                        className={`border-r border-slate-800 bg-[#F8CBAD] px-1.5 py-1.5 text-right tabular-nums text-black ${
                          (day.totalWorkedMins || 0) > 0 ? 'font-bold' : ''
                        }`}
                      >
                        {day.totalWorked || '0:00'}
                      </td>
                      <td
                        className={`bg-white px-1.5 py-1.5 text-right tabular-nums whitespace-nowrap ${otTextClass(
                          day.otLabel,
                          day.otMins
                        )}`}
                      >
                        {day.otLabel || ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Footer totals matching reference screenshot colors */}
            <table className="mt-2 w-full border-collapse border border-slate-800 text-center text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-bold">
                  <th className="w-1/6 border-r border-slate-800 bg-[#F8CBAD] px-2 py-1.5 text-black">
                    Total Worked
                  </th>
                  <th className="w-1/6 border-r border-slate-800 bg-[#FFF2CC] px-2 py-1.5 text-black">
                    Total Break
                  </th>
                  <th className="w-1/6 border-r border-slate-800 bg-[#00E600] px-2 py-1.5 text-black">
                    Total Extra Hours
                  </th>
                  <th className="w-1/6 border-r border-slate-800 bg-[#92D050] px-2 py-1.5 text-black">
                    OT &gt; {threshold} mins
                  </th>
                  <th className="w-1/6 border-r border-slate-800 bg-[#FF0000] px-2 py-1.5 text-white">
                    Total Minus Hours
                  </th>
                  <th className="w-1/6 bg-[#BDD7EE] px-2 py-1.5 text-black">
                    Net Actual Hours
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-white text-xs font-bold tabular-nums">
                  <td className="border-r border-slate-800 px-2 py-2 text-black">
                    {summary.totalWorkedFormatted || '0:00'}
                  </td>
                  <td className="border-r border-slate-800 px-2 py-2 text-black">
                    {summary.totalBreakFormatted || '0:00'}
                  </td>
                  <td className="border-r border-slate-800 px-2 py-2 text-[#008000]">
                    {summary.totalExtraHoursFormatted || '(0m)'}
                  </td>
                  <td className="border-r border-slate-800 px-2 py-2 text-[#008000]">
                    {summary.totalOtOver25Formatted || '(0m)'}
                  </td>
                  <td className="border-r border-slate-800 px-2 py-2 text-[#FF0000]">
                    {summary.totalMinusHoursFormatted || '(0m)'}
                  </td>
                  <td className={`px-2 py-2 ${otTextClass(netOt, 0)}`}>
                    {netOt}
                  </td>
                </tr>
              </tbody>
            </table>

            <p className="mt-1.5 text-[10px] italic text-slate-500">
              * 2nd Saturday (Holiday) &mdash; Green rows indicate Sundays &amp; 2nd
              Saturday holidays; Red indicates Absent; Amber indicates Late /
              Incomplete.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
