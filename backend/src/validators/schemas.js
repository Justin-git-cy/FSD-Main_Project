const { z } = require('zod');

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

const safeHttpsUrl = z
  .string()
  .trim()
  .max(1000, 'URL is too long')
  .refine(
    (val) => {
      if (!val) return false;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'URL must be a valid https:// address' }
  );

const optionalAvatarUrl = z
  .string()
  .trim()
  .max(1000)
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Avatar must be a valid https:// URL' }
  );

// ─── Auth Schemas ────────────────────────────────────────────

const registerSchema = {
  body: z.object({
    fullName: z.string().trim().min(1, 'Full name is required').max(100),
    username: z.string().trim().max(32).optional(),
    email: z.string().trim().email('A valid email address is required').max(180),
    password: z.string().min(8, 'Password must be at least 8 characters long').max(128),
  }),
};

const loginSchema = {
  body: z
    .object({
      identifier: z.string().trim().optional(),
      email: z.string().trim().optional(),
      username: z.string().trim().optional(),
      password: z.string().min(1, 'Password is required').max(128),
    })
    .refine((d) => Boolean(d.identifier || d.email || d.username), {
      message: 'Email or username is required',
    }),
};

const googleAuthSchema = {
  body: z.object({
    credential: z.string().trim().min(10, 'Google ID token credential is required'),
  }),
};

// ─── User Schemas ────────────────────────────────────────────

const updateProfileSchema = {
  body: z
    .object({
      fullName: z.string().trim().min(1, 'Full name cannot be empty').max(100).optional(),
      avatar: optionalAvatarUrl.optional(),
      bio: z.string().trim().max(400, 'Bio cannot exceed 400 characters').optional(),
      theme: z.enum(['light', 'dark']).optional(),
    })
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'At least one profile field is required',
    }),
};

const preferencesObjectSchema = z.object({
  preferredCategories: z.array(z.string().trim().max(64)).max(20).optional(),
  preferredDifficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  searchRadius: z.coerce.number().min(5).max(300).optional(),
  currentLocation: z
    .object({
      lat: z.coerce.number().min(-90).max(90),
      lng: z.coerce.number().min(-180).max(180),
    })
    .optional(),
});

const updatePreferencesSchema = {
  body: preferencesObjectSchema,
};

// ─── Location Schemas ────────────────────────────────────────

const seasonalSuitabilitySchema = z.object({
  summer: z.coerce.number().min(0).max(1).default(0.5),
  monsoon: z.coerce.number().min(0).max(1).default(0.5),
  winter: z.coerce.number().min(0).max(1).default(0.8),
});

const weatherWarningsSchema = z
  .object({
    sunny: z.string().trim().max(400).optional(),
    rainy: z.string().trim().max(400).optional(),
    overcast: z.string().trim().max(400).optional(),
    misty: z.string().trim().max(400).optional(),
  })
  .optional();

const trailMetaSchema = z
  .object({
    distanceKm: z.coerce.number().min(0).max(100).optional(),
    elevationGainM: z.coerce.number().min(0).max(5000).optional(),
    durationHours: z.coerce.number().min(0.25).max(48).optional(),
    trailType: z
      .enum(['out-and-back', 'loop', 'point-to-point', 'site-visit'])
      .optional(),
    permitRequired: z
      .enum(['none', 'aranya-vihara', 'asi-ticket', 'local-forest-checkpost'])
      .optional(),
    permitUrl: optionalAvatarUrl.optional(),
    entryTimings: z.string().trim().max(120).optional(),
    parkingAvailable: z.boolean().optional(),
    waterSource: z.boolean().optional(),
  })
  .optional();

const trailGeometrySchema = z
  .object({
    type: z.literal('LineString'),
    coordinates: z
      .array(
        z.tuple([
          z.coerce.number().min(-180).max(180),
          z.coerce.number().min(-90).max(90),
        ])
      )
      .min(2, 'Trail path requires at least 2 coordinates')
      .max(2000, 'Trail path cannot exceed 2000 points'),
  })
  .optional()
  .nullable();

const createLocationSchema = {
  body: z.object({
    name: z.string().trim().min(1, 'Location name is required').max(120),
    description: z.string().trim().min(1, 'Description is required').max(2000),
    category: z.string().trim().max(64).optional(),
    categoryId: z.string().trim().max(64).optional(),
    difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
    lat: z.coerce.number().min(-90, 'Valid latitude is required').max(90),
    lng: z.coerce.number().min(-180, 'Valid longitude is required').max(180),
    images: z.array(safeHttpsUrl).max(10).optional(),
    bestSeason: z.enum(['Summer', 'Monsoon', 'Winter']).default('Winter'),
    seasonalSuitability: seasonalSuitabilitySchema.optional(),
    weatherWarnings: weatherWarningsSchema,
    trailMeta: trailMetaSchema,
    trailGeometry: trailGeometrySchema,
  }),
};

const updateLocationSchema = {
  body: z
    .object({
      name: z.string().trim().min(1).max(120).optional(),
      description: z.string().trim().min(1).max(2000).optional(),
      difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
      lat: z.coerce.number().min(-90).max(90).optional(),
      lng: z.coerce.number().min(-180).max(180).optional(),
      images: z.array(safeHttpsUrl).max(10).optional(),
      bestSeason: z.enum(['Summer', 'Monsoon', 'Winter']).optional(),
      seasonalSuitability: seasonalSuitabilitySchema.optional(),
      weatherWarnings: weatherWarningsSchema,
      trailMeta: trailMetaSchema,
      trailGeometry: trailGeometrySchema,
    })
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'No valid update fields supplied',
    }),
};

const verifyLocationSchema = {
  body: z.object({
    status: z.enum(['verified', 'rejected']).default('verified'),
  }),
};

const recommendationsSchema = {
  body: z.object({
    preferences: preferencesObjectSchema.extend({
      currentLocation: z.object({
        lat: z.coerce.number().min(-90).max(90),
        lng: z.coerce.number().min(-180).max(180),
      }),
    }),
    weather: z.object({
      season: z.enum(['summer', 'monsoon', 'winter']),
      weather: z.enum(['sunny', 'rainy', 'overcast', 'misty']),
    }),
  }),
};

// ─── Review Schemas ──────────────────────────────────────────

const createReviewSchema = {
  body: z.object({
    location: z.string().trim().regex(objectIdRegex, 'Invalid location ID'),
    rating: z.coerce.number().int().min(1).max(5),
    comment: z.string().trim().min(1, 'Comment is required').max(1500),
  }),
};

module.exports = {
  safeHttpsUrl,
  registerSchema,
  loginSchema,
  googleAuthSchema,
  updateProfileSchema,
  updatePreferencesSchema,
  createLocationSchema,
  updateLocationSchema,
  verifyLocationSchema,
  recommendationsSchema,
  createReviewSchema,
};
