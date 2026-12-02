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

const formatStepInstruction = (step) => {
  const type = step.maneuver?.type || 'continue';
  const mod = step.maneuver?.modifier ? ` ${step.maneuver.modifier}` : '';
  const road = step.name ? ` onto ${step.name}` : '';
  if (type === 'arrive') return 'Arrive at destination';
  if (type === 'depart') return `Head${mod}${road ? road.replace(' onto ', ' on ') : ''}`;
  const label = `${type}${mod}`.replace(/^turn /, 'Turn ').replace(/^new name/, 'Continue');
  return `${label.charAt(0).toUpperCase()}${label.slice(1)}${road}`;
};

// shortcut: uses public OSRM demo server; swap to self-hosted OSRM or Mapbox/Google Directions API for high production traffic.
export const fetchRoadRoute = async (origin, dest, signal) => {
  try {
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${origin.lng},${origin.lat};${dest.lng},${dest.lat}` +
      `?overview=full&geometries=geojson&steps=true`;

    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) throw new Error('No route found');

    const coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
    const steps = (route.legs?.[0]?.steps || [])
      .filter((s) => s.distance > 20 || s.maneuver?.type === 'arrive')
      .map((s) => ({
        instruction: formatStepInstruction(s),
        distanceKm: Math.round((s.distance / 1000) * 10) / 10,
      }));

    return {
      coords,
      distanceKm: Math.round((route.distance / 1000) * 10) / 10,
      durationMin: Math.round(route.duration / 60),
      steps,
      isFallback: false,
    };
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
      isFallback: true,
    };
  }
};
