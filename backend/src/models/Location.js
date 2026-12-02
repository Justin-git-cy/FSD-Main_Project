const mongoose = require('mongoose');

const locationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Location name is required'],
      trim: true,
      maxlength: [120, 'Location name cannot exceed 120 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Category is required'],
    },
    difficulty: {
      type: String,
      enum: ['easy', 'medium', 'hard'],
      default: 'medium',
    },
    lat: {
      type: Number,
      required: [true, 'Latitude is required'],
      min: -90,
      max: 90,
    },
    lng: {
      type: Number,
      required: [true, 'Longitude is required'],
      min: -180,
      max: 180,
    },
    geo: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [lng, lat]
        default: undefined,
      },
    },
    rating: {
      type: Number,
      default: null,
      min: 0,
      max: 5,
    },
    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending',
    },
    upvotes: {
      type: Number,
      default: 0,
      min: 0,
    },
    upvotedBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    images: {
      type: [String],
      default: [],
    },
    seasonalSuitability: {
      summer: { type: Number, default: 0.5, min: 0, max: 1 },
      monsoon: { type: Number, default: 0.5, min: 0, max: 1 },
      winter: { type: Number, default: 0.5, min: 0, max: 1 },
    },
    bestSeason: {
      type: String,
      enum: ['Summer', 'Monsoon', 'Winter'],
      default: 'Winter',
    },
    weatherWarnings: {
      type: Map,
      of: String,
      default: {},
    },
    trailMeta: {
      distanceKm: { type: Number, min: 0, max: 100 },
      elevationGainM: { type: Number, min: 0, max: 5000 },
      durationHours: { type: Number, min: 0.25, max: 48 },
      trailType: {
        type: String,
        enum: ['out-and-back', 'loop', 'point-to-point', 'site-visit'],
        default: 'out-and-back',
      },
      permitRequired: {
        type: String,
        enum: ['none', 'aranya-vihara', 'asi-ticket', 'local-forest-checkpost'],
        default: 'none',
      },
      permitUrl: { type: String, trim: true, default: '' },
      entryTimings: { type: String, trim: true, maxlength: 120, default: '' },
      parkingAvailable: { type: Boolean, default: true },
      waterSource: { type: Boolean, default: false },
    },
    trailGeometry: {
      type: {
        type: String,
        enum: ['LineString'],
        default: undefined,
      },
      coordinates: {
        type: [[Number]], // [[lng, lat], ...]
        default: undefined,
      },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Creator is required'],
    },
  },
  {
    timestamps: true,
  }
);

// Keep GeoJSON Point synchronized with lat/lng before validation & indexing
locationSchema.pre('validate', function syncGeoPoint(next) {
  if (Number.isFinite(this.lat) && Number.isFinite(this.lng)) {
    this.geo = {
      type: 'Point',
      coordinates: [this.lng, this.lat],
    };
  }
  next();
});

// Index for geo queries, filtering, and text search
locationSchema.index({ geo: '2dsphere' });
locationSchema.index({ lat: 1, lng: 1 });
locationSchema.index({ verificationStatus: 1, upvotes: -1 });
locationSchema.index({ name: 'text', description: 'text' });

locationSchema.set('toJSON', { virtuals: true });
locationSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Location', locationSchema);
