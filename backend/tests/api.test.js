process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-suite-jwt-secret-key-at-least-32-chars';

jest.setTimeout(30000);

const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const { User, Category, Location, Review } = require('../src/models');

let mongoServer;
let trekCat;
let ruinsCat;
let pathfinderAgent;
let explorerAgent;
let explorer2Agent;
let savandurgaId;
let nearbyRuinsId;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    Location.deleteMany({}),
    Review.deleteMany({}),
  ]);

  [trekCat, ruinsCat] = await Category.insertMany([
    { name: 'Trekking & Hills', slug: 'trekking', icon: 'Mountain' },
    { name: 'Abandoned & Ruins', slug: 'abandoned', icon: 'EyeOff' },
  ]);

  const passwordHash = await bcrypt.hash('Password123!', 10);
  const [pathfinder] = await User.insertMany([
    {
      username: 'pathfinder_test',
      fullName: 'Pathfinder Test',
      email: 'pathfinder@test.local',
      passwordHash,
      role: 'Pathfinder',
    },
    {
      username: 'explorer_two',
      fullName: 'Explorer Two',
      email: 'explorer2@test.local',
      passwordHash,
      role: 'Explorer',
    },
  ]);

  const [savandurga, ruins] = await Location.insertMany([
    {
      name: 'Savandurga Monolith Trek',
      description: 'Granite monolith west of Bangalore.',
      category: trekCat._id,
      difficulty: 'hard',
      lat: 12.9157,
      lng: 77.2936,
      geo: { type: 'Point', coordinates: [77.2936, 12.9157] },
      verificationStatus: 'verified',
      rating: null,
      reviewCount: 0,
      upvotes: 0,
      upvotedBy: [],
      images: ['https://images.unsplash.com/photo-1609137144814-7e3e4a9ba140?auto=format&fit=crop&w=800&q=80'],
      seasonalSuitability: { summer: 0.4, monsoon: 0.1, winter: 1.0 },
      bestSeason: 'Winter',
      weatherWarnings: { rainy: 'DANGEROUS: Granite gets slick.' },
      trailMeta: {
        distanceKm: 4.5,
        elevationGainM: 420,
        durationHours: 3.5,
        permitRequired: 'aranya-vihara',
        permitUrl: 'https://aranyavihara.karnataka.gov.in/',
      },
      createdBy: pathfinder._id,
    },
    {
      name: 'Kaggalipura Brick Kiln Ruins',
      description: 'Abandoned brick kilns south of Bangalore.',
      category: ruinsCat._id,
      difficulty: 'easy',
      lat: 12.8021,
      lng: 77.5198,
      geo: { type: 'Point', coordinates: [77.5198, 12.8021] },
      verificationStatus: 'verified',
      rating: null,
      reviewCount: 0,
      upvotes: 0,
      upvotedBy: [],
      images: ['https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=800&q=80'],
      seasonalSuitability: { summer: 0.8, monsoon: 0.4, winter: 0.9 },
      bestSeason: 'Winter',
      createdBy: pathfinder._id,
    },
  ]);

  await Location.syncIndexes();
  savandurgaId = savandurga._id.toString();
  nearbyRuinsId = ruins._id.toString();

  pathfinderAgent = request.agent(app);
  await pathfinderAgent.post('/api/auth/login').send({
    identifier: 'pathfinder@test.local',
    password: 'Password123!',
  });

  explorer2Agent = request.agent(app);
  await explorer2Agent.post('/api/auth/login').send({
    identifier: 'explorer2@test.local',
    password: 'Password123!',
  });

  explorerAgent = request.agent(app);
}, 30000);

afterAll(async () => {
  await mongoose.connection.close();
  if (mongoServer) await mongoServer.stop();
});

describe('ViewPoint Backend Security, Auth & Geospatial Suite', () => {
  test('GET /api/health returns connected status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.database).toBe('connected');
  });

  test('Pure httpOnly cookie auth lifecycle & CSRF origin blocking', async () => {
    const regRes = await explorerAgent.post('/api/auth/register').send({
      fullName: 'Asha Trekker',
      email: 'asha@test.local',
      password: 'StrongPassword123!',
    });

    expect(regRes.status).toBe(201);
    // Raw JWT must NOT be leaked in response JSON body
    expect(regRes.body.data.token).toBeUndefined();
    expect(regRes.headers['set-cookie']?.join(';')).toContain('vp_token=');
    expect(regRes.headers['set-cookie']?.join(';')).toContain('HttpOnly');

    const meRes = await explorerAgent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('asha@test.local');

    // Cross-site Origin on state-changing request must be blocked with 403
    const csrfRes = await explorerAgent
      .post('/api/locations')
      .set('Origin', 'https://evil-attacker.example')
      .send({ name: 'Evil Spot' });
    expect(csrfRes.status).toBe(403);

    // Sign out clears cookie and /auth/me returns 401
    const logoutRes = await explorerAgent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);
    const afterLogout = await explorerAgent.get('/api/auth/me');
    expect(afterLogout.status).toBe(401);

    // Re-authenticate explorerAgent for subsequent tests
    await explorerAgent.post('/api/auth/login').send({
      identifier: 'asha@test.local',
      password: 'StrongPassword123!',
    });
  });

  test('Zod validation rejects unsafe javascript: image URLs and malformed payloads', async () => {
    const badRes = await explorerAgent.post('/api/locations').send({
      name: 'XSS Spot',
      description: 'Attempt unsafe image scheme',
      lat: 12.95,
      lng: 77.55,
      images: ['javascript:alert(1)'],
    });
    expect(badRes.status).toBe(400);
    expect(badRes.body.message).toMatch(/https:\/\//i);
  });

  test('RBAC: Explorer submission starts pending/unrated and requires Pathfinder to verify', async () => {
    const createRes = await explorerAgent.post('/api/locations').send({
      name: 'Turahalli Secret Trail',
      description: 'Quiet ridge walk near southern edge.',
      category: trekCat._id.toString(),
      difficulty: 'easy',
      lat: 12.8732,
      lng: 77.5342,
      images: ['https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?auto=format&fit=crop&w=800&q=80'],
      trailMeta: { distanceKm: 3.2, permitRequired: 'local-forest-checkpost' },
    });

    expect(createRes.status).toBe(201);
    const newId = createRes.body.data._id;
    expect(createRes.body.data.verificationStatus).toBe('pending');
    expect(createRes.body.data.rating).toBeNull();
    expect(createRes.body.data.trailMeta.permitRequired).toBe('local-forest-checkpost');

    const forbiddenVerify = await explorerAgent
      .patch(`/api/locations/${newId}/verify`)
      .send({ status: 'verified' });
    expect(forbiddenVerify.status).toBe(403);

    const okVerify = await pathfinderAgent
      .patch(`/api/locations/${newId}/verify`)
      .send({ status: 'verified' });
    expect(okVerify.status).toBe(200);
    expect(okVerify.body.data.verificationStatus).toBe('verified');
  });

  test('Atomic upvote concurrency stays consistent and omits raw upvotedBy list', async () => {
    // 15 rapid concurrent upvote toggles across multiple authenticated users
    const calls = [
      ...Array.from({ length: 5 }, () => pathfinderAgent.patch(`/api/locations/${savandurgaId}/upvote`)),
      ...Array.from({ length: 5 }, () => explorerAgent.patch(`/api/locations/${savandurgaId}/upvote`)),
      ...Array.from({ length: 5 }, () => explorer2Agent.patch(`/api/locations/${savandurgaId}/upvote`)),
    ];
    const results = await Promise.all(calls);
    results.forEach((r) => {
      expect(r.status).toBe(200);
      expect(r.body.data.upvotedBy).toBeUndefined();
    });

    const doc = await Location.findById(savandurgaId);
    // 5 odd toggles per user -> all 3 users remain upvoted => 3 === doc.upvotedBy.length
    expect(doc.upvotes).toBe(doc.upvotedBy.length);
    expect(doc.upvotes).toBe(3);
  });

  test('Review CRUD aggregates average rating and resets to null when last review is deleted', async () => {
    const rev1 = await explorerAgent.post('/api/reviews').send({
      location: savandurgaId,
      rating: 5,
      comment: 'Awesome winter granite climb.',
    });
    expect(rev1.status).toBe(201);

    const rev2 = await pathfinderAgent.post('/api/reviews').send({
      location: savandurgaId,
      rating: 4,
      comment: 'Steep finish near summit.',
    });
    expect(rev2.status).toBe(201);

    let locRes = await request(app).get(`/api/locations/${savandurgaId}`);
    expect(locRes.body.data.rating).toBe(4.5);
    expect(locRes.body.data.reviewCount).toBe(2);

    await explorerAgent.delete(`/api/reviews/${rev1.body.data._id}`);
    await pathfinderAgent.delete(`/api/reviews/${rev2.body.data._id}`);

    locRes = await request(app).get(`/api/locations/${savandurgaId}`);
    expect(locRes.body.data.rating).toBeNull();
    expect(locRes.body.data.reviewCount).toBe(0);
  });

  test('2dsphere $geoNear /nearby query and pagination metadata work cleanly', async () => {
    const pageRes = await request(app).get('/api/locations?page=1&limit=1');
    expect(pageRes.status).toBe(200);
    expect(pageRes.body.data).toHaveLength(1);
    expect(pageRes.body.meta.total).toBeGreaterThanOrEqual(2);
    expect(pageRes.body.meta.hasMore).toBe(true);

    const nearbyRes = await request(app).get(`/api/locations/${savandurgaId}/nearby?maxKm=100&limit=3`);
    expect(nearbyRes.status).toBe(200);
    expect(nearbyRes.body.data.length).toBeGreaterThanOrEqual(1);
    const ids = nearbyRes.body.data.map((d) => d._id);
    expect(ids).not.toContain(savandurgaId);
    expect(ids).toContain(nearbyRuinsId);
    expect(typeof nearbyRes.body.data[0].distanceKm).toBe('number');
  });

  test('GET /api/routing and GET /api/weather return valid fallback-resilient contracts', async () => {
    const weatherRes = await request(app).get('/api/weather?lat=12.9157&lng=77.2936&forecast=1');
    expect(weatherRes.status).toBe(200);
    expect(weatherRes.body.data.season).toBeDefined();
    expect(Array.isArray(weatherRes.body.data.forecast)).toBe(true);
    expect(weatherRes.body.data.forecast.length).toBe(3);

    const routeRes = await request(app).get(
      '/api/routing?fromLat=12.974&fromLng=77.601&toLat=12.9157&toLng=77.2936'
    );
    expect(routeRes.status).toBe(200);
    expect(Array.isArray(routeRes.body.data.coords)).toBe(true);
    expect(routeRes.body.data.coords.length).toBeGreaterThanOrEqual(2);
    expect(routeRes.body.data.distanceKm).toBeGreaterThan(0);
  });
});
