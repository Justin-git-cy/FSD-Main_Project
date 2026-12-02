require('dotenv').config();
const { z } = require('zod');

const DEV_JWT_FALLBACK = 'viewpoint-dev-secret-change-in-production';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z.string().trim().optional(),
  JWT_SECRET: z.string().trim().optional(),
  JWT_EXPIRES_IN: z.string().trim().default('7d'),
  GOOGLE_CLIENT_ID: z.string().trim().default(''),
  CLIENT_URL: z.string().trim().default('http://localhost:3000'),
  CROSS_SITE_COOKIES: z.string().trim().optional(),
  ORS_API_KEY: z.string().trim().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().trim().default(''),
  CLOUDINARY_API_KEY: z.string().trim().default(''),
  CLOUDINARY_API_SECRET: z.string().trim().default(''),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid backend environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const env = parsed.data;
const isProd = env.NODE_ENV === 'production';

if (isProd) {
  if (!env.MONGODB_URI) {
    console.error('FATAL: MONGODB_URI must be set in production.');
    process.exit(1);
  }
  if (
    !env.JWT_SECRET ||
    env.JWT_SECRET === DEV_JWT_FALLBACK ||
    env.JWT_SECRET === 'replace-with-a-strong-random-secret-key' ||
    env.JWT_SECRET.length < 32
  ) {
    console.error('FATAL: JWT_SECRET must be at least 32 characters and non-default in production.');
    process.exit(1);
  }
}

const clientUrls = env.CLIENT_URL.split(',')
  .map((url) => url.trim())
  .filter(Boolean);

module.exports = {
  port: env.PORT,
  mongoUri: env.MONGODB_URI || 'mongodb://localhost:27017/viewpoint',
  nodeEnv: env.NODE_ENV,
  jwtSecret: env.JWT_SECRET || DEV_JWT_FALLBACK,
  jwtExpiresIn: env.JWT_EXPIRES_IN,
  googleClientId: env.GOOGLE_CLIENT_ID,
  clientUrls,
  crossSiteCookies: env.CROSS_SITE_COOKIES === 'true',
  orsApiKey: env.ORS_API_KEY,
  cloudinary: {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
  },
};
