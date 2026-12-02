const mongoose = require('mongoose');

const preferencesSchema = new mongoose.Schema(
  {
    preferredCategories: {
      type: [String],
      default: ['cat_trekking', 'cat_abandoned', 'cat_historic'],
    },
    preferredDifficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium',
    },
    searchRadius: {
      type: Number,
      default: 60,
      min: 10,
      max: 200,
    },
    currentLocation: {
      lat: { type: Number, default: 12.974 },
      lng: { type: Number, default: 77.601 },
    },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      trim: true,
      lowercase: true,
    },
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      trim: true,
      lowercase: true,
    },
    passwordHash: {
      type: String,
      select: false,
    },
    googleId: {
      type: String,
      unique: true,
      sparse: true,
    },
    authProvider: {
      type: String,
      enum: ['local', 'google', 'both'],
      default: 'local',
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    role: {
      type: String,
      enum: ['Explorer', 'Pathfinder', 'Admin'],
      default: 'Explorer',
    },
    avatar: {
      type: String,
      default: '',
    },
    bio: {
      type: String,
      default: '',
      maxlength: [400, 'Bio cannot exceed 400 characters'],
    },
    theme: {
      type: String,
      enum: ['dark', 'light'],
      default: 'light',
    },
    preferences: {
      type: preferencesSchema,
      default: () => ({}),
    },
    savedLocations: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Location',
      },
    ],
  },
  {
    timestamps: true,
  }
);

// Virtual for joinedDate display string
userSchema.virtual('joinedDate').get(function () {
  if (!this.createdAt) return null;
  return this.createdAt.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });
});

// Ensure virtuals are included and sensitive fields stripped in JSON
userSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc, ret) => {
    delete ret.passwordHash;
    delete ret.__v;
    return ret;
  },
});
userSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('User', userSchema);
