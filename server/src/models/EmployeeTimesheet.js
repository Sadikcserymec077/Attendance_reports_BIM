import mongoose from 'mongoose';

const slotSchema = new mongoose.Schema(
  {
    checkIn: { type: String, default: '' },
    checkOut: { type: String, default: '' },
    duration: { type: String, default: '' },
    durationMins: { type: Number, default: 0 },
  },
  { _id: false }
);

const daySchema = new mongoose.Schema(
  {
    date: { type: String, required: true }, // "YYYY-MM-DD"
    displayDate: { type: String, default: '' }, // "02/Nov/26"
    dayName: { type: String, default: '' }, // "Monday"
    dayType: { type: String, default: '' }, // "Weekday", "Working Saturday", "2nd Saturday (Holiday)", "Sunday"
    status: { type: String, default: '' }, // "Present", "Absent", "Late", "Incomplete", "Holiday", "Off"
    slots: {
      type: [slotSchema],
      default: [],
      validate: {
        validator: (value) => value.length <= 3,
        message: 'A day can have at most 3 attendance slots.',
      },
    },
    extraBreaksNote: { type: String, default: '' },
    totalWorked: { type: String, default: '00:00' }, // "HH:MM"
    totalWorkedMins: { type: Number, default: 0 },
    totalBreak: { type: String, default: '0:00' }, // "H:MM"
    totalBreakMins: { type: Number, default: 0 },
    stdHoursMins: { type: Number, default: 0 },
    otLabel: { type: String, default: '' }, // "(+1h 53m)", "(-2h 29m)", or ""
    otMins: { type: Number, default: 0 }, // Signed: positive for extra, negative for shortfall
    otOverThresholdMins: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const summarySchema = new mongoose.Schema(
  {
    totalDaysInMonth: { type: Number, default: 0 },
    daysPresent: { type: Number, default: 0 },
    absentDays: { type: Number, default: 0 },
    incompleteDays: { type: Number, default: 0 },
    lateMarks: { type: Number, default: 0 },
    totalWorkedFormatted: { type: String, default: '00:00' },
    totalBreakFormatted: { type: String, default: '0:00' },
    totalExtraHoursFormatted: { type: String, default: '' },
    totalOtOver25Formatted: { type: String, default: '' },
    totalMinusHoursFormatted: { type: String, default: '' },
    netActualHoursFormatted: { type: String, default: '' },
  },
  { _id: false }
);

const employeeTimesheetSchema = new mongoose.Schema(
  {
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'UploadBatch',
      required: [true, 'batchId is required'],
      index: true,
    },
    code: {
      type: String,
      required: [true, 'code is required'],
      trim: true,
    },
    name: {
      type: String,
      required: [true, 'name is required'],
      trim: true,
    },
    employeeType: {
      type: String,
      enum: ['Employee', 'Trainee'],
      required: [true, 'employeeType is required'],
    },
    site: {
      type: String,
      required: [true, 'site is required'],
      trim: true,
    },
    days: {
      type: [daySchema],
      default: [],
    },
    summary: {
      type: summarySchema,
      default: () => ({}),
    },
  },
  {
    timestamps: true,
  }
);

employeeTimesheetSchema.index({ batchId: 1, code: 1 });
employeeTimesheetSchema.index({ batchId: 1, site: 1 });

const EmployeeTimesheet = mongoose.model(
  'EmployeeTimesheet',
  employeeTimesheetSchema
);

export default EmployeeTimesheet;
