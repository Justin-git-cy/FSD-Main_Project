import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  fetchLocations,
  getPreferences,
  getWeather,
  upvoteLocation,
  verifyLocation,
} from '../utils/storage';
import { calculateDistance, getActiveWeatherWarning } from '../utils/scoring';
import {
  buildGoogleMapsDirectionsUrl,
  fetchRoadRoute,
  formatDuration,
} from '../utils/routing';
import {
  ArrowUpRight,
  Award,
  Bookmark,
  CheckCircle,
  Compass,
  List,
  LocateFixed,
  Map as MapIcon,
  Navigation,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import StarRating from '../components/StarRating';
import './Explore.css';

export default function Explore() {
  const { user, toggleSaved } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const focusId = searchParams.get('focus');

  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedLoc, setSelectedLoc] = useState(null);
  const [climate, setClimate] = useState(getWeather());
  const [mobileView, setMobileView] = useState('map');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('upvotes');

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef({});
  const userMarkerRef = useRef(null);
  const routeLayerRef = useRef(null);
  const [userOrigin, setUserOrigin] = useState(() => ({
    ...getPreferences().currentLocation,
    source: 'saved',
  }));
  const [locatingGps, setLocatingGps] = useState(false);
  const [routeInfo, setRouteInfo] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [showSteps, setShowSteps] = useState(false);

  const detectLiveLocation = useCallback((flyToUser = false) => {
    if (!navigator.geolocation) return;
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
          source: 'live',
        };
        setUserOrigin(next);
        setLocatingGps(false);
        if (flyToUser && mapInstanceRef.current) {
          mapInstanceRef.current.flyTo([next.lat, next.lng], 12, { duration: 0.9 });
        }
      },
      () => setLocatingGps(false),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  }, []);

  useEffect(() => {
    detectLiveLocation(false);
  }, [detectLiveLocation]);

  const loadLocations = useCallback(() => {
    setErrorMsg('');
    fetchLocations()
      .then((data) => {
        setLocations(data);
        setLoading(false);
      })
      .catch((err) => {
        setErrorMsg(err.message || 'Unable to load atlas locations.');
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    loadLocations();
    const syncWeather = () => setClimate(getWeather());
    const syncPrefs = () =>
      setUserOrigin((prev) =>
        prev.source === 'saved' ? { ...getPreferences().currentLocation, source: 'saved' } : prev
      );
    window.addEventListener('storage', loadLocations);
    window.addEventListener('locationsUpdated', loadLocations);
    window.addEventListener('weatherChanged', syncWeather);
    window.addEventListener('preferencesChanged', syncPrefs);
    return () => {
      window.removeEventListener('storage', loadLocations);
      window.removeEventListener('locationsUpdated', loadLocations);
      window.removeEventListener('weatherChanged', syncWeather);
      window.removeEventListener('preferencesChanged', syncPrefs);
    };
  }, [loadLocations]);

  const filteredLocs = useMemo(() => {
    let result = locations.map((loc) => ({
      ...loc,
      distanceKm:
        Math.round(
          calculateDistance(userOrigin.lat, userOrigin.lng, loc.lat, loc.lng) * 10
        ) / 10,
    }));

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (loc) =>
          loc.name.toLowerCase().includes(q) ||
          loc.description.toLowerCase().includes(q)
      );
    }

    if (categoryFilter !== 'all') {
      result = result.filter((loc) => loc.categoryId === categoryFilter);
    }

    if (statusFilter !== 'all') {
      result = result.filter((loc) => loc.verificationStatus === statusFilter);
    }

    result.sort((a, b) => {
      if (sortBy === 'nearest') return a.distanceKm - b.distanceKm;
      if (sortBy === 'rating') return (b.rating ?? -1) - (a.rating ?? -1);
      return b.upvotes - a.upvotes;
    });

    return result;
  }, [locations, searchQuery, categoryFilter, statusFilter, sortBy, userOrigin]);

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || !window.L) return undefined;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
      markersRef.current = {};
      userMarkerRef.current = null;
      routeLayerRef.current = null;
    }

    const map = window.L.map(mapContainerRef.current).setView([12.9716, 77.5946], 10);
    mapInstanceRef.current = map;

    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap contributors',
    }).addTo(map);

    // Click empty map to move starting pin (Google Maps style origin picker)
    map.on('click', (e) => {
      setUserOrigin({
        lat: Number(e.latlng.lat.toFixed(5)),
        lng: Number(e.latlng.lng.toFixed(5)),
        source: 'map',
      });
    });

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Render live/custom user location marker
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !window.L) return;

    if (userMarkerRef.current) {
      map.removeLayer(userMarkerRef.current);
    }

    const userIcon = window.L.divIcon({
      html: '<div class="vp-user-gps-dot"></div>',
      className: 'vp-user-gps-icon',
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });

    const label =
      userOrigin.source === 'live'
        ? 'Your live location'
        : userOrigin.source === 'map'
          ? 'Custom start pin (click map to move)'
          : 'Saved start anchor';

    userMarkerRef.current = window.L.marker([userOrigin.lat, userOrigin.lng], {
      icon: userIcon,
      zIndexOffset: 900,
    })
      .addTo(map)
      .bindTooltip(label, { direction: 'top', offset: [0, -10], className: 'custom-map-tooltip' });
  }, [userOrigin]);

  // Draw road route from userOrigin to selectedLoc
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (routeLayerRef.current && map) {
      map.removeLayer(routeLayerRef.current);
      routeLayerRef.current = null;
    }

    if (!selectedLoc || !map || !window.L) {
      setRouteInfo(null);
      setRouteLoading(false);
      setShowSteps(false);
      return undefined;
    }

    const controller = new AbortController();
    setRouteLoading(true);
    setShowSteps(false);

    fetchRoadRoute(userOrigin, selectedLoc, controller.signal)
      .then((route) => {
        if (!mapInstanceRef.current || controller.signal.aborted) return;
        setRouteInfo(route);
        setRouteLoading(false);

        const polyline = window.L.polyline(route.coords, {
          color: '#2563eb',
          weight: 5,
          opacity: 0.88,
          dashArray: route.isFallback ? '8, 8' : undefined,
        }).addTo(mapInstanceRef.current);

        routeLayerRef.current = polyline;
        mapInstanceRef.current.fitBounds(polyline.getBounds(), {
          paddingTopLeft: [40, 60],
          paddingBottomRight: [40, 220],
          maxZoom: 13,
        });
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setRouteLoading(false);
      });

    return () => controller.abort();
  }, [selectedLoc, userOrigin]);

  // Refresh map size when toggling mobile view
  useEffect(() => {
    if (mobileView === 'map' && mapInstanceRef.current) {
      setTimeout(() => mapInstanceRef.current?.invalidateSize(), 100);
    }
  }, [mobileView]);

  // Update markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !window.L) return;

    Object.values(markersRef.current).forEach((marker) => map.removeLayer(marker));
    markersRef.current = {};

    filteredLocs.forEach((loc) => {
      let pinBg = '#c2d67b';
      if (loc.categoryId === 'cat_abandoned') pinBg = '#da805d';
      else if (loc.categoryId === 'cat_historic') pinBg = '#d8b25c';

      const isPending = loc.verificationStatus === 'pending';
      const isActive = selectedLoc?.id === loc.id;
      const borderStyle = isPending ? '2px dashed #131a16' : '2px solid #131a16';

      const iconHtml = `
        <div style="
          background-color: ${pinBg};
          width: ${isActive ? '26px' : '22px'};
          height: ${isActive ? '26px' : '22px'};
          border-radius: 50% 50% 50% 0;
          transform: rotate(-45deg);
          border: ${borderStyle};
          box-shadow: 0 4px 10px rgba(0,0,0,0.4);
          margin-left: -11px;
          margin-top: -22px;
        "></div>
      `;

      const customIcon = window.L.divIcon({
        html: iconHtml,
        className: 'custom-pin-container',
        iconSize: [24, 24],
        iconAnchor: [12, 24],
      });

      const marker = window.L.marker([loc.lat, loc.lng], { icon: customIcon }).addTo(map);
      markersRef.current[loc.id] = marker;

      marker.bindTooltip(
        `<div style="font-family: 'General Sans', sans-serif; font-weight: 700; font-size: 11px; padding: 2px 4px;">
          ${loc.name} · ★ ${loc.rating == null ? 'New' : Number(loc.rating).toFixed(1)}
        </div>`,
        {
          permanent: false,
          direction: 'top',
          offset: [0, -20],
          className: 'custom-map-tooltip',
        }
      );

      marker.on('click', () => {
        setSelectedLoc(loc);
        setSearchParams({ focus: loc.id });
        setMobileView('map');
      });
    });
  }, [filteredLocs, selectedLoc, setSearchParams]);

  // Handle focus param (ObjectId, id, or slug fallback)
  useEffect(() => {
    if (focusId && locations.length > 0) {
      const cleanFocus = focusId.toLowerCase().replace(/^loc_/, '');
      const match =
        locations.find((l) => l.id === focusId || l._id === focusId) ||
        locations.find((l) => l.name.toLowerCase().includes(cleanFocus));
      if (match) {
        setSelectedLoc(match);
        const map = mapInstanceRef.current;
        if (map) {
          map.flyTo([match.lat, match.lng], 12, { duration: 1.1 });
        }
      }
    }
  }, [focusId, locations]);

  const handleUpvote = async (id) => {
    if (!user) {
      navigate('/login', { state: { from: `/explore${focusId ? `?focus=${focusId}` : ''}` } });
      return;
    }
    try {
      const updated = await upvoteLocation(id);
      loadLocations();
      if (updated && selectedLoc && selectedLoc.id === id) {
        setSelectedLoc(updated);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Could not update upvote.');
    }
  };

  const handleToggleSave = async (id) => {
    if (!user) {
      navigate('/login', { state: { from: `/explore${focusId ? `?focus=${focusId}` : ''}` } });
      return;
    }
    try {
      await toggleSaved(id);
    } catch (err) {
      setErrorMsg(err.message || 'Could not save spot.');
    }
  };

  const handleVerify = async (id) => {
    try {
      const updated = await verifyLocation(id, 'verified');
      loadLocations();
      if (updated && selectedLoc && selectedLoc.id === id) {
        setSelectedLoc(updated);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Could not verify location.');
    }
  };

  const handleResetView = () => {
    setSelectedLoc(null);
    setSearchParams({});
    mapInstanceRef.current?.flyTo([12.9716, 77.5946], 10, { duration: 0.9 });
  };

  const activeWarning = getActiveWeatherWarning(selectedLoc, climate);

  return (
    <div className="vp-explore">
      <div className="vp-explore-mobile-tabs">
        <button
          type="button"
          className={`vp-chip${mobileView === 'list' ? ' is-active' : ''}`}
          onClick={() => setMobileView('list')}
        >
          <List size={15} aria-hidden="true" /> List ({filteredLocs.length})
        </button>
        <button
          type="button"
          className={`vp-chip${mobileView === 'map' ? ' is-active' : ''}`}
          onClick={() => setMobileView('map')}
        >
          <MapIcon size={15} aria-hidden="true" /> Interactive Map
        </button>
      </div>

      <aside className={`vp-explore-sidebar${mobileView === 'map' ? ' is-hidden-mobile' : ''}`}>
        <div className="vp-explore-head">
          <span className="vp-eyebrow"><span className="vp-eyebrow-dot" /> Survey Index</span>
          <h1>Field Atlas</h1>
          <p>Browse Bangalore trails, forts, and ruins or click any pin on the contour map.</p>
        </div>

        <div className="vp-explore-controls">
          <div className="vp-search-wrap">
            <Search size={15} aria-hidden="true" />
            <label htmlFor="explore-search" className="sr-only">Search Bangalore spots</label>
            <input
              id="explore-search"
              type="text"
              className="vp-input"
              placeholder="Search spots, forts, monoliths..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="vp-chip-row" role="group" aria-label="Filter by category">
            {[
              { id: 'all', label: 'All' },
              { id: 'cat_trekking', label: 'Trails' },
              { id: 'cat_historic', label: 'Historic' },
              { id: 'cat_abandoned', label: 'Ruins' },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`vp-chip${categoryFilter === cat.id ? ' is-active' : ''}`}
                aria-pressed={categoryFilter === cat.id}
                onClick={() => setCategoryFilter(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="vp-explore-select-row">
            <div>
              <label htmlFor="explore-status" className="sr-only">Verification status</label>
              <select
                id="explore-status"
                className="vp-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All Statuses</option>
                <option value="verified">Verified Only</option>
                <option value="pending">Pending Review</option>
              </select>
            </div>
            <div>
              <label htmlFor="explore-sort" className="sr-only">Sort locations</label>
              <select
                id="explore-sort"
                className="vp-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="upvotes">Most Upvoted</option>
                <option value="nearest">Nearest GPS</option>
                <option value="rating">Highest Rated</option>
              </select>
            </div>
          </div>
        </div>

        <div className="vp-explore-meta-bar">
          <span>{filteredLocs.length} Map Locations</span>
          <span>Sorted by {sortBy}</span>
        </div>

        <div className="vp-explore-list" data-lenis-prevent>
          {loading ? (
            <div className="vp-empty-state" style={{ padding: 28 }}>
              <Compass size={26} />
              <p>Loading Bangalore field atlas...</p>
            </div>
          ) : errorMsg ? (
            <div className="vp-empty-state" style={{ padding: 28 }}>
              <ShieldAlert size={26} />
              <p>{errorMsg}</p>
              <button type="button" className="vp-btn-secondary" onClick={loadLocations}>
                Retry
              </button>
            </div>
          ) : filteredLocs.length === 0 ? (
            <div className="vp-empty-state" style={{ padding: 28 }}>
              <Compass size={26} />
              <p>No locations match your active search and filters.</p>
            </div>
          ) : (
            filteredLocs.map((loc) => (
              <button
                key={loc.id}
                type="button"
                onClick={() => {
                  setSelectedLoc(loc);
                  setSearchParams({ focus: loc.id });
                  setMobileView('map');
                }}
                className={`vp-explore-card${selectedLoc?.id === loc.id ? ' is-selected' : ''}`}
              >
                <div className="vp-explore-card-top">
                  <h2>{loc.name}</h2>
                  <span className="vp-badge vp-badge--category">
                    {loc.categoryId.replace('cat_', '')}
                  </span>
                </div>
                <p>{loc.description}</p>
                {(() => {
                  const locWarning = getActiveWeatherWarning(loc, climate);
                  if (!locWarning) return null;
                  const isSevere = locWarning.includes('DANGEROUS') || locWarning.includes('CRITICAL');
                  return (
                    <span
                      className={`vp-badge ${isSevere ? 'vp-badge--pending' : 'vp-badge--verified'}`}
                      style={{
                        width: 'fit-content',
                        fontSize: 10,
                        background: isSevere ? 'rgba(181, 69, 52, 0.14)' : 'rgba(218, 128, 93, 0.16)',
                        color: isSevere ? 'var(--vp-danger)' : 'var(--vp-warn-ink)',
                        borderColor: isSevere ? 'rgba(181, 69, 52, 0.35)' : 'rgba(218, 128, 93, 0.4)',
                      }}
                    >
                      <ShieldAlert size={11} aria-hidden="true" />
                      {isSevere ? 'Hazard Alert' : 'Weather Advisory'}
                    </span>
                  );
                })()}
                <div className="vp-explore-card-foot">
                  <StarRating rating={loc.rating} px={12} />
                  <span>{loc.distanceKm} km · {loc.upvotes} votes</span>
                </div>
              </button>
            ))
          )}
        </div>
      </aside>

      <div className={`vp-explore-map-stage${mobileView === 'list' ? ' is-hidden-mobile' : ''}`}>
        <div className="vp-map-toolbar">
          <div className="vp-map-legend" aria-label="Map marker legend">
            <span className="vp-legend-item">
              <span className="vp-legend-dot" style={{ background: '#c2d67b' }} /> Trail
            </span>
            <span className="vp-legend-item">
              <span className="vp-legend-dot" style={{ background: '#d8b25c' }} /> Historic
            </span>
            <span className="vp-legend-item">
              <span className="vp-legend-dot" style={{ background: '#da805d' }} /> Ruins
            </span>
          </div>
          <button
            type="button"
            className={`vp-map-reset-btn${userOrigin.source === 'live' ? ' is-live' : ''}`}
            onClick={() => detectLiveLocation(true)}
            disabled={locatingGps}
          >
            <LocateFixed size={13} aria-hidden="true" />
            {locatingGps ? 'Locating...' : userOrigin.source === 'live' ? 'Live GPS' : 'My Location'}
          </button>
          <button type="button" className="vp-map-reset-btn" onClick={handleResetView}>
            <RotateCcw size={13} aria-hidden="true" /> Reset Atlas
          </button>
        </div>

        <div ref={mapContainerRef} className="vp-explore-leaflet" data-lenis-prevent />

        {selectedLoc && (
          <div className="vp-map-overlay-card" role="region" aria-label={selectedLoc.name}>
            <button
              type="button"
              className="vp-overlay-close"
              onClick={() => {
                setSelectedLoc(null);
                setSearchParams({});
              }}
              aria-label="Close location details"
            >
              <X size={15} aria-hidden="true" />
            </button>

            <div className="vp-overlay-head">
              <img src={selectedLoc.images[0]} alt={selectedLoc.name} />
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <span className="vp-badge vp-badge--category">
                    {selectedLoc.categoryId.replace('cat_', '')}
                  </span>
                  <span
                    className={`vp-badge ${
                      selectedLoc.verificationStatus === 'verified'
                        ? 'vp-badge--verified'
                        : 'vp-badge--pending'
                    }`}
                  >
                    {selectedLoc.verificationStatus === 'verified'
                      ? <CheckCircle size={11} aria-hidden="true" />
                      : <ShieldAlert size={11} aria-hidden="true" />}
                    {selectedLoc.verificationStatus}
                  </span>
                </div>
                <h3>{selectedLoc.name}</h3>
                <StarRating rating={selectedLoc.rating} px={13} />
              </div>
            </div>

            <p className="vp-overlay-desc">{selectedLoc.description}</p>

            <div className="vp-route-strip" aria-live="polite">
              <div className="vp-route-summary">
                <span className="vp-route-metrics">
                  <Navigation size={14} aria-hidden="true" />
                  {routeLoading
                    ? 'Calculating road route...'
                    : routeInfo
                      ? `${routeInfo.distanceKm} km · ${formatDuration(routeInfo.durationMin)}${routeInfo.isFallback ? ' (est.)' : ''}`
                      : 'Select start point on map'}
                </span>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  {routeInfo?.steps?.length > 0 && (
                    <button
                      type="button"
                      className="vp-upvote-btn"
                      style={{ minHeight: 28, padding: '3px 8px', fontSize: 11 }}
                      onClick={() => setShowSteps((s) => !s)}
                    >
                      {showSteps ? 'Hide steps' : `Steps (${routeInfo.steps.length})`}
                    </button>
                  )}
                  <a
                    href={buildGoogleMapsDirectionsUrl(userOrigin, selectedLoc)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="vp-btn-dark"
                    style={{ minHeight: 28, padding: '3px 9px', fontSize: 11 }}
                  >
                    Google Maps <ArrowUpRight size={12} aria-hidden="true" />
                  </a>
                </div>
              </div>
              <span style={{ fontSize: 11, color: 'var(--vp-muted)' }}>
                {userOrigin.source === 'live'
                  ? 'From your live GPS · Click anywhere on map to change start'
                  : userOrigin.source === 'map'
                    ? 'From custom map pin · Click My Location for live GPS'
                    : 'From saved anchor · Click My Location or map to update start'}
              </span>
              {showSteps && routeInfo?.steps?.length > 0 && (
                <ol className="vp-route-steps" data-lenis-prevent>
                  {routeInfo.steps.map((step, i) => (
                    <li key={`${step.instruction}-${i}`}>
                      {step.instruction}
                      {step.distanceKm > 0 ? ` (${step.distanceKm} km)` : ''}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            {activeWarning && (
              <div className="vp-alert vp-alert--warn" style={{ padding: '8px 11px', fontSize: 12 }}>
                <span><strong>{climate.weather} note:</strong> {activeWarning}</span>
              </div>
            )}

            <div className="vp-overlay-actions">
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="vp-upvote-btn"
                  onClick={() => handleUpvote(selectedLoc.id)}
                  aria-pressed={selectedLoc.hasUpvoted}
                >
                  <Sparkles size={13} aria-hidden="true" />
                  <span>{selectedLoc.upvotes} {selectedLoc.hasUpvoted ? 'Upvoted' : 'Upvotes'}</span>
                </button>
                <button
                  type="button"
                  className="vp-upvote-btn"
                  onClick={() => handleToggleSave(selectedLoc.id)}
                  aria-pressed={user?.savedLocationIds?.includes(selectedLoc.id)}
                >
                  <Bookmark
                    size={13}
                    fill={user?.savedLocationIds?.includes(selectedLoc.id) ? 'currentColor' : 'none'}
                    aria-hidden="true"
                  />
                  <span>{user?.savedLocationIds?.includes(selectedLoc.id) ? 'Saved' : 'Save'}</span>
                </button>
                {selectedLoc.verificationStatus === 'pending' &&
                  ['Pathfinder', 'Admin'].includes(user?.role) && (
                    <button
                      type="button"
                      className="vp-btn-dark"
                      style={{ minHeight: 36, padding: '5px 11px', fontSize: 12 }}
                      onClick={() => handleVerify(selectedLoc.id)}
                    >
                      <Award size={14} aria-hidden="true" />
                      <span>Verify</span>
                    </button>
                  )}
              </div>

              <Link
                to={`/location/${selectedLoc.id}`}
                className="vp-btn-dark"
                style={{ minHeight: 38, padding: '7px 13px', fontSize: 12 }}
              >
                <span>Open full dossier</span>
                <ArrowUpRight size={14} className="vp-btn-arrow" aria-hidden="true" />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
