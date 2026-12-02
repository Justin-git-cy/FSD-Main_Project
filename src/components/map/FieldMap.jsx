import React, { useEffect, useRef } from 'react';
import { createCirclePinIcon, useLeafletMap } from './useLeafletMap';

/**
 * Shared declarative Leaflet map for single-pin pickers, radius circles,
 * location dossier minimaps, and optional GeoJSON trail overlays.
 */
export default function FieldMap({
  center = [12.9716, 77.5946],
  zoom = 11,
  scrollWheelZoom = false,
  className = '',
  pinPosition = null,
  pinSize = 20,
  radiusKm = null,
  trailGeometry = null,
  onMapClick,
  onMapReady,
}) {
  const { containerRef, mapRef, L } = useLeafletMap({
    center,
    zoom,
    scrollWheelZoom,
    onMapClick,
    enabled: true,
  });

  const markerRef = useRef(null);
  const circleRef = useRef(null);
  const trailLayerRef = useRef(null);

  useEffect(() => {
    if (mapRef.current && typeof onMapReady === 'function') {
      onMapReady(mapRef.current, L);
    }
  }, [mapRef, L, onMapReady]);

  // Sync pin marker & optional radius boundary
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (pinPosition && Number.isFinite(pinPosition.lat) && Number.isFinite(pinPosition.lng)) {
      const latlng = [pinPosition.lat, pinPosition.lng];
      if (!markerRef.current) {
        markerRef.current = L.marker(latlng, { icon: createCirclePinIcon(pinSize) }).addTo(map);
      } else {
        markerRef.current.setLatLng(latlng);
      }

      if (radiusKm && Number.isFinite(Number(radiusKm))) {
        const radiusMeters = Number(radiusKm) * 1000;
        if (!circleRef.current) {
          circleRef.current = L.circle(latlng, {
            radius: radiusMeters,
            color: '#29372c',
            fillColor: '#c2d67b',
            fillOpacity: 0.22,
            weight: 2,
          }).addTo(map);
        } else {
          circleRef.current.setLatLng(latlng);
          circleRef.current.setRadius(radiusMeters);
        }
      } else if (circleRef.current) {
        map.removeLayer(circleRef.current);
        circleRef.current = null;
      }

      map.panTo(latlng);
    } else {
      if (markerRef.current) {
        map.removeLayer(markerRef.current);
        markerRef.current = null;
      }
      if (circleRef.current) {
        map.removeLayer(circleRef.current);
        circleRef.current = null;
      }
    }
  }, [mapRef, L, pinPosition, pinSize, radiusKm]);

  // Render optional GeoJSON LineString hiking trail path
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (trailLayerRef.current) {
      map.removeLayer(trailLayerRef.current);
      trailLayerRef.current = null;
    }

    const coords = trailGeometry?.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      const latLngs = coords.map(([lng, lat]) => [lat, lng]);
      trailLayerRef.current = L.polyline(latLngs, {
        color: '#da805d',
        weight: 4,
        opacity: 0.92,
        dashArray: '6, 6',
      }).addTo(map);

      if (!radiusKm) {
        map.fitBounds(trailLayerRef.current.getBounds(), { padding: [24, 24], maxZoom: 15 });
      }
    }
  }, [mapRef, L, trailGeometry, radiusKm]);

  return <div ref={containerRef} className={className} data-lenis-prevent />;
}
