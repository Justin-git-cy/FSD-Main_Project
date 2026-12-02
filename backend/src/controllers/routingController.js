const config = require('../config');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const { calculateDistance } = require('../utils/scoring');

const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const routeCache = new Map();

const setCachedRoute = (key, value) => {
  if (routeCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = routeCache.keys().next().value;
    if (oldestKey) routeCache.delete(oldestKey);
  }
  routeCache.set(key, { data: value, cachedAt: Date.now() });
};

const getCachedRoute = (key) => {
  const entry = routeCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > CACHE_TTL_MS) {
    routeCache.delete(key);
    return null;
  }
  // Refresh LRU order
  routeCache.delete(key);
  routeCache.set(key, entry);
  return entry.data;
};

const formatOsrmStep = (step) => {
  const type = step.maneuver?.type || 'continue';
  const mod = step.maneuver?.modifier ? ` ${step.maneuver.modifier}` : '';
  const road = step.name ? ` onto ${step.name}` : '';
  if (type === 'arrive') return 'Arrive at destination';
  if (type === 'depart') return `Head${mod}${road ? road.replace(' onto ', ' on ') : ''}`;
  const label = `${type}${mod}`.replace(/^turn /, 'Turn ').replace(/^new name/, 'Continue');
  return `${label.charAt(0).toUpperCase()}${label.slice(1)}${road}`;
};

const fetchFromOpenRouteService = async (from, to, apiKey) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch('https://api.openrouteservice.org/v2/directions/driving-car/geojson', {
      method: 'POST',
      headers: {
        Authorization: apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        coordinates: [
          [from.lng, from.lat],
          [to.lng, to.lat],
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`ORS HTTP ${res.status}`);
    const data = await res.json();
    const feature = data?.features?.[0];
    const rawCoords = feature?.geometry?.coordinates;
    const summary = feature?.properties?.summary;
    if (!Array.isArray(rawCoords) || rawCoords.length < 2) {
      throw new Error('Invalid ORS geometry');
    }

    const rawSteps = feature?.properties?.segments?.[0]?.steps || [];
    return {
      coords: rawCoords.map(([lng, lat]) => [lat, lng]),
      distanceKm: Math.round(((summary?.distance || 0) / 1000) * 10) / 10,
      durationMin: Math.max(1, Math.round((summary?.duration || 0) / 60)),
      steps: rawSteps.map((s) => ({
        instruction: s.instruction || 'Continue',
        distanceKm: Math.round(((s.distance || 0) / 1000) * 10) / 10,
      })),
      provider: 'openrouteservice',
      isFallback: false,
    };
  } finally {
    clearTimeout(timeout);
  }
};

const fetchFromOsrm = async (from, to) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${from.lng},${from.lat};${to.lng},${to.lat}` +
      `?overview=full&geometries=geojson&steps=true`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) throw new Error('No OSRM route');

    return {
      coords: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
      distanceKm: Math.round((route.distance / 1000) * 10) / 10,
      durationMin: Math.max(1, Math.round(route.duration / 60)),
      steps: (route.legs?.[0]?.steps || [])
        .filter((s) => s.distance > 20 || s.maneuver?.type === 'arrive')
        .map((s) => ({
          instruction: formatOsrmStep(s),
          distanceKm: Math.round((s.distance / 1000) * 10) / 10,
        })),
      provider: 'osrm',
      isFallback: false,
    };
  } finally {
    clearTimeout(timeout);
  }
};

// @desc    Get cached road driving route with ORS primary, OSRM secondary, Haversine fallback
// @route   GET /api/routing?fromLat=...&fromLng=...&toLat=...&toLng=...
exports.getRoadRoute = asyncHandler(async (req, res) => {
  const fromLat = Number(req.query.fromLat);
  const fromLng = Number(req.query.fromLng);
  const toLat = Number(req.query.toLat);
  const toLng = Number(req.query.toLng);

  if (
    !Number.isFinite(fromLat) || fromLat < -90 || fromLat > 90 ||
    !Number.isFinite(fromLng) || fromLng < -180 || fromLng > 180 ||
    !Number.isFinite(toLat) || toLat < -90 || toLat > 90 ||
    !Number.isFinite(toLng) || toLng < -180 || toLng > 180
  ) {
    throw new ApiError(400, 'Valid fromLat, fromLng, toLat, and toLng query parameters are required');
  }

  const cacheKey = `${fromLat.toFixed(4)},${fromLng.toFixed(4)}->${toLat.toFixed(4)},${toLng.toFixed(4)}`;
  const cached = getCachedRoute(cacheKey);
  if (cached) {
    return res.status(200).json(new ApiResponse(200, { ...cached, cached: true }, 'Route fetched (cached)'));
  }

  const from = { lat: fromLat, lng: fromLng };
  const to = { lat: toLat, lng: toLng };

  if (config.orsApiKey) {
    try {
      const orsRoute = await fetchFromOpenRouteService(from, to, config.orsApiKey);
      setCachedRoute(cacheKey, orsRoute);
      return res.status(200).json(new ApiResponse(200, orsRoute, 'Route fetched via OpenRouteService'));
    } catch {
      // Fall through to OSRM
    }
  }

  try {
    const osrmRoute = await fetchFromOsrm(from, to);
    setCachedRoute(cacheKey, osrmRoute);
    return res.status(200).json(new ApiResponse(200, osrmRoute, 'Route fetched via OSRM'));
  } catch {
    const straightKm = Math.round(calculateDistance(from.lat, from.lng, to.lat, to.lng) * 10) / 10;
    const fallback = {
      coords: [
        [from.lat, from.lng],
        [to.lat, to.lng],
      ],
      distanceKm: straightKm,
      durationMin: Math.max(5, Math.round((straightKm / 35) * 60)),
      steps: [],
      provider: 'haversine-fallback',
      isFallback: true,
    };
    return res.status(200).json(new ApiResponse(200, fallback, 'Estimated straight-line route'));
  }
});
