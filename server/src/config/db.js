import mongoose from 'mongoose';

let listenersAttached = false;

const attachConnectionListeners = () => {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('connected', () => {
    console.log(
      `[MongoDB] Connected to database "${mongoose.connection.name}" at ${mongoose.connection.host}`
    );
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[MongoDB] Connection lost or disconnected.');
  });

  mongoose.connection.on('error', (error) => {
    console.error('[MongoDB] Connection error:', error.message);
  });
};

export const connectDB = async () => {
  attachConnectionListeners();

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.warn(
      '[MongoDB] MONGODB_URI is not set. Starting server without a database connection.'
    );
    return false;
  }

  try {
    await mongoose.connect(uri);
    return true;
  } catch (error) {
    console.error('[MongoDB] Failed to connect:', error.message);
    return false;
  }
};

export default connectDB;
