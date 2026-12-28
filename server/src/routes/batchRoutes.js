import crypto from 'crypto';
import express from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import UploadBatch from '../models/UploadBatch.js';
import EmployeeTimesheet from '../models/EmployeeTimesheet.js';
import { parseAttendanceWorkbook } from '../services/excelParser.js';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
  fileFilter: (req, file, cb) => {
    const isXlsx = file.originalname.toLowerCase().endsWith('.xlsx');
    if (!isXlsx) {
      const err = new Error('Only .xlsx Excel files are supported.');
      err.statusCode = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const computeFileHash = (buffer) =>
  crypto.createHash('sha256').update(buffer).digest('hex');

const removeBatchAndTimesheets = async (batchId) => {
  await EmployeeTimesheet.deleteMany({ batchId });
  await UploadBatch.findByIdAndDelete(batchId);
};

// POST /api/batches/upload (?replace=true optional)
router.post('/upload', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      status: 'error',
      message: 'Please attach an .xlsx file under the field name "file".',
    });
  }

  const shouldReplace =
    String(req.query.replace || '').toLowerCase() === 'true';
  const fileHash = computeFileHash(req.file.buffer);

  // 1. Fast duplicate check by exact file content hash BEFORE parsing
  const existingByHash = await UploadBatch.findOne({ fileHash }).lean();
  if (existingByHash && !shouldReplace) {
    return res.status(409).json({
      status: 'error',
      code: 'DUPLICATE_FILE',
      message: `Duplicate file skipped: "${existingByHash.fileName}" (${existingByHash.monthLabel}, ${existingByHash.reportType}) is already uploaded.`,
      existingBatch: existingByHash,
    });
  }

  const { batchData, timesheets } = await parseAttendanceWorkbook(
    req.file.buffer,
    req.file.originalname
  );

  // 2. Duplicate check by logical report batch (reportType + month + year)
  const existingSamePeriod = await UploadBatch.find({
    $or: [
      { fileHash },
      {
        reportType: batchData.reportType,
        month: batchData.month,
        year: batchData.year,
      },
    ],
  }).lean();

  if (existingSamePeriod.length > 0 && !shouldReplace) {
    const primaryExisting = existingSamePeriod[0];
    return res.status(409).json({
      status: 'error',
      code: 'DUPLICATE_BATCH',
      message: `Duplicate batch skipped: ${primaryExisting.reportType} report for ${primaryExisting.monthLabel} already exists ("${primaryExisting.fileName}").`,
      existingBatch: primaryExisting,
    });
  }

  // Insert the new batch + timesheets first, then remove replaced duplicates
  const batch = await UploadBatch.create({
    ...batchData,
    fileHash,
  });

  const docs = timesheets.map((ts) => ({
    ...ts,
    batchId: batch._id,
  }));

  try {
    const inserted = await EmployeeTimesheet.insertMany(docs);

    if (shouldReplace && existingSamePeriod.length > 0) {
      for (const oldBatch of existingSamePeriod) {
        await removeBatchAndTimesheets(oldBatch._id);
      }
    }

    return res.status(201).json({
      batch,
      totalInserted: inserted.length,
      replacedCount: shouldReplace ? existingSamePeriod.length : 0,
    });
  } catch (err) {
    await UploadBatch.findByIdAndDelete(batch._id);
    throw err;
  }
});

// GET /api/batches
router.get('/', async (req, res) => {
  const batches = await UploadBatch.find().sort({ createdAt: -1 }).lean();
  return res.json(batches);
});

// GET /api/batches/timesheet/:id
router.get('/timesheet/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid timesheet ID.',
    });
  }

  const timesheet = await EmployeeTimesheet.findById(id).lean();
  if (!timesheet) {
    return res.status(404).json({
      status: 'error',
      message: 'Timesheet not found.',
    });
  }

  return res.json(timesheet);
});

// GET /api/batches/:batchId/timesheets
router.get('/:batchId/timesheets', async (req, res) => {
  const { batchId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(batchId)) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid batch ID.',
    });
  }

  const filter = { batchId };
  const { site, search } = req.query;

  if (site && site !== 'all' && site !== 'All Sites') {
    filter.site = String(site);
  }

  if (search && String(search).trim()) {
    const regex = new RegExp(escapeRegex(String(search).trim()), 'i');
    filter.$or = [{ name: regex }, { code: regex }];
  }

  const timesheets = await EmployeeTimesheet.find(filter)
    .sort({ code: 1 })
    .lean();

  return res.json(timesheets);
});

// DELETE /api/batches (delete all batches & timesheets)
router.delete('/', async (req, res) => {
  const deletedTimesheets = await EmployeeTimesheet.deleteMany({});
  const deletedBatches = await UploadBatch.deleteMany({});
  return res.json({
    status: 'ok',
    deletedBatches: deletedBatches.deletedCount,
    deletedTimesheets: deletedTimesheets.deletedCount,
  });
});

// DELETE /api/batches/:batchId
router.delete('/:batchId', async (req, res) => {
  const { batchId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(batchId)) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid batch ID.',
    });
  }

  const batch = await UploadBatch.findByIdAndDelete(batchId);
  if (!batch) {
    return res.status(404).json({
      status: 'error',
      message: 'Batch not found.',
    });
  }

  const deleted = await EmployeeTimesheet.deleteMany({ batchId });
  return res.json({
    status: 'ok',
    deletedBatchId: batchId,
    deletedTimesheets: deleted.deletedCount,
  });
});

export default router;
