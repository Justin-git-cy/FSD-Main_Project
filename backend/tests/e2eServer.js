/**
 * Standalone deterministic E2E test server backed by MongoMemoryServer
 * serving the compiled Vite `build/` bundle on port 5055.
 */
process.env.NODE_ENV = 'test';
process.env.SERVE_CLIENT_BUILD = 'true';
process.env.JWT_SECRET = 'e2e-test-jwt-secret-key-at-least-32-chars';
process.env.CLIENT_URL = 'http://localhost:5055';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const { User, Category, Location, Review } = require('../src/models');
const { BANGALORE_TRAIL_META, BANGALORE_TRAIL_GEOMETRY } = require('../src/seeds/trailMetaCatalog');

const PORT = Number(process.env.E2E_PORT) || 5055;

async function start() {
  const mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  const [trekCat, ruinsCat, histCat] = await Category.insertMany([
    { name: 'Trekking & Hills', slug: 'trekking', icon: 'Mountain' },
    { name: 'Abandoned & Ruins', slug: 'abandoned', icon: 'EyeOff' },
    { name: 'Historic Sights', slug: 'historic', icon: 'History' },
  ]);

  const passwordHash = await bcrypt.hash('Password123!', 10);
  const [pathfinder] = await User.insertMany([
    {
      username: 'rohan_trekker',
      fullName: 'Rohan Sharma',
      email: 'rohan@viewpoint.com',
      passwordHash,
      role: 'Pathfinder',
      avatar: 'https://api.dicebear.com/7.x/adventurer/svg?seed=rohan',
    },
    {
      username: 'neha_explores',
      fullName: 'Neha Reddy',
      email: 'neha@viewpoint.com',
      passwordHash,
      role: 'Explorer',
      avatar: 'https://api.dicebear.com/7.x/adventurer/svg?seed=neha',
    },
  ]);

  await Location.insertMany([
    {
      name: 'Savandurga Monolith Trek',
      description: 'One of the largest monolith hills in Asia, rising 1226m west of Bangalore.',
      category: trekCat._id,
      difficulty: 'hard',
      lat: 12.9157,
      lng: 77.2936,
      geo: { type: 'Point', coordinates: [77.2936, 12.9157] },
      verificationStatus: 'verified',
      rating: 4.8,
      reviewCount: 2,
      upvotes: 89,
      images: ['https://images.unsplash.com/photo-1609137144814-7e3e4a9ba140?auto=format&fit=crop&w=800&q=80'],
      seasonalSuitability: { summer: 0.4, monsoon: 0.1, winter: 1.0 },
      bestSeason: 'Winter',
      weatherWarnings: {
        rainy: 'DANGEROUS: The steep granite surface becomes extremely slick and slippery.',
      },
      trailMeta: BANGALORE_TRAIL_META['Savandurga Monolith Trek'],
      trailGeometry: BANGALORE_TRAIL_GEOMETRY['Savandurga Monolith Trek'],
      createdBy: pathfinder._id,
    },
    {
      name: 'Turahalli Forest Bouldering',
      description: 'Surviving forest pocket and granite boulders at the southern edge.',
      category: trekCat._id,
      difficulty: 'easy',
      lat: 12.8732,
      lng: 77.5342,
      geo: { type: 'Point', coordinates: [77.5342, 12.8732] },
      verificationStatus: 'verified',
      rating: 4.4,
      reviewCount: 1,
      upvotes: 92,
      images: ['https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?auto=format&fit=crop&w=800&q=80'],
      seasonalSuitability: { summer: 0.7, monsoon: 0.8, winter: 1.0 },
      bestSeason: 'Winter',
      trailMeta: BANGALORE_TRAIL_META['Turahalli Forest Bouldering'],
      trailGeometry: BANGALORE_TRAIL_GEOMETRY['Turahalli Forest Bouldering'],
      createdBy: pathfinder._id,
    },
    {
      name: 'Abandoned Clay Factory Ruins',
      description: 'Crumbling red-brick chimneys and clay kilns from the late 70s.',
      category: ruinsCat._id,
      difficulty: 'medium',
      lat: 12.9912,
      lng: 77.7121,
      geo: { type: 'Point', coordinates: [77.7121, 12.9912] },
      verificationStatus: 'verified',
      rating: 4.2,
      reviewCount: 1,
      upvotes: 54,
      images: ['https://images.unsplash.com/photo-1578328819058-b69f3a3b0f6b?auto=format&fit=crop&w=800&q=80'],
      seasonalSuitability: { summer: 0.8, monsoon: 0.6, winter: 0.9 },
      bestSeason: 'Winter',
      createdBy: pathfinder._id,
    },
    {
      name: 'Devanahalli Mud Fort Ruins',
      description: '16th-century stone and mud fortress walls north of Bangalore.',
      category: histCat._id,
      difficulty: 'easy',
      lat: 13.2483,
      lng: 77.7128,
      geo: { type: 'Point', coordinates: [77.7128, 13.2483] },
      verificationStatus: 'verified',
      rating: 4.5,
      reviewCount: 1,
      upvotes: 114,
      images: ['https://images.unsplash.com/photo-1599849594747-479322141980?auto=format&fit=crop&w=800&q=80'],
      seasonalSuitability: { summer: 0.7, monsoon: 0.8, winter: 1.0 },
      bestSeason: 'Winter',
      trailMeta: BANGALORE_TRAIL_META['Devanahalli Mud Fort Ruins'],
      createdBy: pathfinder._id,
    },
  ]);

  await Location.syncIndexes();

  const server = app.listen(PORT, () => {
    console.log(`E2E server listening on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await mongoose.connection.close();
      await mongoServer.stop();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to boot E2E server:', err);
  process.exit(1);
});
