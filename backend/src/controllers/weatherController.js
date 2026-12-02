const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/ApiResponse');

// 15-minute in-memory cache keyed by rounded coordinates
const weatherCache = new Map();
const CACHE_TTL_MS = 15 * 60 * 1000;

const getCurrentBangaloreSeason = () => {
  const month = new Date().getMonth() + 1; // 1-12
  if (month >= 3 && month <= 5) return 'summer';
  if (month >= 6 && month <= 10) return 'monsoon';
  return 'winter';
};

// Map WMO weather codes from Open-Meteo to ViewPoint sky categories
const mapWmoCodeToSky = (code) => {
  if (code === 0 || code === 1) return 'sunny';
  if (code === 2 || code === 3) return 'overcast';
  if (code === 45 || code === 48) return 'misty';
  if (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    (code >= 95 && code <= 99)
  ) {
    return 'rainy';
  }
  return 'overcast';
};

const buildFallbackForecast = (season) => {
  const baseMax = season === 'summer' ? 33 : season === 'monsoon' ? 25 : 26;
  const baseMin = season === 'summer' ? 21 : season === 'monsoon' ? 19 : 16;
  const baseRain = season === 'monsoon' ? 65 : season === 'summer' ? 15 : 10;
  const baseSky = season === 'monsoon' ? 'rainy' : 'sunny';

  return [0, 1, 2].map((offset) => {
    const dt = new Date(Date.now() + offset * 86400000);
    return {
      date: dt.toISOString().slice(0, 10),
      sky: offset === 1 && season === 'monsoon' ? 'overcast' : baseSky,
      tempMax: baseMax + (offset % 2),
      tempMin: baseMin,
      rainProb: Math.min(95, baseRain + offset * 5),
      windMaxKmh: 12 + offset * 2,
    };
  });
};

// @desc    Get live current weather + 3-day outlook for Bangalore or specific coordinates
// @route   GET /api/weather?lat=12.9716&lng=77.5946&forecast=1
exports.getLiveWeather = asyncHandler(async (req, res) => {
  const lat = Number.isFinite(Number(req.query.lat)) ? Number(req.query.lat) : 12.9716;
  const lng = Number.isFinite(Number(req.query.lng)) ? Number(req.query.lng) : 77.5946;
  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;

  const cached = weatherCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return res
      .status(200)
      .json(new ApiResponse(200, cached.data, 'Live weather fetched (cached)'));
  }

  const season = getCurrentBangaloreSeason();
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
      '&current=temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max' +
      '&forecast_days=3&timezone=Asia%2FKolkata';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`Open-Meteo HTTP ${response.status}`);
    }

    const json = await response.json();
    const current = json.current || {};
    const daily = json.daily || {};
    const temp = Math.round(current.temperature_2m ?? 24);
    const sky = mapWmoCodeToSky(current.weather_code ?? 0);

    const times = Array.isArray(daily.time) ? daily.time : [];
    const forecast = times.slice(0, 3).map((dateStr, idx) => ({
      date: dateStr,
      sky: mapWmoCodeToSky(daily.weather_code?.[idx] ?? 0),
      tempMax: Math.round(daily.temperature_2m_max?.[idx] ?? temp + 2),
      tempMin: Math.round(daily.temperature_2m_min?.[idx] ?? temp - 6),
      rainProb: Math.round(daily.precipitation_probability_max?.[idx] ?? 0),
      windMaxKmh: Math.round(daily.wind_speed_10m_max?.[idx] ?? 10),
    }));

    const payload = {
      season,
      weather: sky,
      temperature: `${temp}°C`,
      humidity: current.relative_humidity_2m ?? null,
      windKmh: current.wind_speed_10m ?? null,
      forecast: forecast.length > 0 ? forecast : buildFallbackForecast(season),
      source: 'open-meteo',
      live: true,
      updatedAt: new Date().toISOString(),
    };

    weatherCache.set(cacheKey, { data: payload, fetchedAt: Date.now() });
    return res.status(200).json(new ApiResponse(200, payload, 'Live weather fetched'));
  } catch {
    const fallback = {
      season,
      weather: 'sunny',
      temperature: season === 'summer' ? '31°C' : season === 'monsoon' ? '23°C' : '24°C',
      humidity: season === 'monsoon' ? 82 : 54,
      windKmh: 12,
      forecast: buildFallbackForecast(season),
      source: 'seasonal-default',
      live: false,
      updatedAt: new Date().toISOString(),
    };
    return res.status(200).json(new ApiResponse(200, fallback, 'Seasonal weather defaults'));
  }
});
