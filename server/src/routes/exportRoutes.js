import express from 'express';
import mongoose from 'mongoose';
import ExcelJS from 'exceljs';
import { ZipArchive } from 'archiver';
import UploadBatch from '../models/UploadBatch.js';
import EmployeeTimesheet from '../models/EmployeeTimesheet.js';
import { generateTimesheetPdfBuffer } from '../services/pdfGenerator.js';

const router = express.Router();

const sanitizeFileName = (value) =>
  String(value || 'FILE')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase() || 'FILE';

// GET /api/export/pdf/:timesheetId
router.get('/pdf/:timesheetId', async (req, res) => {
  const { timesheetId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(timesheetId)) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid timesheet ID.',
    });
  }

  const timesheet = await EmployeeTimesheet.findById(timesheetId).lean();
  if (!timesheet) {
    return res.status(404).json({
      status: 'error',
      message: 'Timesheet not found.',
    });
  }

  const batch = await UploadBatch.findById(timesheet.batchId).lean();
  const pdfBuffer = await generateTimesheetPdfBuffer(timesheet, batch);

  const safeName = sanitizeFileName(timesheet.name);
  const safeMonth = sanitizeFileName(batch?.monthLabel || 'MONTH');
  const fileName = `${safeName}_${safeMonth}.pdf`;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('Content-Length', pdfBuffer.length);
  return res.send(pdfBuffer);
});

// GET /api/export/zip/:batchId
router.get('/zip/:batchId', async (req, res) => {
  const { batchId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(batchId)) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid batch ID.',
    });
  }

  const batch = await UploadBatch.findById(batchId).lean();
  if (!batch) {
    return res.status(404).json({
      status: 'error',
      message: 'Batch not found.',
    });
  }

  const { site } = req.query;
  const filter = { batchId };
  const isSiteFiltered = site && site !== 'all' && site !== 'All Sites';
  if (isSiteFiltered) {
    filter.site = String(site);
  }

  const timesheets = await EmployeeTimesheet.find(filter)
    .sort({ code: 1 })
    .lean();

  if (timesheets.length === 0) {
    return res.status(404).json({
      status: 'error',
      message: 'No timesheets found for the selected filter.',
    });
  }

  const safeMonth = sanitizeFileName(batch.monthLabel || 'MONTH');
  const safeSite = isSiteFiltered ? sanitizeFileName(site) : 'ALL';
  const zipFileName = `BIM_Timesheets_${safeMonth}_${safeSite}.zip`;

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${zipFileName}"`);

  const archive = new ZipArchive({ zlib: { level: 6 } });

  archive.on('error', (err) => {
    console.error('[ZIP Export Error]', err);
    if (!res.headersSent) {
      res.status(500).json({ status: 'error', message: err.message });
    } else {
      res.end();
    }
  });

  archive.pipe(res);

  const usedNames = new Set();
  for (const ts of timesheets) {
    const pdfBuffer = await generateTimesheetPdfBuffer(ts, batch);
    let entryName = `${sanitizeFileName(ts.name)}_${sanitizeFileName(ts.code)}_${safeMonth}.pdf`;
    if (usedNames.has(entryName)) {
      entryName = `${sanitizeFileName(ts.name)}_${ts._id}_${safeMonth}.pdf`;
    }
    usedNames.add(entryName);
    archive.append(pdfBuffer, { name: entryName });
  }

  await archive.finalize();
});

// GET /api/export/summary/:batchId
router.get('/summary/:batchId', async (req, res) => {
  const { batchId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(batchId)) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid batch ID.',
    });
  }

  const batch = await UploadBatch.findById(batchId).lean();
  if (!batch) {
    return res.status(404).json({
      status: 'error',
      message: 'Batch not found.',
    });
  }

  const { site } = req.query;
  const filter = { batchId };
  const isSiteFiltered = site && site !== 'all' && site !== 'All Sites';
  if (isSiteFiltered) {
    filter.site = String(site);
  }

  const timesheets = await EmployeeTimesheet.find(filter)
    .sort({ code: 1 })
    .lean();

  if (timesheets.length === 0) {
    return res.status(404).json({
      status: 'error',
      message: 'No timesheets found for the selected filter.',
    });
  }

  const threshold = batch.rules?.otThresholdMinutes ?? 25;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Monthly Summary');

  sheet.columns = [
    { header: 'Code', key: 'code', width: 12 },
    { header: 'Name', key: 'name', width: 26 },
    { header: 'Type', key: 'type', width: 11 },
    { header: 'Site', key: 'site', width: 22 },
    { header: 'Total Days', key: 'totalDays', width: 11 },
    { header: 'Present', key: 'present', width: 9 },
    { header: 'Absent', key: 'absent', width: 9 },
    { header: 'Incomplete', key: 'incomplete', width: 11 },
    { header: 'Late Marks', key: 'lateMarks', width: 11 },
    { header: 'Total Worked', key: 'totalWorked', width: 14 },
    { header: 'Total Break', key: 'totalBreak', width: 13 },
    { header: 'Extra Hours', key: 'extraHours', width: 14 },
    { header: `OT > ${threshold} mins`, key: 'otOverThreshold', width: 15 },
    { header: 'Minus Hours', key: 'minusHours', width: 14 },
    { header: 'Net Actual Hours', key: 'netActual', width: 16 },
  ];

  // Style header row
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FF000000' }, size: 10 };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  headerRow.height = 22;
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF8EA9DB' },
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF1F2937' } },
      left: { style: 'thin', color: { argb: 'FF1F2937' } },
      bottom: { style: 'thin', color: { argb: 'FF1F2937' } },
      right: { style: 'thin', color: { argb: 'FF1F2937' } },
    };
  });

  // Add data rows
  for (const ts of timesheets) {
    const s = ts.summary || {};
    const row = sheet.addRow({
      code: ts.code,
      name: ts.name,
      type: ts.employeeType,
      site: ts.site,
      totalDays: s.totalDaysInMonth ?? 0,
      present: s.daysPresent ?? 0,
      absent: s.absentDays ?? 0,
      incomplete: s.incompleteDays ?? 0,
      lateMarks: s.lateMarks ?? 0,
      totalWorked: s.totalWorkedFormatted || '0:00',
      totalBreak: s.totalBreakFormatted || '0:00',
      extraHours: s.totalExtraHoursFormatted || '(0m)',
      otOverThreshold: s.totalOtOver25Formatted || '(0m)',
      minusHours: s.totalMinusHoursFormatted || '(0m)',
      netActual: s.netActualHoursFormatted || '(0m)',
    });

    row.eachCell((cell, colNum) => {
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: colNum === 2 || colNum === 4 ? 'left' : 'center',
      };
      if (colNum === 10) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8CBAD' },
        };
        cell.font = { bold: true };
      } else if (colNum === 11) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFF2CC' },
        };
      } else if (colNum === 12 || colNum === 13) {
        cell.font = { color: { argb: 'FF008000' }, bold: true };
      } else if (colNum === 14) {
        cell.font = { color: { argb: 'FFFF0000' }, bold: true };
      } else if (colNum === 15) {
        const val = String(cell.value || '');
        cell.font = {
          bold: true,
          color: {
            argb: val.startsWith('(+')
              ? 'FF008000'
              : val.startsWith('(-')
                ? 'FFFF0000'
                : 'FF000000',
          },
        };
      }
    });
  }

  sheet.views = [{ state: 'frozen', ySplit: 1 }];

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  const safeMonth = sanitizeFileName(batch.monthLabel || 'MONTH');
  const safeSite = isSiteFiltered ? sanitizeFileName(site) : 'ALL';
  const fileName = `BIM_Summary_${safeMonth}_${safeSite}.xlsx`;

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
  res.setHeader('Content-Length', buffer.length);
  return res.send(buffer);
});

export default router;
