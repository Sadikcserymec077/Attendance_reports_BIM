import ExcelJS from 'exceljs';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const DEFAULT_RULES = {
  weekdayStdHours: 8,
  workingSaturdayStdHours: 6,
  countHolidayAsOT: true,
  otThresholdMinutes: 25,
};

const pad2 = (n) => String(Math.floor(Math.abs(n))).padStart(2, '0');

export const formatMinutesHHMM = (mins) => {
  const safe = Math.max(0, Math.round(mins || 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}:${pad2(m)}`;
};

export const formatClockTime = (mins) => {
  const wrapped = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${pad2(h)}:${pad2(m)}`;
};

export const formatOtLabel = (otMins, showZero = false) => {
  const rounded = Math.round(otMins || 0);
  if (rounded === 0) return showZero ? '(0m)' : '';
  const sign = rounded > 0 ? '+' : '-';
  const abs = Math.abs(rounded);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `(${sign}${m}m)`;
  if (m === 0) return `(${sign}${h}h)`;
  return `(${sign}${h}h ${m}m)`;
};

const unwrapCellValue = (raw) => {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'object') {
    if (raw instanceof Date) return raw;
    if ('result' in raw) return unwrapCellValue(raw.result);
    if (Array.isArray(raw.richText)) {
      return raw.richText.map((part) => part.text || '').join('');
    }
    if ('text' in raw) return raw.text;
    if ('hyperlink' in raw && 'text' in raw) return raw.text;
    if ('error' in raw) return null;
  }
  return raw;
};

const cellToString = (raw) => {
  const value = unwrapCellValue(raw);
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return '';
  return String(value).replace(/\s+/g, ' ').trim();
};

const normalizeHeader = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const parseClockToMins = (raw) => {
  const value = unwrapCellValue(raw);
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return value.getUTCHours() * 60 + value.getUTCMinutes();
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    // Excel time fraction (0..1) or datetime serial
    const fraction = value >= 1 ? value % 1 : value;
    if (fraction < 0) return null;
    return Math.round(fraction * 1440);
  }

  const str = String(value).trim();
  if (!str || /^(open|na|n\/a|-+|–+|—+|null|none)$/i.test(str)) return null;

  // Match HH:MM(:SS)? (AM|PM)?
  const match = str.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (match) {
    let h = Number(match[1]);
    const m = Number(match[2]);
    const meridiem = match[4]?.toLowerCase();
    if (meridiem === 'pm' && h < 12) h += 12;
    if (meridiem === 'am' && h === 12) h = 0;
    if (h >= 0 && h < 24 && m >= 0 && m < 60) {
      return h * 60 + m;
    }
  }

  return null;
};

const parseDurationToMins = (raw) => {
  const value = unwrapCellValue(raw);
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    // Excel stores durations relative to 1899-12-30 UTC
    const excelEpoch = Date.UTC(1899, 11, 30);
    const diffMs = value.getTime() - excelEpoch;
    if (diffMs >= 0 && diffMs < 1000 * 60 * 60 * 24 * 31) {
      return Math.round(diffMs / 60000);
    }
    return value.getUTCHours() * 60 + value.getUTCMinutes();
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value < 0) return 0;
    // Excel day fraction (e.g. 0.375 -> 9:00)
    if (value < 2) {
      return Math.round(value * 1440);
    }
    // Fallback if stored directly as minutes or hours
    return Math.round(value * 60);
  }

  const str = String(value).trim();
  if (!str || /^(-+|–+|—+|n\/a|na)$/i.test(str)) return null;

  // Match H:MM(:SS)? (supports > 24 hours like 32:15)
  const colonMatch = str.match(/^(\d{1,3}):(\d{2})(?::(\d{2}))?$/);
  if (colonMatch) {
    return Number(colonMatch[1]) * 60 + Number(colonMatch[2]);
  }

  // Match "8h 25m", "8 hrs 25 mins", "8h", "45m"
  const hmMatch = str.match(/(?:(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:utes?|s)?)?)?/i);
  if (hmMatch && (hmMatch[1] || hmMatch[2])) {
    const h = hmMatch[1] ? Number(hmMatch[1]) : 0;
    const m = hmMatch[2] ? Number(hmMatch[2]) : 0;
    return Math.round(h * 60 + m);
  }

  const numeric = Number(str);
  if (Number.isFinite(numeric) && numeric >= 0) {
    return Math.round(numeric * 60);
  }

  return null;
};

const parseExcelDate = (raw) => {
  const value = unwrapCellValue(raw);
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return {
      year: value.getUTCFullYear(),
      month: value.getUTCMonth() + 1,
      day: value.getUTCDate(),
    };
  }

  if (typeof value === 'number' && Number.isFinite(value) && value > 20000) {
    const excelEpoch = Date.UTC(1899, 11, 30);
    const dt = new Date(excelEpoch + Math.round(value) * 86400000);
    return {
      year: dt.getUTCFullYear(),
      month: dt.getUTCMonth() + 1,
      day: dt.getUTCDate(),
    };
  }

  const str = String(value).trim();
  if (!str) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  }

  // DD/Mon/YY(YY) or DD-Mon-YY(YY)
  m = str.match(/^(\d{1,2})[-/\s]([A-Za-z]{3,})[-/\s](\d{2,4})/);
  if (m) {
    const day = Number(m[1]);
    const monStr = m[2].slice(0, 3).toLowerCase();
    const monthIdx = SHORT_MONTH_NAMES.findIndex((s) => s.toLowerCase() === monStr);
    let year = Number(m[3]);
    if (year < 100) year += 2000;
    if (monthIdx !== -1) {
      return { year, month: monthIdx + 1, day };
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY (Indian/UK standard)
  m = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    let year = Number(m[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  const fallback = new Date(str);
  if (!Number.isNaN(fallback.getTime())) {
    return {
      year: fallback.getUTCFullYear(),
      month: fallback.getUTCMonth() + 1,
      day: fallback.getUTCDate(),
    };
  }

  return null;
};

const toIsoDate = (year, month, day) =>
  `${year}-${pad2(month)}-${pad2(day)}`;

const toDisplayDate = (year, month, day) =>
  `${pad2(day)}/${SHORT_MONTH_NAMES[month - 1]}/${String(year).slice(-2)}`;

const parseIntervalList = (text) => {
  if (!text) return [];
  const regex = /(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/g;
  const intervals = [];
  let match;
  while ((match = regex.exec(String(text))) !== null) {
    const startMins = parseClockToMins(match[1]);
    const endMins = parseClockToMins(match[2]);
    if (startMins !== null && endMins !== null && endMins >= startMins) {
      intervals.push({ startMins, endMins });
    }
  }
  return intervals;
};

const mergeOverlappingIntervals = (intervals) => {
  if (intervals.length <= 1) return intervals;
  const sorted = [...intervals].sort(
    (a, b) => a.startMins - b.startMins || a.endMins - b.endMins
  );
  const merged = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i += 1) {
    const current = sorted[i];
    const prev = merged[merged.length - 1];
    if (current.startMins <= prev.endMins) {
      prev.endMins = Math.max(prev.endMins, current.endMins);
    } else {
      merged.push({ ...current });
    }
  }
  return merged;
};

const buildSlotsFromIntervals = (intervals) =>
  intervals
    .filter((seg) => seg.endMins > seg.startMins)
    .map((seg) => {
      const durationMins = seg.endMins - seg.startMins;
      return {
        checkIn: formatClockTime(seg.startMins),
        checkOut: formatClockTime(seg.endMins),
        duration: formatMinutesHHMM(durationMins),
        durationMins,
      };
    });

const invertBreaksToWorkIntervals = (checkInMins, checkOutMins, breaks) => {
  const clipped = breaks
    .map((b) => ({
      startMins: Math.max(checkInMins, b.startMins),
      endMins: Math.min(checkOutMins, b.endMins),
    }))
    .filter((b) => b.endMins - b.startMins > 1);

  const mergedBreaks = mergeOverlappingIntervals(clipped);
  const work = [];
  let cursor = checkInMins;

  for (const brk of mergedBreaks) {
    if (brk.startMins > cursor) {
      work.push({ startMins: cursor, endMins: brk.startMins });
    }
    cursor = Math.max(cursor, brk.endMins);
  }

  if (checkOutMins > cursor) {
    work.push({ startMins: cursor, endMins: checkOutMins });
  }

  return { work, usedBreaks: mergedBreaks };
};

const compressIntervalsToMaxThree = (intervals) => {
  if (intervals.length <= 3) {
    return { kept: intervals, droppedBreaks: 0 };
  }

  const sorted = [...intervals].sort((a, b) => a.startMins - b.startMins);
  // Compute gaps (breaks) between consecutive work intervals
  const gaps = [];
  for (let i = 0; i < sorted.length - 1; i += 1) {
    gaps.push({
      index: i,
      gapMins: Math.max(0, sorted[i + 1].startMins - sorted[i].endMins),
    });
  }

  // Pick the 2 longest gaps as the split points for 3 displayed slots
  const splitIndices = new Set(
    [...gaps]
      .sort((a, b) => b.gapMins - a.gapMins || a.index - b.index)
      .slice(0, 2)
      .map((g) => g.index)
  );

  const kept = [];
  let current = { ...sorted[0] };
  for (let i = 0; i < sorted.length - 1; i += 1) {
    if (splitIndices.has(i)) {
      kept.push(current);
      current = { ...sorted[i + 1] };
    } else {
      current.endMins = Math.max(current.endMins, sorted[i + 1].endMins);
    }
  }
  kept.push(current);

  return { kept, droppedBreaks: Math.max(0, gaps.length - 2) };
};

const parseRulesSheet = (workbook) => {
  const rules = { ...DEFAULT_RULES };
  const sheet = workbook.worksheets.find(
    (ws) => ws.name.trim().toLowerCase() === 'payroll and ot rules'
  );
  if (!sheet) return rules;

  const parseStrictNumber = (raw) => {
    const val = unwrapCellValue(raw);
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string') {
      const m = val.trim().match(/^(\d+(?:\.\d+)?)$/);
      if (m) return Number(m[1]);
    }
    return null;
  };

  let inNotesSection = false;
  sheet.eachRow({ includeEmpty: false }, (row) => {
    if (inNotesSection) return;

    const cells = [];
    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const raw = unwrapCellValue(cell.value);
      const text = cellToString(raw);
      if (text) cells.push({ colNumber, raw, text });
    });
    if (cells.length === 0) return;

    const label = cells[0].text.toLowerCase();
    // Stop once we enter the Notes / Assumptions prose section
    if (/^notes\b|^assumptions\b|^\d+\./.test(label) || label.length > 90) {
      if (/^notes\b/.test(label)) inNotesSection = true;
      return;
    }

    // Only read the adjacent value cell (different text from merged heading cells)
    const valueCell = cells.find((c) => c.colNumber > cells[0].colNumber);
    if (!valueCell) return;

    const valueText = valueCell.text.toLowerCase().trim();

    if (
      (label.includes('weekday') || label.includes('mon-fri') || label.includes('mon–fri')) &&
      (label.includes('std') || label.includes('standard') || label.includes('hour'))
    ) {
      const num = parseStrictNumber(valueCell.raw);
      if (num !== null && num > 0 && num <= 24) rules.weekdayStdHours = num;
    } else if (
      label.includes('working saturday') ||
      (label.includes('saturday') &&
        (label.includes('std') || label.includes('standard') || label.includes('hour')))
    ) {
      const num = parseStrictNumber(valueCell.raw);
      if (num !== null && num > 0 && num <= 24) rules.workingSaturdayStdHours = num;
    } else if (
      label.includes('holiday') &&
      (label.includes('ot') || label.includes('overtime'))
    ) {
      if (/^(no|false|0|n)$/i.test(valueText)) {
        rules.countHolidayAsOT = false;
      } else if (/^(yes|true|1|y)$/i.test(valueText)) {
        rules.countHolidayAsOT = true;
      }
    } else if (label.includes('threshold')) {
      const num = parseStrictNumber(valueCell.raw);
      if (num !== null && num >= 0 && num <= 600) rules.otThresholdMinutes = num;
    }
  });

  return rules;
};

const findHeaderRowAndColumns = (sheet) => {
  const maxScanRow = Math.min(25, sheet.rowCount || 25);

  for (let rowNum = 1; rowNum <= maxScanRow; rowNum += 1) {
    const row = sheet.getRow(rowNum);
    const headers = {};
    let reportType = null;

    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const norm = normalizeHeader(cellToString(cell.value));
      if (!norm) return;
      headers[colNumber] = norm;

      if (norm === 'employee code' || norm === 'emp code') {
        reportType = 'Employee';
      } else if (norm === 'trainee code' || norm === 'trn code') {
        reportType = 'Trainee';
      }
    });

    if (reportType) {
      const findCol = (predicates) => {
        for (const predicate of predicates) {
          for (const [col, name] of Object.entries(headers)) {
            if (predicate(name)) return Number(col);
          }
        }
        return null;
      };

      const cols = {
        code: findCol([
          (h) => h === 'employee code' || h === 'trainee code',
          (h) => h === 'emp code' || h === 'trn code',
          (h) => h.includes('code'),
        ]),
        name: findCol([
          (h) => h === 'employee name' || h === 'trainee name',
          (h) => h === 'emp name' || h === 'trn name',
          (h) => h === 'name',
        ]),
        site: findCol([
          (h) => h === 'site' || h === 'site name' || h === 'location',
          (h) => h.includes('site') || h.includes('branch'),
        ]),
        date: findCol([(h) => h === 'date', (h) => h.includes('date')]),
        status: findCol([
          (h) => h === 'status' || h === 'attendance status',
          (h) => h.includes('status'),
        ]),
        checkIn: findCol([
          (h) => h === 'check in' || h === 'checkin' || h === 'first in',
          (h) => h.includes('check in') || h === 'in time',
        ]),
        checkOut: findCol([
          (h) => h === 'check out' || h === 'checkout' || h === 'last out',
          (h) => h.includes('check out') || h === 'out time',
        ]),
        totalWorked: findCol([
          (h) => h === 'total worked' || h === 'worked hours' || h === 'total work',
          (h) => h.includes('total worked') || h.includes('total hours'),
        ]),
        breakHours: findCol([
          (h) => h === 'break hours' || h === 'total break' || h === 'total break hours',
          (h) => h === 'break duration' || h === 'break hrs' || h === 'break mins',
          (h) => h.includes('break hour') || h.includes('total break'),
        ]),
        breakTimes: findCol([
          (h) => h === 'break times' || h === 'breaks',
          (h) => h.includes('break time'),
        ]),
        sessions: findCol([(h) => h === 'sessions' || h === 'session count']),
        sessionTimes: findCol([
          (h) => h === 'session times',
          (h) => h.includes('session time'),
        ]),
        late: findCol([
          (h) => h === 'late' || h === 'late mark' || h === 'is late',
          (h) => h.startsWith('late'),
        ]),
      };

      return { headerRowNum: rowNum, reportType, cols };
    }
  }

  return null;
};

const normalizeStatusLabel = (rawStatus, fallback) => {
  const s = String(rawStatus || '').trim();
  if (!s) return fallback;
  if (/absent/i.test(s)) return 'Absent';
  if (/incomplete|missing out|no out|open/i.test(s)) return 'Incomplete';
  if (/late/i.test(s)) return 'Late';
  if (/present/i.test(s)) return 'Present';
  if (/holiday/i.test(s)) return 'Holiday';
  if (/\boff\b|week\s*off/i.test(s)) return 'Off';
  return s;
};

const buildDayEntry = ({
  year,
  month,
  day,
  saturdayCount,
  rules,
  rowData,
}) => {
  const dateObj = new Date(Date.UTC(year, month - 1, day));
  const dow = dateObj.getUTCDay();
  const dayName = DAY_NAMES[dow];
  const date = toIsoDate(year, month, day);
  const displayDate = toDisplayDate(year, month, day);

  let dayType;
  let stdHoursMins;
  let defaultStatus;
  let isHolidayOrOff = false;

  if (dow === 0) {
    dayType = 'Sunday';
    stdHoursMins = 0;
    defaultStatus = 'Off';
    isHolidayOrOff = true;
  } else if (dow === 6 && saturdayCount === 2) {
    dayType = '2nd Saturday (Holiday)';
    stdHoursMins = 0;
    defaultStatus = 'Holiday';
    isHolidayOrOff = true;
  } else if (dow === 6) {
    dayType = 'Working Saturday';
    stdHoursMins = Math.round(rules.workingSaturdayStdHours * 60);
    defaultStatus = 'Absent';
  } else {
    dayType = 'Weekday';
    stdHoursMins = Math.round(rules.weekdayStdHours * 60);
    defaultStatus = 'Absent';
  }

  let status = defaultStatus;
  let slots = [];
  let extraBreaksNote = '';
  let totalWorkedMins = 0;
  let totalBreakMins = 0;
  let isLate = false;

  if (rowData) {
    const rawStatus = rowData.status;
    status = normalizeStatusLabel(rawStatus, defaultStatus);

    const lateFlag = rowData.lateStr;
    if (
      /late/i.test(status) ||
      /late/i.test(rawStatus || '') ||
      /^(yes|true|1|y|late)$/i.test(lateFlag || '')
    ) {
      isLate = true;
    }

    const checkInMins = parseClockToMins(rowData.checkInRaw);
    const checkOutMins = parseClockToMins(rowData.checkOutRaw);
    const checkInFormatted =
      checkInMins !== null ? formatClockTime(checkInMins) : '';
    const excelWorkedMins = parseDurationToMins(rowData.totalWorkedRaw);

    const isIncompleteStatus = /incomplete/i.test(status);
    const isLeaveStatus = /leave/i.test(status) || /leave/i.test(rawStatus || '');
    const isAbsentRow =
      (!isIncompleteStatus && (/absent/i.test(status) || isLeaveStatus || checkInMins === null));
    const isIncompleteRow =
      !isAbsentRow &&
      (isIncompleteStatus || checkOutMins === null);

    // Excel counts late marks on Late rows AND Incomplete working days with Check In after 09:30
    if (
      !isHolidayOrOff &&
      !isLate &&
      isIncompleteStatus &&
      checkInMins !== null &&
      checkInMins > 9 * 60 + 30
    ) {
      isLate = true;
    }

    if (isIncompleteRow || (isIncompleteStatus && checkInMins === null)) {
      slots =
        checkInFormatted
          ? [
              {
                checkIn: checkInFormatted,
                checkOut: 'OPEN',
                duration: '0:00',
                durationMins: 0,
              },
            ]
          : [];
      totalWorkedMins = 0;
      const excelBreakMins = parseDurationToMins(rowData.breakHoursRaw);
      totalBreakMins = excelBreakMins !== null ? excelBreakMins : 0;
      status = 'Incomplete';
    } else if (isAbsentRow) {
      const excelBreakMins = parseDurationToMins(rowData.breakHoursRaw);
      totalWorkedMins = excelWorkedMins !== null ? excelWorkedMins : 0;
      totalBreakMins = excelBreakMins !== null ? excelBreakMins : 0;
      if (checkInMins === null && checkOutMins !== null && totalWorkedMins > 0) {
        slots = [
          {
            checkIn: '',
            checkOut: formatClockTime(checkOutMins),
            duration: formatMinutesHHMM(totalWorkedMins),
            durationMins: totalWorkedMins,
          },
        ];
      } else {
        slots = [];
      }
      if (isHolidayOrOff && !/absent/i.test(rawStatus || '')) {
        status = defaultStatus;
      } else if (isLeaveStatus) {
        status = rawStatus.trim();
      } else if (!/absent|holiday|off/i.test(status)) {
        status = isHolidayOrOff ? defaultStatus : 'Absent';
      }
    } else {
      // Closed attendance day: exact timestamps, no 5-minute rounding
      const safeCheckOutMins =
        checkOutMins >= checkInMins ? checkOutMins : checkOutMins + 1440;

      const sessionCount = Number(unwrapCellValue(rowData.sessionsRaw)) || 0;
      const sessionIntervals = parseIntervalList(rowData.sessionTimesStr).filter(
        (seg) => seg.endMins > seg.startMins
      );

      let workIntervals = [];
      let droppedBreaks = 0;
      let calculatedBreakMins = 0;

      if (sessionCount > 1 && sessionIntervals.length > 1) {
        const sortedSessions = [...sessionIntervals].sort(
          (a, b) => a.startMins - b.startMins
        );
        for (let i = 0; i < sortedSessions.length - 1; i += 1) {
          const gap = sortedSessions[i + 1].startMins - sortedSessions[i].endMins;
          if (gap > 1) calculatedBreakMins += gap;
        }
        const compressed = compressIntervalsToMaxThree(sortedSessions);
        workIntervals = compressed.kept;
        droppedBreaks = compressed.droppedBreaks;
      } else {
        const rawBreaks = parseIntervalList(rowData.breakTimesStr).filter(
          (b) => b.endMins - b.startMins > 1
        );
        const { work, usedBreaks } = invertBreaksToWorkIntervals(
          checkInMins,
          safeCheckOutMins,
          rawBreaks
        );
        calculatedBreakMins = usedBreaks.reduce(
          (sum, b) => sum + (b.endMins - b.startMins),
          0
        );

        if (usedBreaks.length > 2) {
          // Pick the 2 longest valid breaks to split into 3 display slots
          const topTwo = [...usedBreaks]
            .sort(
              (a, b) =>
                b.endMins - b.startMins - (a.endMins - a.startMins) ||
                a.startMins - b.startMins
            )
            .slice(0, 2)
            .sort((a, b) => a.startMins - b.startMins);

          workIntervals = invertBreaksToWorkIntervals(
            checkInMins,
            safeCheckOutMins,
            topTwo
          ).work;
          droppedBreaks = usedBreaks.length - 2;
        } else {
          workIntervals = work;
          droppedBreaks = 0;
        }
      }

      slots = buildSlotsFromIntervals(workIntervals);
      if (droppedBreaks > 0) {
        extraBreaksNote = `+${droppedBreaks} short break${
          droppedBreaks > 1 ? 's' : ''
        }`;
      }

      const fallbackWorkedMins = slots.reduce(
        (sum, s) => sum + (s.durationMins || 0),
        0
      );
      totalWorkedMins =
        excelWorkedMins !== null ? excelWorkedMins : fallbackWorkedMins;

      const excelBreakMins = parseDurationToMins(rowData.breakHoursRaw);
      totalBreakMins =
        excelBreakMins !== null ? excelBreakMins : calculatedBreakMins;

      if (!rawStatus) {
        status = 'Present';
      }
    }
  }

  let otMins = 0;
  if (isHolidayOrOff) {
    otMins = totalWorkedMins > 0 && rules.countHolidayAsOT ? totalWorkedMins : 0;
  } else {
    otMins = totalWorkedMins - stdHoursMins;
  }

  const otLabel = formatOtLabel(otMins);
  const otOverThresholdMins =
    otMins > rules.otThresholdMinutes ? otMins : 0;

  return {
    day: {
      date,
      displayDate,
      dayName,
      dayType,
      status,
      slots,
      extraBreaksNote,
      totalWorked: formatMinutesHHMM(totalWorkedMins),
      totalWorkedMins,
      totalBreak: formatMinutesHHMM(totalBreakMins),
      totalBreakMins,
      stdHoursMins,
      otLabel,
      otMins,
      otOverThresholdMins,
    },
    isLate,
  };
};

export const parseAttendanceWorkbook = async (buffer, fileName = 'upload.xlsx') => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const dailySheet = workbook.worksheets.find(
    (ws) => ws.name.trim().toLowerCase() === 'payrollreport_dailybreaks'
  );

  if (!dailySheet) {
    const err = new Error(
      'Sheet "PayrollReport_DailyBreaks" was not found in the uploaded workbook.'
    );
    err.statusCode = 400;
    throw err;
  }

  const headerInfo = findHeaderRowAndColumns(dailySheet);
  if (!headerInfo || !headerInfo.cols.code || !headerInfo.cols.date) {
    const err = new Error(
      'Could not locate a valid header row containing "Employee Code" or "Trainee Code" and "Date".'
    );
    err.statusCode = 400;
    throw err;
  }

  const { headerRowNum, reportType, cols } = headerInfo;
  const rules = parseRulesSheet(workbook);

  const employeesMap = new Map();
  const monthYearCounts = new Map();

  for (let rowNum = headerRowNum + 1; rowNum <= dailySheet.rowCount; rowNum += 1) {
    const row = dailySheet.getRow(rowNum);
    const code = cellToString(row.getCell(cols.code).value);
    if (!code) continue;

    const dateParts = parseExcelDate(row.getCell(cols.date).value);
    if (!dateParts) continue;

    const name = cols.name
      ? cellToString(row.getCell(cols.name).value) || code
      : code;
    const site = cols.site
      ? cellToString(row.getCell(cols.site).value) || 'Unassigned'
      : 'Unassigned';

    const ymKey = `${dateParts.year}-${dateParts.month}`;
    monthYearCounts.set(ymKey, (monthYearCounts.get(ymKey) || 0) + 1);

    if (!employeesMap.has(code)) {
      employeesMap.set(code, {
        code,
        name,
        employeeType: reportType,
        site,
        rowsByDate: new Map(),
      });
    }

    const emp = employeesMap.get(code);
    if (!emp.name || emp.name === code) emp.name = name;
    if ((!emp.site || emp.site === 'Unassigned') && site) emp.site = site;

    const isoDate = toIsoDate(dateParts.year, dateParts.month, dateParts.day);
    emp.rowsByDate.set(isoDate, {
      status: cols.status ? cellToString(row.getCell(cols.status).value) : '',
      checkInRaw: cols.checkIn ? row.getCell(cols.checkIn).value : null,
      checkOutRaw: cols.checkOut ? row.getCell(cols.checkOut).value : null,
      totalWorkedRaw: cols.totalWorked
        ? row.getCell(cols.totalWorked).value
        : null,
      breakHoursRaw: cols.breakHours
        ? row.getCell(cols.breakHours).value
        : null,
      breakTimesStr: cols.breakTimes
        ? cellToString(row.getCell(cols.breakTimes).value)
        : '',
      sessionsRaw: cols.sessions ? row.getCell(cols.sessions).value : null,
      sessionTimesStr: cols.sessionTimes
        ? cellToString(row.getCell(cols.sessionTimes).value)
        : '',
      lateStr: cols.late ? cellToString(row.getCell(cols.late).value) : '',
    });
  }

  if (employeesMap.size === 0 || monthYearCounts.size === 0) {
    const err = new Error(
      'No valid attendance rows were found under "PayrollReport_DailyBreaks".'
    );
    err.statusCode = 400;
    throw err;
  }

  // Pick the most frequent month/year across all rows
  const [dominantKey] = [...monthYearCounts.entries()].sort(
    (a, b) => b[1] - a[1]
  )[0];
  const [year, month] = dominantKey.split('-').map(Number);
  const monthLabel = `${MONTH_NAMES[month - 1]} ${year}`;
  const totalDaysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  const sitesSet = new Set();
  const timesheets = [];

  for (const emp of employeesMap.values()) {
    sitesSet.add(emp.site);

    const days = [];
    let saturdayCount = 0;
    let daysPresent = 0;
    let absentDays = 0;
    let incompleteDays = 0;
    let lateMarks = 0;
    let totalWorkedMins = 0;
    let totalBreakMins = 0;
    let totalPositiveOtMins = 0;
    let totalNegativeOtMins = 0;
    let totalOtOverThresholdMins = 0;
    let netOtMins = 0;

    for (let dayNum = 1; dayNum <= totalDaysInMonth; dayNum += 1) {
      const dow = new Date(Date.UTC(year, month - 1, dayNum)).getUTCDay();
      if (dow === 6) saturdayCount += 1;

      const isoDate = toIsoDate(year, month, dayNum);
      const rowData = emp.rowsByDate.get(isoDate) || null;

      const { day, isLate } = buildDayEntry({
        year,
        month,
        day: dayNum,
        saturdayCount,
        rules,
        rowData,
      });

      days.push(day);

      if (/^(present|late|incomplete)$/i.test(day.status) || day.totalWorkedMins > 0) {
        daysPresent += 1;
      }
      if (/^absent$/i.test(day.status)) {
        absentDays += 1;
      }
      if (/^incomplete$/i.test(day.status)) {
        incompleteDays += 1;
      }

      if (isLate) lateMarks += 1;

      totalWorkedMins += day.totalWorkedMins;
      totalBreakMins += day.totalBreakMins;
      netOtMins += day.otMins;
      if (day.otMins > 0) totalPositiveOtMins += day.otMins;
      if (day.otMins < 0) totalNegativeOtMins += day.otMins;
      totalOtOverThresholdMins += day.otOverThresholdMins;
    }

    timesheets.push({
      code: emp.code,
      name: emp.name,
      employeeType: emp.employeeType,
      site: emp.site,
      days,
      summary: {
        totalDaysInMonth,
        daysPresent,
        absentDays,
        incompleteDays,
        lateMarks,
        totalWorkedFormatted: formatMinutesHHMM(totalWorkedMins),
        totalBreakFormatted: formatMinutesHHMM(totalBreakMins),
        totalExtraHoursFormatted: formatOtLabel(totalPositiveOtMins, true),
        totalOtOver25Formatted: formatOtLabel(totalOtOverThresholdMins, true),
        totalMinusHoursFormatted: formatOtLabel(totalNegativeOtMins, true),
        netActualHoursFormatted: formatOtLabel(netOtMins, true),
      },
    });
  }

  timesheets.sort((a, b) => a.code.localeCompare(b.code));
  const sites = [...sitesSet].sort((a, b) => a.localeCompare(b));

  return {
    batchData: {
      fileName,
      reportType,
      month,
      year,
      monthLabel,
      rules,
      totalRecords: timesheets.length,
      sites,
    },
    timesheets,
  };
};
