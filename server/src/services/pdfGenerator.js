import pdfmake from 'pdfmake';

// Configure built-in Helvetica standard font (zero external files or browser needed)
pdfmake.setFonts({
  Helvetica: {
    normal: 'Helvetica',
    bold: 'Helvetica-Bold',
    italics: 'Helvetica-Oblique',
    bolditalics: 'Helvetica-BoldOblique',
  },
});

// Restrict external URL and local FS access while allowing built-in standard PDF fonts
const ALLOWED_STANDARD_FONTS = new Set([
  'Helvetica',
  'Helvetica-Bold',
  'Helvetica-Oblique',
  'Helvetica-BoldOblique',
]);
pdfmake.setUrlAccessPolicy(() => false);
pdfmake.setLocalAccessPolicy((fontPath) => ALLOWED_STANDARD_FONTS.has(fontPath));

// Excel-style palette matched to reference timesheet screenshot
const COLORS = {
  // Header & info cells
  infoBg: '#BDD7EE', // Light blue (Name / Month / Summary top bars)
  headerBg: '#8EA9DB', // Steel / periwinkle blue (table header row)
  border: '#1F2937', // Crisp dark table grid border

  // Row & column fills
  dayBlueBg: '#BDD7EE', // Regular working day cells (Date, Day, Status, In/Out)
  timePeachBg: '#F8CBAD', // Time 1/2/3 & Total Hrs columns
  breakCreamBg: '#FFF2CC', // Break column & Total Break label
  holidayGreenBg: '#00B050', // Sundays & 2nd Saturday holiday rows
  absentRedBg: '#FF0000', // Absent status cell
  lateAmberBg: '#FFE699', // Late / Incomplete status cell
  otWhiteBg: '#FFFFFF', // OT column (white background)

  // Footer fills
  extraGreenBg: '#00E600', // Total Extra Hours label cell
  otThresholdBg: '#92D050', // OT > threshold label cell
  minusRedBg: '#FF0000', // Total Minus Hours label cell
  whiteBg: '#FFFFFF',

  // Text colors
  textDark: '#000000',
  textMuted: '#334155',
  positiveGreen: '#008000',
  negativeRed: '#FF0000',
  incompleteText: '#92400E',
};

const isOffOrHolidayRow = (day) =>
  day.dayType === 'Sunday' ||
  day.dayType === '2nd Saturday (Holiday)' ||
  /^sunday$/i.test(day.dayName || '');

const getStatusStyle = (status, offRow) => {
  const s = status || '';
  if (/absent/i.test(s)) {
    return { fillColor: COLORS.absentRedBg, color: '#FFFFFF', bold: true };
  }
  if (/incomplete/i.test(s)) {
    return { fillColor: COLORS.lateAmberBg, color: COLORS.incompleteText, bold: true };
  }
  if (/late/i.test(s)) {
    return { fillColor: COLORS.lateAmberBg, color: COLORS.textDark, bold: true };
  }
  if (offRow) {
    return { fillColor: COLORS.holidayGreenBg, color: COLORS.textDark, bold: true };
  }
  return { fillColor: COLORS.dayBlueBg, color: COLORS.textDark, bold: false };
};

const getOtColor = (otLabel, otMins) => {
  if (!otLabel) return COLORS.textDark;
  if (otMins > 0 || otLabel.startsWith('(+')) return COLORS.positiveGreen;
  if (otMins < 0 || otLabel.startsWith('(-')) return COLORS.negativeRed;
  return COLORS.textDark;
};

const buildSlotCells = (slot, offRow) => {
  const punchFill = offRow ? COLORS.holidayGreenBg : COLORS.dayBlueBg;
  const timeFill = offRow ? COLORS.holidayGreenBg : COLORS.timePeachBg;

  if (!slot) {
    return [
      { text: '', fillColor: punchFill, alignment: 'center', color: COLORS.textDark },
      { text: '', fillColor: punchFill, alignment: 'center', color: COLORS.textDark },
      {
        text: offRow ? '0:00' : '0:00',
        fillColor: timeFill,
        alignment: 'center',
        color: COLORS.textDark,
      },
    ];
  }

  const isOpen = String(slot.checkOut || '').toUpperCase() === 'OPEN';
  return [
    {
      text: slot.checkIn || '',
      fillColor: punchFill,
      alignment: 'center',
      color: COLORS.textDark,
    },
    {
      text: slot.checkOut || '',
      fillColor: isOpen ? COLORS.lateAmberBg : punchFill,
      alignment: 'center',
      color: isOpen ? COLORS.incompleteText : COLORS.textDark,
      bold: isOpen,
    },
    {
      text: slot.duration || '0:00',
      fillColor: timeFill,
      alignment: 'center',
      color: COLORS.textDark,
    },
  ];
};

const buildDocDefinition = (timesheet, batch) => {
  const monthLabel =
    batch?.monthLabel ||
    `${batch?.month || ''}/${batch?.year || ''}`;
  const threshold = batch?.rules?.otThresholdMinutes ?? 25;
  const summary = timesheet.summary || {};
  const days = Array.isArray(timesheet.days) ? timesheet.days : [];

  const headerRow = [
    { text: 'Date', style: 'tableHeader' },
    { text: 'Day', style: 'tableHeader' },
    { text: 'Status', style: 'tableHeader' },
    { text: 'Check\nIn', style: 'tableHeader' },
    { text: 'Check\nOut', style: 'tableHeader' },
    { text: 'Time', style: 'tableHeader' },
    { text: 'Check\nIn', style: 'tableHeader' },
    { text: 'Check\nOut', style: 'tableHeader' },
    { text: 'Time', style: 'tableHeader' },
    { text: 'Check\nIn', style: 'tableHeader' },
    { text: 'Check\nOut', style: 'tableHeader' },
    { text: 'Time', style: 'tableHeader' },
    { text: 'Break', style: 'tableHeader' },
    { text: 'Total Working\nHours', style: 'tableHeader' },
    { text: 'OT', style: 'tableHeader' },
  ];

  const bodyRows = days.map((day) => {
    const offRow = isOffOrHolidayRow(day);
    const workedOnOffDay = offRow && (day.totalWorkedMins || 0) > 0;
    const baseFill = offRow && !workedOnOffDay
      ? COLORS.holidayGreenBg
      : offRow
        ? COLORS.holidayGreenBg
        : COLORS.dayBlueBg;
    const slots = Array.isArray(day.slots) ? day.slots : [];
    const statusStyle = getStatusStyle(day.status, offRow);

    const statusText = day.extraBreaksNote
      ? `${day.status || ''}\n${day.extraBreaksNote}`
      : day.status || '';

    const shortDayName = day.dayName || '';
    const dayDisplay =
      day.dayType === '2nd Saturday (Holiday)'
        ? `${shortDayName.slice(0, 3)}*`
        : shortDayName.length > 9
          ? shortDayName.slice(0, 9)
          : shortDayName;

    return [
      {
        text: day.displayDate || day.date || '',
        fillColor: baseFill,
        alignment: 'center',
        bold: offRow,
        color: COLORS.textDark,
      },
      {
        text: dayDisplay,
        fillColor: baseFill,
        alignment: 'center',
        bold: offRow,
        color: COLORS.textDark,
        fontSize: 6.2,
      },
      {
        text: statusText,
        fillColor: statusStyle.fillColor,
        alignment: 'center',
        bold: statusStyle.bold,
        color: statusStyle.color,
        fontSize: day.extraBreaksNote ? 5.6 : 6.4,
      },
      ...buildSlotCells(slots[0], offRow && !workedOnOffDay),
      ...buildSlotCells(slots[1], offRow && !workedOnOffDay),
      ...buildSlotCells(slots[2], offRow && !workedOnOffDay),
      {
        text: day.totalBreak || '0:00',
        fillColor: offRow && !workedOnOffDay ? COLORS.holidayGreenBg : COLORS.breakCreamBg,
        alignment: 'center',
        color: COLORS.textDark,
        noWrap: true,
      },
      {
        text: day.totalWorked || '0:00',
        fillColor: COLORS.timePeachBg,
        alignment: 'center',
        bold: (day.totalWorkedMins || 0) > 0,
        color: COLORS.textDark,
        noWrap: true,
      },
      {
        text: day.otLabel || '',
        fillColor: COLORS.otWhiteBg,
        alignment: 'center',
        bold: Boolean(day.otLabel),
        color: getOtColor(day.otLabel, day.otMins),
        noWrap: true,
      },
    ];
  });

  const netOtText = summary.netActualHoursFormatted || '(0m)';
  const netOtColor = netOtText.startsWith('(+')
    ? COLORS.positiveGreen
    : netOtText.startsWith('(-')
      ? COLORS.negativeRed
      : COLORS.textDark;

  const hasSecondSaturday = days.some(
    (d) => d.dayType === '2nd Saturday (Holiday)'
  );

  return {
    pageSize: 'A4',
    pageOrientation: 'portrait',
    pageMargins: [16, 16, 16, 16],
    defaultStyle: {
      font: 'Helvetica',
      fontSize: 6.4,
      color: COLORS.textDark,
    },
    content: [
      // Classic Excel light-blue header grid matching screenshot
      {
        table: {
          widths: [62, 130, 82, '*'],
          body: [
            [
              {
                text: 'Name',
                fillColor: COLORS.infoBg,
                bold: true,
                fontSize: 8.5,
                alignment: 'center',
              },
              {
                text: timesheet.name || 'Employee',
                fillColor: COLORS.infoBg,
                bold: true,
                fontSize: 9,
                alignment: 'center',
              },
              {
                text: `${timesheet.code || ''} (${timesheet.employeeType || 'Employee'})`,
                fillColor: COLORS.infoBg,
                bold: true,
                fontSize: 7.5,
                alignment: 'center',
              },
              {
                text: `${monthLabel}  •  ${summary.totalDaysInMonth ?? days.length} Days  •  ${summary.daysPresent ?? 0} Present`,
                fillColor: COLORS.infoBg,
                bold: true,
                fontSize: 7.5,
                alignment: 'center',
              },
            ],
            [
              {
                text: 'Site',
                fillColor: COLORS.infoBg,
                bold: true,
                fontSize: 8,
                alignment: 'center',
              },
              {
                text: timesheet.site || 'N/A',
                fillColor: COLORS.infoBg,
                bold: true,
                fontSize: 8,
                alignment: 'center',
              },
              {
                text: `Absent: ${summary.absentDays ?? 0}  •  Late: ${summary.lateMarks ?? 0}`,
                fillColor: COLORS.infoBg,
                bold: true,
                fontSize: 7,
                alignment: 'center',
              },
              {
                text: `Incomplete: ${summary.incompleteDays ?? 0}  •  Worked: ${summary.totalWorkedFormatted || '0:00'}  •  Break: ${summary.totalBreakFormatted || '0:00'}`,
                fillColor: COLORS.infoBg,
                bold: true,
                fontSize: 6.8,
                alignment: 'center',
              },
            ],
          ],
        },
        layout: {
          hLineWidth: () => 0.75,
          vLineWidth: () => 0.75,
          hLineColor: () => COLORS.border,
          vLineColor: () => COLORS.border,
          paddingLeft: () => 4,
          paddingRight: () => 4,
          paddingTop: () => 4,
          paddingBottom: () => 4,
        },
        margin: [0, 0, 0, 0],
      },

      // Main 15-column daily attendance table
      {
        table: {
          headerRows: 1,
          widths: [
            39, // Date
            41, // Day
            45, // Status
            28, // Check In 1
            28, // Check Out 1
            23, // Time 1
            28, // Check In 2
            28, // Check Out 2
            23, // Time 2
            28, // Check In 3
            28, // Check Out 3
            23, // Time 3
            28, // Break
            45, // Total Working Hours
            '*', // OT
          ],
          body: [headerRow, ...bodyRows],
        },
        layout: {
          hLineWidth: () => 0.6,
          vLineWidth: () => 0.6,
          hLineColor: () => COLORS.border,
          vLineColor: () => COLORS.border,
          paddingLeft: () => 1.2,
          paddingRight: () => 1.2,
          paddingTop: () => 2.8,
          paddingBottom: () => 2.8,
        },
      },

      // Footer summary box matching Excel color layout
      {
        table: {
          widths: ['*', '*', '*', '*', '*', '*'],
          body: [
            [
              {
                text: 'Total Worked',
                fillColor: COLORS.timePeachBg,
                bold: true,
                fontSize: 6.7,
                alignment: 'center',
              },
              {
                text: 'Total Break',
                fillColor: COLORS.breakCreamBg,
                bold: true,
                fontSize: 6.7,
                alignment: 'center',
              },
              {
                text: 'Total Extra Hours',
                fillColor: COLORS.extraGreenBg,
                bold: true,
                fontSize: 6.7,
                alignment: 'center',
              },
              {
                text: `OT > ${threshold} mins`,
                fillColor: COLORS.otThresholdBg,
                bold: true,
                fontSize: 6.7,
                alignment: 'center',
              },
              {
                text: 'Total Minus Hours',
                fillColor: COLORS.minusRedBg,
                color: '#FFFFFF',
                bold: true,
                fontSize: 6.7,
                alignment: 'center',
              },
              {
                text: 'Net Actual Hours',
                fillColor: COLORS.infoBg,
                bold: true,
                fontSize: 6.7,
                alignment: 'center',
              },
            ],
            [
              {
                text: summary.totalWorkedFormatted || '0:00',
                fillColor: COLORS.whiteBg,
                bold: true,
                fontSize: 8.2,
                alignment: 'center',
                color: COLORS.textDark,
              },
              {
                text: summary.totalBreakFormatted || '0:00',
                fillColor: COLORS.whiteBg,
                bold: true,
                fontSize: 8.2,
                alignment: 'center',
                color: COLORS.textDark,
              },
              {
                text: summary.totalExtraHoursFormatted || '(0m)',
                fillColor: COLORS.whiteBg,
                bold: true,
                fontSize: 8.2,
                alignment: 'center',
                color: COLORS.positiveGreen,
              },
              {
                text: summary.totalOtOver25Formatted || '(0m)',
                fillColor: COLORS.whiteBg,
                bold: true,
                fontSize: 8.2,
                alignment: 'center',
                color: COLORS.positiveGreen,
              },
              {
                text: summary.totalMinusHoursFormatted || '(0m)',
                fillColor: COLORS.whiteBg,
                bold: true,
                fontSize: 8.2,
                alignment: 'center',
                color: COLORS.negativeRed,
              },
              {
                text: netOtText,
                fillColor: COLORS.whiteBg,
                bold: true,
                fontSize: 8.2,
                alignment: 'center',
                color: netOtColor,
              },
            ],
          ],
        },
        layout: {
          hLineWidth: () => 0.75,
          vLineWidth: () => 0.75,
          hLineColor: () => COLORS.border,
          vLineColor: () => COLORS.border,
          paddingLeft: () => 3,
          paddingRight: () => 3,
          paddingTop: () => 3.5,
          paddingBottom: () => 3.5,
        },
        margin: [0, 4, 0, 0],
      },

      // Compact legend note
      {
        text: hasSecondSaturday
          ? '* 2nd Saturday (Holiday) — Green rows indicate Sundays & 2nd Saturday holidays; Red indicates Absent; Amber indicates Late / Incomplete.'
          : 'Green rows indicate Sundays & holidays; Red indicates Absent; Amber indicates Late / Incomplete.',
        fontSize: 5.8,
        color: COLORS.textMuted,
        italics: true,
        margin: [0, 3, 0, 0],
      },
    ],
    styles: {
      tableHeader: {
        fontSize: 6,
        bold: true,
        color: COLORS.textDark,
        fillColor: COLORS.headerBg,
        alignment: 'center',
        margin: [0, 1.5, 0, 1.5],
      },
    },
  };
};

export const generateTimesheetPdfBuffer = async (timesheet, batch) => {
  const docDefinition = buildDocDefinition(timesheet, batch);
  const pdfDoc = pdfmake.createPdf(docDefinition);
  return pdfDoc.getBuffer();
};
