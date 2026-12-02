import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  getPreferences,
  getWeather,
} from '../utils/storage';
import {
  useLocations,
  useUpvoteMutation,
  useVerifyMutation,
} from '../hooks/useViewPointQueries';
import { calculateDistance, getActiveWeatherWarning } from '../utils/scoring';
import { fetchRoadRoute } from '../utils/routing';
import {
  ArrowUpRight,
  Award,
  Bookmark,
  CheckCircle,
  List,
  LocateFixed,
  Map as MapIcon,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useLeafletMap } from '../components/map/useLeafletMap';
import ExploreSidebar from '../components/explore/ExploreSidebar';
import RouteDirectionsPanel from '../components/explore/RouteDirectionsPanel';
import StarRating from '../components/StarRating';
import TrailMetaBadges from '../components/TrailMetaBadges';
import SpotWeatherForecast from '../components/SpotWeatherForecast';
import './Explore.css';

export default function Explore() {
  const { user, toggleSaved } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const focusId = searchParams.get('focus');

  const [errorMsg, setErrorMsg] = useState('');
  const [selectedLoc, setSelectedLoc] = useState(null);
  const [climate, setClimate] = useState(getWeather());
  const [mobileView, setMobileView] = useState('map');

  const {
    data: locations = [],
    isLoading: loading,
    error: queryError,
    refetch: loadLocations,
  } = useLocations();
  const upvoteMutation = useUpvoteMutation();
  const verifyMutation = useVerifyMutation();

  const resolvedErrorMsg = errorMsg || queryError?.message || '';

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('upvotes');

  const markersRef = useRef({});
  const userMarkerRef = useRef(null);
  const routeLayerRef = useRef(null);
  const trailPathLayerRef = useRef(null);
  const [userOrigin, setUserOrigin] = useState(() => ({
    ...getPreferences().currentLocation,
    source: 'saved',
  }));
  const [locatingGps, setLocatingGps] = useState(false);
  const [routeInfo, setRouteInfo] = useState(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [showSteps, setShowSteps] = useState(false);

  const {
    containerRef: mapContainerRef,
    mapRef: mapInstanceRef,
    L,
  } = useLeafletMap({
    center: [12.9716, 77.5946],
    zoom: 10,
    onMapClick: (latlng) => {
      setUserOrigin({
        lat: Number(latlng.lat.toFixed(5)),
        lng: Number(latlng.lng.toFixed(5)),
        source: 'map',
      });
    },
  });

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

  useEffect(() => {
    const syncWeather = () => setClimate(getWeather());
    const syncPrefs = () =>
      setUserOrigin((prev) =>
        prev.source === 'saved' ? { ...getPreferences().currentLocation, source: 'saved' } : prev
      );
    window.addEventListener('weatherChanged', syncWeather);
    window.addEventListener('preferencesChanged', syncPrefs);
    return () => {
      window.removeEventListener('weatherChanged', syncWeather);
      window.removeEventListener('preferencesChanged', syncPrefs);
    };
  }, []);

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

  // Render live/custom user location marker
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      map.removeLayer(userMarkerRef.current);
    }

    const userIcon = L.divIcon({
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

    userMarkerRef.current = L.marker([userOrigin.lat, userOrigin.lng], {
      icon: userIcon,
      zIndexOffset: 900,
    })
      .addTo(map)
      .bindTooltip(label, { direction: 'top', offset: [0, -10], className: 'custom-map-tooltip' });
  }, [userOrigin, mapInstanceRef, L]);

  // Draw road route from userOrigin to selectedLoc
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (routeLayerRef.current && map) {
      map.removeLayer(routeLayerRef.current);
      routeLayerRef.current = null;
    }

    if (!selectedLoc || !map) {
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

        const polyline = L.polyline(route.coords, {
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
  }, [selectedLoc, userOrigin, mapInstanceRef, L]);

  // Draw optional GPX/GeoJSON hiking trail path for selected location
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (trailPathLayerRef.current && map) {
      map.removeLayer(trailPathLayerRef.current);
      trailPathLayerRef.current = null;
    }

    const coords = selectedLoc?.trailGeometry?.coordinates;
    if (!map || !Array.isArray(coords) || coords.length < 2) return;

    const latLngs = coords.map(([lng, lat]) => [lat, lng]);
    trailPathLayerRef.current = L.polyline(latLngs, {
      color: '#da805d',
      weight: 4,
      opacity: 0.94,
      dashArray: '6, 6',
    }).addTo(map);
  }, [selectedLoc, mapInstanceRef, L]);

  // Refresh map size when toggling mobile view
  useEffect(() => {
    if (mobileView === 'map' && mapInstanceRef.current) {
      setTimeout(() => mapInstanceRef.current?.invalidateSize(), 100);
    }
  }, [mobileView, mapInstanceRef]);

  // Update markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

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

      const customIcon = L.divIcon({
        html: iconHtml,
        className: 'custom-pin-container',
        iconSize: [24, 24],
        iconAnchor: [12, 24],
      });

      const marker = L.marker([loc.lat, loc.lng], { icon: customIcon }).addTo(map);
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
      const updated = await upvoteMutation.mutateAsync(id);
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
      const updated = await verifyMutation.mutateAsync({ locationId: id, status: 'verified' });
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

      <ExploreSidebar
        mobileView={mobileView}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        categoryFilter={categoryFilter}
        onCategoryChange={setCategoryFilter}
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
        sortBy={sortBy}
        onSortChange={setSortBy}
        filteredLocs={filteredLocs}
        loading={loading}
        errorMsg={resolvedErrorMsg}
        onRetry={() => {
          setErrorMsg('');
          loadLocations();
        }}
        selectedLoc={selectedLoc}
        onSelectLoc={(loc) => {
          setSelectedLoc(loc);
          setSearchParams({ focus: loc.id });
          setMobileView('map');
        }}
        climate={climate}
      />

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

            <TrailMetaBadges trailMeta={selectedLoc.trailMeta} compact />
            <SpotWeatherForecast lat={selectedLoc.lat} lng={selectedLoc.lng} compact />

            <RouteDirectionsPanel
              userOrigin={userOrigin}
              selectedLoc={selectedLoc}
              routeLoading={routeLoading}
              routeInfo={routeInfo}
              showSteps={showSteps}
              onToggleSteps={() => setShowSteps((s) => !s)}
            />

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
