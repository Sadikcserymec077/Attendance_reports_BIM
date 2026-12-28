import mongoose from 'mongoose';

const rulesSchema = new mongoose.Schema(
  {
    weekdayStdHours: {
      type: Number,
      default: 8,
    },
    workingSaturdayStdHours: {
      type: Number,
      default: 6,
    },
    countHolidayAsOT: {
      type: Boolean,
      default: true,
    },
    otThresholdMinutes: {
      type: Number,
      default: 25,
    },
  },
  { _id: false }
);

const uploadBatchSchema = new mongoose.Schema(
  {
    fileName: {
      type: String,
      required: [true, 'fileName is required'],
      trim: true,
    },
    fileHash: {
      type: String,
      index: true,
      default: null,
    },
    reportType: {
      type: String,
      enum: ['Employee', 'Trainee'],
      required: [true, 'reportType is required'],
    },
    month: {
      type: Number,
      min: 1,
      max: 12,
      required: [true, 'month is required'],
    },
    year: {
      type: Number,
      required: [true, 'year is required'],
    },
    monthLabel: {
      type: String,
      trim: true,
    },
    rules: {
      type: rulesSchema,
      default: () => ({}),
    },
    totalRecords: {
      type: Number,
      default: 0,
    },
    sites: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

const UploadBatch = mongoose.model('UploadBatch', uploadBatchSchema);

export default UploadBatch;
