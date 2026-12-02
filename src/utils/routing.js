import { apiRequest } from './api';
import { calculateDistance } from './scoring';

export const formatDuration = (minutes) => {
  const mins = Math.max(1, Math.round(minutes));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem ? `${hrs} hr ${rem} min` : `${hrs} hr`;
};

export const buildGoogleMapsDirectionsUrl = (origin, dest) =>
  `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${dest.lat},${dest.lng}&travelmode=driving`;

export const fetchRoadRoute = async (origin, dest, signal) => {
  try {
    const qs = new URLSearchParams({
      fromLat: String(origin.lat),
      fromLng: String(origin.lng),
      toLat: String(dest.lat),
      toLng: String(dest.lng),
    });
    const json = await apiRequest(`/routing?${qs.toString()}`, { signal });
    const data = json?.data;
    if (!data?.coords?.length) throw new Error('Invalid routing response');
    return data;
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    const straightKm = Math.round(calculateDistance(origin.lat, origin.lng, dest.lat, dest.lng) * 10) / 10;
    return {
      coords: [
        [origin.lat, origin.lng],
        [dest.lat, dest.lng],
      ],
      distanceKm: straightKm,
      durationMin: Math.max(5, Math.round((straightKm / 35) * 60)),
      steps: [],
      provider: 'client-fallback',
      isFallback: true,
    };
  }
};
