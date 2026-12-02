import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export const createCirclePinIcon = (size = 20) =>
  L.divIcon({
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:#c2d67b;border:3px solid #131a16;box-shadow:0 2px 8px rgba(0,0,0,.45);"></div>`,
    className: 'vp-circle-pin',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });

/**
 * Reusable bundled Leaflet map hook managing initialization, OSM tile layer,
 * click events, ResizeObserver invalidation, and clean unmount teardown.
 */
export function useLeafletMap({
  center = [12.9716, 77.5946],
  zoom = 10,
  scrollWheelZoom = true,
  onMapClick,
  enabled = true,
} = {}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const clickHandlerRef = useRef(onMapClick);
  clickHandlerRef.current = onMapClick;

  useEffect(() => {
    if (!enabled || !containerRef.current) return undefined;

    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(containerRef.current, { scrollWheelZoom }).setView(center, zoom);
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap contributors',
    }).addTo(map);

    map.on('click', (e) => {
      if (typeof clickHandlerRef.current === 'function') {
        clickHandlerRef.current(e.latlng, map);
      }
    });

    let resizeObs = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver(() => {
        map.invalidateSize();
      });
      resizeObs.observe(containerRef.current);
    }

    return () => {
      if (resizeObs) resizeObs.disconnect();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // Intentionally initialize once per enabled container lifecycle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  return { containerRef, mapRef, L };
}
