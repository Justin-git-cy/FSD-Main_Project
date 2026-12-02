/**
 * Lightweight, zero-dependency GPX 1.1 <-> GeoJSON LineString utilities.
 */

const perpendicularDistance = (point, start, end) => {
  const [px, py] = point;
  const [sx, sy] = start;
  const [ex, ey] = end;
  const dx = ex - sx;
  const dy = ey - sy;
  if (dx === 0 && dy === 0) {
    return Math.hypot(px - sx, py - sy);
  }
  const t = ((px - sx) * dx + (py - sy) * dy) / (dx * dx + dy * dy);
  const clamped = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (sx + clamped * dx), py - (sy + clamped * dy));
};

const simplifyCoordinates = (coords, tolerance = 0.00012) => {
  if (coords.length <= 2) return coords;
  let maxDist = 0;
  let index = 0;
  const end = coords.length - 1;
  for (let i = 1; i < end; i += 1) {
    const dist = perpendicularDistance(coords[i], coords[0], coords[end]);
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }
  if (maxDist > tolerance) {
    const left = simplifyCoordinates(coords.slice(0, index + 1), tolerance);
    const right = simplifyCoordinates(coords.slice(index), tolerance);
    return [...left.slice(0, -1), ...right];
  }
  return [coords[0], coords[end]];
};

/**
 * Parses a GPX XML string (<trkpt> or <rtept>) into a GeoJSON LineString ([lng, lat]).
 */
export const parseGpxToGeoJson = (xmlText) => {
  if (!xmlText || typeof xmlText !== 'string') {
    throw new Error('GPX file is empty.');
  }

  const pointRegex = /<(?:trkpt|rtept)\b([^>]*)>/gi;
  const latRegex = /\blat=["']([^"']+)["']/i;
  const lonRegex = /\blon=["']([^"']+)["']/i;

  const raw = [];
  let match;
  while ((match = pointRegex.exec(xmlText)) !== null) {
    const attrs = match[1];
    const latMatch = latRegex.exec(attrs);
    const lonMatch = lonRegex.exec(attrs);
    if (!latMatch || !lonMatch) continue;
    const lat = Number(latMatch[1]);
    const lng = Number(lonMatch[1]);
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    ) {
      raw.push([Number(lng.toFixed(5)), Number(lat.toFixed(5))]);
    }
  }

  if (raw.length < 2) {
    throw new Error('GPX file must contain at least 2 valid track or route points.');
  }

  let coords = raw;
  let tol = 0.00008;
  while (coords.length > 500 && tol < 0.01) {
    coords = simplifyCoordinates(raw, tol);
    tol *= 1.6;
  }
  if (coords.length > 500) {
    const step = Math.ceil(coords.length / 500);
    coords = coords.filter((_, idx) => idx % step === 0 || idx === coords.length - 1);
  }

  return {
    type: 'LineString',
    coordinates: coords,
  };
};

const escapeXml = (str) =>
  String(str || 'ViewPoint Trail')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Serializes a GeoJSON LineString into a valid GPX 1.1 XML string.
 */
export const exportGeoJsonToGpx = (name, trailGeometry) => {
  const coords = trailGeometry?.coordinates || [];
  if (coords.length < 2) {
    throw new Error('No trail geometry available to export.');
  }
  const safeName = escapeXml(name);
  const points = coords
    .map(([lng, lat]) => `      <trkpt lat="${lat}" lon="${lng}"></trkpt>`)
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="ViewPoint Bangalore" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${safeName}</name>
  </metadata>
  <trk>
    <name>${safeName}</name>
    <trkseg>
${points}
    </trkseg>
  </trk>
</gpx>
`;
};

export const downloadGpxFile = (name, trailGeometry) => {
  const gpxXml = exportGeoJsonToGpx(name, trailGeometry);
  const blob = new Blob([gpxXml], { type: 'application/gpx+xml' });
  const url = URL.createObjectURL(blob);
  const slug = String(name || 'viewpoint-trail')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug || 'trail'}.gpx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
