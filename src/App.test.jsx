import React from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  calculateDistance,
  calculateLocationScore,
  getActiveWeatherWarning,
  rankLocations,
} from './utils/scoring';
import { normalizeLocation } from './utils/storage';
import {
  buildGoogleMapsDirectionsUrl,
  fetchRoadRoute,
  formatDuration,
} from './utils/routing';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import StarRating from './components/StarRating';
import TrailMetaBadges from './components/TrailMetaBadges';
import { exportGeoJsonToGpx, parseGpxToGeoJson } from './utils/gpx';

vi.mock('./engine', () => ({
  onScroll: () => () => {},
  startScroll: vi.fn(),
  stopScroll: vi.fn(),
}));

const SAMPLE_SAVANDURGA = normalizeLocation({
  _id: '507f1f77bcf86cd799439011',
  name: 'Savandurga Monolith Trek',
  description: 'Granite monolith hill west of Bangalore.',
  category: { _id: 'c1', name: 'Trekking & Hills', slug: 'trekking' },
  difficulty: 'hard',
  lat: 12.9157,
  lng: 77.2936,
  rating: 4.8,
  verificationStatus: 'verified',
  upvotes: 89,
  images: ['https://images.unsplash.com/photo-1609137144814-7e3e4a9ba140?auto=format&fit=crop&w=800&q=80'],
  seasonalSuitability: { summer: 0.4, monsoon: 0.1, winter: 1.0 },
  bestSeason: 'Winter',
  weatherWarnings: {
    rainy: 'DANGEROUS: Steep granite surface becomes extremely slick and slippery.',
  },
});

const SAMPLE_RUINS = normalizeLocation({
  _id: '507f1f77bcf86cd799439012',
  name: 'Abandoned Clay Factory Ruins',
  description: 'Historic brick and clay structures near the outskirts.',
  category: { _id: 'c2', name: 'Abandoned & Ruins', slug: 'abandoned' },
  difficulty: 'medium',
  lat: 12.978,
  lng: 77.612,
  rating: 4.5,
  verificationStatus: 'verified',
  upvotes: 42,
  images: ['https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=800&q=80'],
  seasonalSuitability: { summer: 0.8, monsoon: 0.6, winter: 0.9 },
  bestSeason: 'Winter',
  weatherWarnings: {},
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  global.fetch = vi.fn((url) => {
    if (String(url).includes('/auth/me')) {
      return Promise.resolve({
        ok: false,
        status: 401,
        json: () => Promise.resolve({ success: false, message: 'Not authenticated' }),
      });
    }
    return Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          success: true,
          data: { season: 'winter', weather: 'sunny', temperature: '24°C', live: true },
        }),
    });
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ViewPoint Functional Verification Suite', () => {
  test('Haversine distance computation recalculates accurately across Bangalore GPS anchors', () => {
    const mgRoad = { lat: 12.974, lng: 77.601 };
    const kengeri = { lat: 12.9004, lng: 77.4828 };

    const distFromMgRoad = calculateDistance(
      mgRoad.lat,
      mgRoad.lng,
      SAMPLE_SAVANDURGA.lat,
      SAMPLE_SAVANDURGA.lng
    );
    const distFromKengeri = calculateDistance(
      kengeri.lat,
      kengeri.lng,
      SAMPLE_SAVANDURGA.lat,
      SAMPLE_SAVANDURGA.lng
    );

    expect(distFromMgRoad).toBeGreaterThan(30);
    expect(distFromMgRoad).toBeLessThan(45);
    expect(distFromKengeri).toBeLessThan(distFromMgRoad);
  });

  test('Climate-weighted scoring demotes steep granite hills and triggers warnings in monsoon/rain', () => {
    const prefs = {
      currentLocation: { lat: 12.974, lng: 77.601 },
      preferredCategories: ['cat_trekking', 'cat_abandoned', 'cat_historic'],
      preferredDifficulty: 'medium',
      searchRadius: 90,
    };

    const winterClear = calculateLocationScore(SAMPLE_SAVANDURGA, prefs, {
      season: 'winter',
      weather: 'sunny',
    });
    const monsoonRain = calculateLocationScore(SAMPLE_SAVANDURGA, prefs, {
      season: 'monsoon',
      weather: 'rainy',
    });

    expect(winterClear.score).toBeGreaterThan(monsoonRain.score);
    expect(monsoonRain.breakdown.safetyPenalty).toBe(-40);
    expect(monsoonRain.warning).toMatch(/DANGEROUS|slippery/i);
    expect(
      getActiveWeatherWarning(SAMPLE_SAVANDURGA, { season: 'monsoon', weather: 'overcast' })
    ).toMatch(/DANGEROUS|slippery/i);

    const summerOvercast = rankLocations([SAMPLE_SAVANDURGA, SAMPLE_RUINS], prefs, {
      season: 'summer',
      weather: 'overcast',
    });
    expect(summerOvercast[0].name).toBe('Abandoned Clay Factory Ruins');
  });

  test('Preferred difficulty matching awards 25/25 exact, 12/25 adjacent, and 0/25 mismatch', () => {
    const basePrefs = {
      currentLocation: { lat: 12.974, lng: 77.601 },
      preferredCategories: ['cat_trekking'],
      searchRadius: 60,
    };
    const weather = { season: 'winter', weather: 'sunny' };

    expect(
      calculateLocationScore(SAMPLE_SAVANDURGA, { ...basePrefs, preferredDifficulty: 'hard' }, weather)
        .breakdown.difficulty
    ).toBe(25);
    expect(
      calculateLocationScore(SAMPLE_SAVANDURGA, { ...basePrefs, preferredDifficulty: 'medium' }, weather)
        .breakdown.difficulty
    ).toBe(12);
    expect(
      calculateLocationScore(SAMPLE_SAVANDURGA, { ...basePrefs, preferredDifficulty: 'easy' }, weather)
        .breakdown.difficulty
    ).toBe(0);
  });

  test('Light/Dark mode switch in Navbar toggles html.dark class and persists preference', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <Navbar />
        </AuthProvider>
      </MemoryRouter>
    );

    const toggleBtn = screen.getByRole('button', { name: /switch to dark display mode/i });
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    fireEvent.click(toggleBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('viewpoint_theme')).toBe('dark');

    const lightToggleBtn = screen.getByRole('button', { name: /switch to light display mode/i });
    fireEvent.click(lightToggleBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('viewpoint_theme')).toBe('light');
  });

  test('Road routing consumes /api/routing proxy response and falls back when offline', async () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(78)).toBe('1 hr 18 min');
    expect(
      buildGoogleMapsDirectionsUrl({ lat: 12.97, lng: 77.6 }, { lat: 12.91, lng: 77.29 })
    ).toContain('origin=12.97,77.6&destination=12.91,77.29');

    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            success: true,
            data: {
              coords: [
                [12.97, 77.6],
                [12.91, 77.29],
              ],
              distanceKm: 42.3,
              durationMin: 72,
              steps: [
                { instruction: 'Head west on Mysore Rd', distanceKm: 1.2 },
                { instruction: 'Arrive at destination', distanceKm: 0 },
              ],
              provider: 'osrm',
              isFallback: false,
            },
          }),
      })
    );

    const route = await fetchRoadRoute({ lat: 12.97, lng: 77.6 }, { lat: 12.91, lng: 77.29 });
    expect(route.isFallback).toBe(false);
    expect(route.distanceKm).toBe(42.3);
    expect(route.durationMin).toBe(72);
    expect(route.coords[0]).toEqual([12.97, 77.6]);
    expect(route.steps).toHaveLength(2);

    global.fetch = vi.fn(() => Promise.reject(new Error('offline')));
    const fallback = await fetchRoadRoute({ lat: 12.97, lng: 77.6 }, { lat: 12.91, lng: 77.29 });
    expect(fallback.isFallback).toBe(true);
    expect(fallback.coords).toHaveLength(2);
  });

  test('StarRating displays "New" when rating is null instead of synthetic 4.0', () => {
    render(<StarRating rating={null} />);
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.getByLabelText('Not yet rated')).toBeInTheDocument();
  });

  test('TrailMetaBadges renders Karnataka Aranya Vihara permit link and trail telemetry', () => {
    render(
      <TrailMetaBadges
        trailMeta={{
          distanceKm: 4.5,
          elevationGainM: 420,
          durationHours: 3.5,
          permitRequired: 'aranya-vihara',
          permitUrl: 'https://aranyavihara.karnataka.gov.in/',
          entryTimings: '06:00 AM – 09:30 AM',
          parkingAvailable: true,
          waterSource: false,
        }}
      />
    );

    expect(screen.getByText('4.5 km')).toBeInTheDocument();
    expect(screen.getByText('+420 m gain')).toBeInTheDocument();
    const permitLink = screen.getByRole('link', { name: /Aranya Vihara Forest Permit Required/i });
    expect(permitLink).toHaveAttribute('href', 'https://aranyavihara.karnataka.gov.in/');
  });

  test('GPX parser and exporter round-trip trackpoints cleanly into GeoJSON LineString', () => {
    const sampleGeo = {
      type: 'LineString',
      coordinates: [
        [77.2912, 12.9118],
        [77.2925, 12.9136],
        [77.2936, 12.9157],
      ],
    };
    const gpxXml = exportGeoJsonToGpx('Savandurga Monolith', sampleGeo);
    expect(gpxXml).toContain('<gpx version="1.1"');
    expect(gpxXml).toContain('<trkpt lat="12.9118" lon="77.2912">');

    const parsed = parseGpxToGeoJson(gpxXml);
    expect(parsed.type).toBe('LineString');
    expect(parsed.coordinates).toHaveLength(3);
    expect(parsed.coordinates[0]).toEqual([77.2912, 12.9118]);
  });
});
