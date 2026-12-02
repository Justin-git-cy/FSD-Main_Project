/**
 * Shared Climate-Weighted Scoring Engine for ViewPoint (Frontend + Backend).
 * Works with both raw Mongoose Location documents and normalized client objects.
 */

const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

const resolveWeatherWarnings = (weatherWarnings) => {
  if (!weatherWarnings) return {};
  if (typeof Map !== 'undefined' && weatherWarnings instanceof Map) {
    return Object.fromEntries(weatherWarnings);
  }
  return weatherWarnings;
};

const getActiveWeatherWarning = (location, weather = {}) => {
  if (!location) return null;
  const { season, weather: weatherCondition } = weather;
  const warningsObj = resolveWeatherWarnings(location.weatherWarnings);

  if (warningsObj[weatherCondition]) {
    return warningsObj[weatherCondition];
  }

  const monsoonFit = location.seasonalSuitability?.monsoon;
  if (season === 'monsoon' && monsoonFit !== undefined && monsoonFit <= 0.35) {
    if (warningsObj.rainy) {
      return warningsObj.rainy;
    }
    return 'WARNING: Steep or exposed terrain becomes slippery and hazardous during monsoon conditions.';
  }

  return null;
};

const matchesPreferredCategory = (location, preferredCategories) => {
  if (!Array.isArray(preferredCategories) || preferredCategories.length === 0) {
    return false;
  }
  const candidates = [
    location.categoryId,
    location.category?._id?.toString?.(),
    typeof location.category === 'string' ? location.category : null,
    location.category?.slug ? `cat_${location.category.slug}` : null,
    location.category?.slug || null,
  ].filter(Boolean);

  return candidates.some((id) => preferredCategories.includes(id));
};

const calculateLocationScore = (location, preferences = {}, weather = {}) => {
  const currentLocation = preferences.currentLocation || { lat: 12.974, lng: 77.601 };
  const preferredCategories = preferences.preferredCategories || [];
  const preferredDifficulty = preferences.preferredDifficulty || 'medium';
  const searchRadius = Number(preferences.searchRadius) || 60;
  const season = weather.season || 'winter';

  const scoreBreakdown = {
    proximity: 0,
    difficulty: 0,
    category: 0,
    season: 0,
    safetyPenalty: 0,
  };

  // 1. Proximity Score (Max 30 pts)
  const distance = calculateDistance(
    currentLocation.lat,
    currentLocation.lng,
    location.lat,
    location.lng
  );

  if (distance <= 5) {
    scoreBreakdown.proximity = 30;
  } else if (distance <= searchRadius) {
    const denom = Math.max(1, searchRadius - 5);
    const ratio = (distance - 5) / denom;
    scoreBreakdown.proximity = Math.round(30 - ratio * 25);
  } else {
    scoreBreakdown.proximity = Math.max(0, Math.round(5 - (distance - searchRadius) / 10));
  }

  // 2. Difficulty Match Score (Max 25 pts)
  const difficultyMapping = { easy: 1, medium: 2, hard: 3 };
  const prefDiffVal = difficultyMapping[preferredDifficulty] || 2;
  const locDiffVal = difficultyMapping[location.difficulty] || 2;
  const diffDiff = Math.abs(prefDiffVal - locDiffVal);

  if (diffDiff === 0) scoreBreakdown.difficulty = 25;
  else if (diffDiff === 1) scoreBreakdown.difficulty = 12;
  else scoreBreakdown.difficulty = 0;

  // 3. Category Preference Match Score (Max 20 pts)
  if (matchesPreferredCategory(location, preferredCategories)) {
    scoreBreakdown.category = 20;
  }

  // 4. Seasonal Suitability Score (Max 25 pts)
  const seasonSuitability =
    location.seasonalSuitability?.[season] !== undefined
      ? location.seasonalSuitability[season]
      : 0.5;
  scoreBreakdown.season = Math.round(25 * seasonSuitability);

  // 5. Weather Warning Safety Penalty
  const warning = getActiveWeatherWarning(location, weather);
  if (warning) {
    if (warning.includes('DANGEROUS') || warning.includes('CRITICAL')) {
      scoreBreakdown.safetyPenalty = -40;
    } else if (warning.includes('WARNING') || warning.includes('CAUTION')) {
      scoreBreakdown.safetyPenalty = -15;
    }
  }

  const rawScore =
    scoreBreakdown.proximity +
    scoreBreakdown.difficulty +
    scoreBreakdown.category +
    scoreBreakdown.season +
    scoreBreakdown.safetyPenalty;

  const finalScore = Math.max(0, Math.min(100, rawScore));

  return {
    score: finalScore,
    distance: Math.round(distance * 10) / 10,
    breakdown: scoreBreakdown,
    warning: warning || null,
  };
};

const rankLocations = (locations = [], preferences = {}, weather = {}) =>
  locations
    .map((loc) => {
      const scoringResult = calculateLocationScore(loc, preferences, weather);
      return {
        ...loc,
        ...scoringResult,
      };
    })
    .sort((a, b) => b.score - a.score);

module.exports = {
  calculateDistance,
  getActiveWeatherWarning,
  calculateLocationScore,
  rankLocations,
};
