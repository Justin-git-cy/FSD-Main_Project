import { apiRequest } from './api';

const DEFAULT_FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=800&q=80';

const KEYS = {
  WEATHER: 'viewpoint_weather',
  PREFERENCES: 'viewpoint_user_preferences',
};

const DEFAULT_WEATHER = {
  season: 'winter',
  weather: 'sunny',
  temperature: '24°C',
  live: false,
};

const DEFAULT_PREFERENCES = {
  preferredCategories: ['cat_trekking', 'cat_abandoned', 'cat_historic'],
  preferredDifficulty: 'medium',
  searchRadius: 60,
  currentLocation: {
    lat: 12.974,
    lng: 77.601,
  },
};

export const normalizeLocation = (loc) => {
  if (!loc) return null;
  const catSlug = loc.category?.slug || '';
  const categoryId =
    loc.categoryId || (catSlug ? `cat_${catSlug}` : 'cat_trekking');
  const categoryName =
    loc.category?.name ||
    (categoryId === 'cat_abandoned'
      ? 'Abandoned & Ruins'
      : categoryId === 'cat_historic'
        ? 'Historic Sights'
        : 'Trekking & Hills');

  const creatorObj =
    typeof loc.createdBy === 'object' && loc.createdBy !== null ? loc.createdBy : null;
  const createdById =
    creatorObj?._id ||
    creatorObj?.id ||
    (typeof loc.createdBy === 'string' ? loc.createdBy : '');
  const createdByUsername = creatorObj?.username || 'explorer';
  const createdByName = creatorObj?.fullName || createdByUsername;

  const images =
    Array.isArray(loc.images) && loc.images.length > 0
      ? loc.images.filter(Boolean)
      : [DEFAULT_FALLBACK_IMAGE];

  return {
    ...loc,
    id: loc._id || loc.id,
    _id: loc._id || loc.id,
    categoryId,
    categoryMongoId: loc.category?._id || null,
    categoryName,
    createdBy: createdById,
    createdById,
    createdByUsername,
    createdByName,
    lat: Number(loc.lat),
    lng: Number(loc.lng),
    rating: loc.rating === null || loc.rating === undefined ? null : Number(loc.rating),
    reviewCount: Number(loc.reviewCount || 0),
    upvotes: Number(loc.upvotes || 0),
    hasUpvoted: Boolean(loc.hasUpvoted),
    isSaved: Boolean(loc.isSaved),
    images,
    bestSeason: loc.bestSeason || 'Winter',
    difficulty: loc.difficulty || 'medium',
    verificationStatus: loc.verificationStatus || 'pending',
    seasonalSuitability: loc.seasonalSuitability || {
      summer: 0.5,
      monsoon: 0.5,
      winter: 0.8,
    },
    weatherWarnings: loc.weatherWarnings || {},
    trailMeta: loc.trailMeta || null,
    trailGeometry: loc.trailGeometry?.coordinates?.length >= 2 ? loc.trailGeometry : null,
  };
};

// ─── Locations API ────────────────────────────────────────────

export const fetchLocations = async (params = {}) => {
  const qs = new URLSearchParams();
  if (params.category && params.category !== 'all') qs.set('category', params.category);
  if (params.status && params.status !== 'all') qs.set('status', params.status);
  if (params.difficulty && params.difficulty !== 'all') qs.set('difficulty', params.difficulty);
  if (params.search) qs.set('search', params.search);
  if (params.sort) qs.set('sort', params.sort);
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));

  const queryStr = qs.toString() ? `?${qs.toString()}` : '';
  const json = await apiRequest(`/locations${queryStr}`);
  return (json.data || []).map(normalizeLocation).filter(Boolean);
};

export const fetchLocationById = async (id) => {
  if (!id) return null;
  const json = await apiRequest(`/locations/${encodeURIComponent(id)}`);
  return normalizeLocation(json.data);
};

export const fetchNearbyLocations = async (id, { maxKm = 80, limit = 3 } = {}) => {
  if (!id) return [];
  const json = await apiRequest(
    `/locations/${encodeURIComponent(id)}/nearby?maxKm=${encodeURIComponent(maxKm)}&limit=${encodeURIComponent(limit)}`
  );
  return (json.data || []).map((loc) => ({
    ...normalizeLocation(loc),
    distanceKm: Number(loc.distanceKm || 0),
  }));
};

export const addLocation = async (location) => {
  const json = await apiRequest('/locations', {
    method: 'POST',
    body: location,
  });
  const created = normalizeLocation(json.data);
  window.dispatchEvent(new CustomEvent('locationsUpdated', { detail: created }));
  return created;
};

export const updateLocation = async (id, updates) => {
  const json = await apiRequest(`/locations/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: updates,
  });
  const updated = normalizeLocation(json.data);
  window.dispatchEvent(new CustomEvent('locationsUpdated', { detail: updated }));
  return updated;
};

export const deleteLocation = async (id) => {
  await apiRequest(`/locations/${encodeURIComponent(id)}`, { method: 'DELETE' });
  window.dispatchEvent(new CustomEvent('locationsUpdated'));
  return { id };
};

export const upvoteLocation = async (locationId) => {
  const json = await apiRequest(`/locations/${encodeURIComponent(locationId)}/upvote`, {
    method: 'PATCH',
  });
  const updated = normalizeLocation(json.data);
  window.dispatchEvent(new CustomEvent('locationsUpdated', { detail: updated }));
  return updated;
};

export const verifyLocation = async (locationId, status = 'verified') => {
  const json = await apiRequest(`/locations/${encodeURIComponent(locationId)}/verify`, {
    method: 'PATCH',
    body: { status },
  });
  const updated = normalizeLocation(json.data);
  window.dispatchEvent(new CustomEvent('locationsUpdated', { detail: updated }));
  return updated;
};

export const fetchRecommendations = async (preferences, weather) => {
  const json = await apiRequest('/locations/recommendations', {
    method: 'POST',
    body: { preferences, weather },
  });
  return (json.data || []).map((item) => ({
    ...normalizeLocation(item),
    score: item.score,
    distance: item.distance,
    breakdown: item.breakdown,
    warning: item.warning || null,
  }));
};

// ─── Categories API ───────────────────────────────────────────

export const fetchCategories = async () => {
  const json = await apiRequest('/categories');
  return (json.data || []).map((cat) => ({
    id: cat.slug ? `cat_${cat.slug}` : cat._id,
    mongoId: cat._id,
    name: cat.name,
    slug: cat.slug,
    icon: cat.icon,
  }));
};

// ─── Reviews API ──────────────────────────────────────────────

export const fetchReviewsForLocation = async (locationId) => {
  const json = await apiRequest(`/reviews?locationId=${encodeURIComponent(locationId)}`);
  return json.data || [];
};

export const fetchReviewsByUser = async (userId) => {
  if (!userId) return [];
  const json = await apiRequest(`/reviews?userId=${encodeURIComponent(userId)}`);
  return json.data || [];
};

export const submitReview = async ({ location, rating, comment }) => {
  const json = await apiRequest('/reviews', {
    method: 'POST',
    body: { location, rating: Number(rating), comment },
  });
  window.dispatchEvent(new CustomEvent('reviewsUpdated'));
  window.dispatchEvent(new CustomEvent('locationsUpdated'));
  return json.data;
};

export const deleteReview = async (reviewId) => {
  await apiRequest(`/reviews/${encodeURIComponent(reviewId)}`, { method: 'DELETE' });
  window.dispatchEvent(new CustomEvent('reviewsUpdated'));
  window.dispatchEvent(new CustomEvent('locationsUpdated'));
  return { id: reviewId };
};

// ─── Saved Locations (Bookmarks) API ──────────────────────────

export const fetchSavedLocations = async () => {
  const json = await apiRequest('/users/me/saved');
  return (json.data || []).map(normalizeLocation).filter(Boolean);
};

export const toggleSavedLocation = async (locationId) => {
  const json = await apiRequest(`/users/me/saved/${encodeURIComponent(locationId)}`, {
    method: 'POST',
  });
  window.dispatchEvent(new CustomEvent('locationsUpdated'));
  return json.data;
};

// ─── Live Weather API + Climate Selection ─────────────────────

export const fetchLiveWeather = async (lat = 12.9716, lng = 77.5946) => {
  const json = await apiRequest(`/weather?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`);
  return json.data;
};

export const fetchSpotWeather = async (lat, lng) => {
  const json = await apiRequest(
    `/weather?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&forecast=1`
  );
  return json.data;
};

export const getWeather = () => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEYS.WEATHER));
    if (saved && saved.season && saved.weather) return saved;
  } catch {
    // ignore
  }
  return DEFAULT_WEATHER;
};

export const setWeather = (weather) => {
  try {
    sessionStorage.setItem(KEYS.WEATHER, JSON.stringify(weather));
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event('weatherChanged'));
};

// ─── Preferences (MongoDB-synced for signed-in users) ─────────

export const getPreferences = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEYS.PREFERENCES));
    if (saved && typeof saved === 'object') {
      return {
        ...DEFAULT_PREFERENCES,
        ...saved,
        currentLocation: {
          ...DEFAULT_PREFERENCES.currentLocation,
          ...(saved.currentLocation || {}),
        },
        preferredCategories:
          Array.isArray(saved.preferredCategories) && saved.preferredCategories.length > 0
            ? saved.preferredCategories
            : DEFAULT_PREFERENCES.preferredCategories,
      };
    }
  } catch {
    // ignore corrupt JSON
  }
  return DEFAULT_PREFERENCES;
};

export const cachePreferencesLocally = (preferences) => {
  const merged = {
    ...getPreferences(),
    ...preferences,
    currentLocation: {
      ...getPreferences().currentLocation,
      ...(preferences?.currentLocation || {}),
    },
  };
  try {
    localStorage.setItem(KEYS.PREFERENCES, JSON.stringify(merged));
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event('preferencesChanged'));
  return merged;
};

export const savePreferences = async (preferences) => {
  const merged = cachePreferencesLocally(preferences);

  try {
    const json = await apiRequest('/users/me/preferences', {
      method: 'PUT',
      body: merged,
    });
    if (json?.data) {
      return cachePreferencesLocally(json.data);
    }
  } catch (err) {
    if (err.status && err.status !== 401) {
      console.warn('Could not sync preferences to server:', err.message);
    }
  }

  return merged;
};
