import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Award,
  Bookmark,
  Check,
  CheckCircle,
  Compass,
  Copy,
  Download,
  HardDriveDownload,
  MapPin,
  ShieldAlert,
  Sparkles,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getPreferences, getWeather } from '../utils/storage';
import { downloadGpxFile } from '../utils/gpx';
import { getOfflineDossier, saveDossierOffline } from '../utils/offlineDossiers';
import { calculateDistance, getActiveWeatherWarning } from '../utils/scoring';
import {
  useDeleteLocationMutation,
  useDeleteReviewMutation,
  useLocation,
  useLocationReviews,
  useNearbyLocations,
  useReviewMutation,
  useUpvoteMutation,
  useVerifyMutation,
} from '../hooks/useViewPointQueries';
import { useReveal } from '../engine';
import StarRating from '../components/StarRating';
import TrailMetaBadges from '../components/TrailMetaBadges';
import SpotWeatherForecast from '../components/SpotWeatherForecast';
import FieldMap from '../components/map/FieldMap';
import DossierGallery from '../components/dossier/DossierGallery';
import ReviewLedger from '../components/dossier/ReviewLedger';
import './LocationDetail.css';

export default function LocationDetail() {
  const { id } = useParams();
  const { user, toggleSaved } = useAuth();
  const navigate = useNavigate();
  const pageRef = useRef(null);

  const [activeImage, setActiveImage] = useState(0);
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [climate, setClimate] = useState(getWeather());
  const [prefs, setPrefs] = useState(() => getPreferences());

  // Review form state
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewStatus, setReviewStatus] = useState({ type: '', message: '' });
  const [offlineRecord, setOfflineRecord] = useState(null);
  const [savedOffline, setSavedOffline] = useState(false);

  const {
    data: liveLocation,
    isLoading: loading,
    error: queryError,
    refetch,
  } = useLocation(id);

  const resolvedLocId = liveLocation?._id || liveLocation?.id;
  const { data: nearbySpots = [] } = useNearbyLocations(resolvedLocId, { maxKm: 80, limit: 3 });
  const { data: liveReviews = [] } = useLocationReviews(resolvedLocId);

  useEffect(() => {
    let active = true;
    getOfflineDossier(id).then((rec) => {
      if (!active) return;
      setOfflineRecord(rec);
      setSavedOffline(Boolean(rec));
    });
    return () => {
      active = false;
    };
  }, [id]);

  const location = liveLocation || (queryError ? offlineRecord?.location : null);
  const reviews = liveLocation ? liveReviews : offlineRecord?.reviews || [];
  const isUsingOfflineCache = Boolean(!liveLocation && queryError && offlineRecord?.location);

  const upvoteMutation = useUpvoteMutation();
  const verifyMutation = useVerifyMutation();
  const deleteLocationMutation = useDeleteLocationMutation();
  const reviewMutation = useReviewMutation();
  const deleteReviewMutation = useDeleteReviewMutation();

  const loadError = !location && queryError && queryError.status !== 404
    ? queryError.message || 'Unable to load location dossier.'
    : '';

  useReveal(pageRef, [location?.id]);

  useEffect(() => {
    setActiveImage(0);
  }, [id]);

  useEffect(() => {
    const syncWeather = () => setClimate(getWeather());
    const syncPrefs = () => setPrefs(getPreferences());
    window.addEventListener('weatherChanged', syncWeather);
    window.addEventListener('preferencesChanged', syncPrefs);
    return () => {
      window.removeEventListener('weatherChanged', syncWeather);
      window.removeEventListener('preferencesChanged', syncPrefs);
    };
  }, []);

  const distanceKm = useMemo(() => {
    if (!location) return null;
    return Math.round(
      calculateDistance(
        prefs.currentLocation.lat,
        prefs.currentLocation.lng,
        location.lat,
        location.lng
      ) * 10
    ) / 10;
  }, [location, prefs]);

  const activeWeatherWarning = useMemo(() => {
    return getActiveWeatherWarning(location, climate);
  }, [location, climate]);

  const handleUpvote = async () => {
    if (!location) return;
    if (!user) {
      navigate('/login', { state: { from: `/location/${id}` } });
      return;
    }
    try {
      await upvoteMutation.mutateAsync(location.id);
    } catch (err) {
      setReviewStatus({ type: 'danger', message: err.message || 'Could not record upvote.' });
    }
  };

  const handleToggleSave = async () => {
    if (!location) return;
    if (!user) {
      navigate('/login', { state: { from: `/location/${id}` } });
      return;
    }
    try {
      await toggleSaved(location.id);
    } catch (err) {
      setReviewStatus({ type: 'danger', message: err.message || 'Could not update saved list.' });
    }
  };

  const handleVerify = async () => {
    if (!location) return;
    try {
      await verifyMutation.mutateAsync({ locationId: location.id, status: 'verified' });
    } catch (err) {
      setReviewStatus({ type: 'danger', message: err.message || 'Could not verify spot.' });
    }
  };

  const handleDeleteLocation = async () => {
    if (!location || !window.confirm(`Delete "${location.name}" and all its reviews?`)) return;
    try {
      await deleteLocationMutation.mutateAsync(location.id);
      navigate('/explore', { replace: true });
    } catch (err) {
      setReviewStatus({ type: 'danger', message: err.message || 'Could not delete location.' });
    }
  };

  const handleDeleteReview = async (reviewId) => {
    if (!window.confirm('Delete your field note?')) return;
    try {
      await deleteReviewMutation.mutateAsync({ reviewId, locationId: resolvedLocId });
    } catch (err) {
      setReviewStatus({ type: 'danger', message: err.message || 'Could not delete review.' });
    }
  };

  const handleCopyCoords = () => {
    if (!location) return;
    const text = `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedCoords(true);
    setTimeout(() => setCopiedCoords(false), 2000);
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!user || !location) return;
    if (!reviewComment.trim()) {
      setReviewStatus({ type: 'danger', message: 'Please write a short trail observation before submitting.' });
      return;
    }

    setReviewStatus({ type: '', message: '' });

    try {
      await reviewMutation.mutateAsync({
        location: resolvedLocId,
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setReviewComment('');
      setReviewStatus({
        type: 'ok',
        message: 'Field note saved and community rating updated.',
      });
    } catch (err) {
      setReviewStatus({ type: 'danger', message: err.message || 'Could not save review.' });
    }
  };

  if (loading) {
    return (
      <div className="vp-page">
        <div className="vp-dossier-hero">
          <div className="vp-container">
            <span className="vp-eyebrow"><span className="vp-eyebrow-dot" /> Loading Field Dossier</span>
            <h1>Surveying coordinates...</h1>
          </div>
        </div>
      </div>
    );
  }

  if (!location) {
    return (
      <div className="vp-page">
        <section className="vp-section">
          <div className="vp-container">
            <div className="vp-empty-state">
              <Compass size={34} />
              <h1>{loadError ? 'Connection Error' : 'Field Dossier Not Found'}</h1>
              <p>
                {loadError ||
                  'We could not locate this spot in the ViewPoint database. Return to the atlas to choose another route.'}
              </p>
              <div style={{ display: 'flex', gap: 10 }}>
                {loadError && (
                  <button type="button" className="vp-btn-secondary" onClick={() => refetch()}>
                    Retry
                  </button>
                )}
                <Link to="/explore" className="vp-btn-dark">
                  <ArrowLeft size={16} /> Back to Explore Map
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  const isSaved = Boolean(user?.savedLocationIds?.includes(location.id));
  const isOwner = Boolean(
    user && (location.createdById === user.id || location.createdBy === user._id)
  );
  const canDeleteLocation = Boolean(isOwner || user?.role === 'Admin');

  const suitability = [
    { label: 'Winter (Nov to Feb)', value: location.seasonalSuitability?.winter ?? 0.8 },
    { label: 'Summer (Mar to May)', value: location.seasonalSuitability?.summer ?? 0.5 },
    { label: 'Monsoon (Jun to Oct)', value: location.seasonalSuitability?.monsoon ?? 0.4 },
  ];

  return (
    <div className="vp-page" ref={pageRef}>
      <section className="vp-dossier-hero">
        <div className="vp-container">
          <nav className="vp-dossier-breadcrumb" aria-label="Breadcrumb">
            <Link to="/explore"><ArrowLeft size={14} aria-hidden="true" /> Field Atlas</Link>
            <span aria-hidden="true">/</span>
            <span>{location.categoryName}</span>
          </nav>

          <div className="vp-dossier-hero-grid">
            <div>
              <div className="vp-dossier-badges">
                <span className="vp-badge vp-badge--dark">{location.categoryName}</span>
                <span className={`vp-badge ${location.verificationStatus === 'verified' ? 'vp-badge--verified' : 'vp-badge--pending'}`} style={{ background: location.verificationStatus === 'verified' ? 'rgba(194, 214, 123, 0.16)' : 'rgba(218, 128, 93, 0.2)', color: location.verificationStatus === 'verified' ? '#c2d67b' : '#f4b59c', borderColor: 'transparent' }}>
                  {location.verificationStatus === 'verified' ? <CheckCircle size={12} /> : <ShieldAlert size={12} />}
                  {location.verificationStatus}
                </span>
                <span className="vp-badge vp-badge--dark">
                  <span className={`vp-diff-dot ${location.difficulty}`} /> {location.difficulty}
                </span>
              </div>

              <h1>{location.name}</h1>

              <StarRating rating={location.rating} px={16} dark />

              <div className="vp-dossier-meta">
                <span><MapPin size={15} aria-hidden="true" /> {distanceKm} km from active GPS</span>
                <span><Compass size={15} aria-hidden="true" /> Best season: {location.bestSeason}</span>
                <span>Mapped by @{location.createdByUsername}</span>
                <button type="button" className="vp-copy-coords" onClick={handleCopyCoords}>
                  {copiedCoords ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                  {copiedCoords ? 'Copied GPS' : `${location.lat.toFixed(4)}° N, ${location.lng.toFixed(4)}° E`}
                </button>
              </div>

              <div className="vp-dossier-actions">
                <button
                  type="button"
                  className="vp-btn-primary"
                  onClick={handleUpvote}
                  aria-pressed={location.hasUpvoted}
                >
                  <Sparkles size={16} aria-hidden="true" />
                  <span>{location.hasUpvoted ? 'Upvoted' : 'Upvote'} ({location.upvotes})</span>
                </button>
                <button
                  type="button"
                  className="vp-btn-outline-light"
                  onClick={handleToggleSave}
                  aria-pressed={isSaved}
                >
                  <Bookmark size={16} fill={isSaved ? 'currentColor' : 'none'} aria-hidden="true" />
                  <span>{isSaved ? 'Saved' : 'Save Spot'}</span>
                </button>
                <Link to={`/explore?focus=${location.id}`} className="vp-btn-outline-light">
                  <span>View on Atlas Map</span>
                  <ArrowUpRight size={16} className="vp-btn-arrow" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  className="vp-btn-outline-light"
                  onClick={async () => {
                    const ok = await saveDossierOffline(location, reviews);
                    if (ok) setSavedOffline(true);
                  }}
                >
                  <HardDriveDownload size={15} aria-hidden="true" />
                  <span>{savedOffline ? 'Cached Offline' : 'Save Offline'}</span>
                </button>
                {location.trailGeometry?.coordinates?.length >= 2 && (
                  <button
                    type="button"
                    className="vp-btn-outline-light"
                    onClick={() => downloadGpxFile(location.name, location.trailGeometry)}
                  >
                    <Download size={15} aria-hidden="true" />
                    <span>Download GPX</span>
                  </button>
                )}
                {location.verificationStatus === 'pending' &&
                  ['Pathfinder', 'Admin'].includes(user?.role) && (
                    <button type="button" className="vp-btn-outline-light" onClick={handleVerify}>
                      <Award size={16} aria-hidden="true" />
                      <span>Verify Spot</span>
                    </button>
                  )}
                {canDeleteLocation && (
                  <button type="button" className="vp-btn-outline-light" onClick={handleDeleteLocation}>
                    <Trash2 size={15} aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>

            <DossierGallery
              name={location.name}
              images={location.images}
              activeImage={activeImage}
              onSelectImage={setActiveImage}
            />
          </div>
        </div>
      </section>

      <section className="vp-section">
        <div className="vp-container vp-dossier-body-grid">
          <div>
            <span className="vp-eyebrow vp-eyebrow--light">
              <span className="vp-eyebrow-dot" /> 01 / Route Overview
            </span>
            <h2 className="vp-section-title">Field Notes &amp; Terrain</h2>
            {isUsingOfflineCache && (
              <div className="vp-alert vp-alert--warn" style={{ marginTop: 12 }} role="status">
                <WifiOff size={16} aria-hidden="true" />
                <span>Offline cached dossier ({new Date(offlineRecord.savedAt).toLocaleDateString()}). Live updates resume when reconnected.</span>
              </div>
            )}
            <p className="vp-dossier-lead" style={{ marginTop: 14 }}>{location.description}</p>
            <TrailMetaBadges trailMeta={location.trailMeta} />

            {activeWeatherWarning && (
              <div
                className={`vp-alert ${
                  activeWeatherWarning.includes('DANGEROUS') || activeWeatherWarning.includes('CRITICAL')
                    ? 'vp-alert--danger'
                    : 'vp-alert--warn'
                }`}
                role="status"
              >
                {activeWeatherWarning.includes('DANGEROUS') || activeWeatherWarning.includes('CRITICAL')
                  ? <AlertCircle size={18} aria-hidden="true" />
                  : <AlertTriangle size={18} aria-hidden="true" />}
                <div>
                  <strong>Active {climate.weather} advisory:</strong> {activeWeatherWarning}
                </div>
              </div>
            )}

            <div className="vp-panel" style={{ marginTop: 24 }} data-reveal="up">
              <span className="vp-eyebrow vp-eyebrow--light">02 / Seasonal Suitability</span>
              <div className="vp-season-grid">
                {suitability.map((row) => {
                  const pct = Math.round(Number(row.value) * 100);
                  return (
                    <div className="vp-season-row" key={row.label}>
                      <div className="vp-season-row-head">
                        <span>{row.label}</span>
                        <span>{pct}% fit</span>
                      </div>
                      <div className="vp-meter-track">
                        <div
                          className={`vp-meter-fill${pct >= 75 ? ' is-high' : pct <= 35 ? ' is-low' : ''}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <ReviewLedger
              user={user}
              reviews={reviews}
              reviewRating={reviewRating}
              onRatingChange={setReviewRating}
              reviewComment={reviewComment}
              onCommentChange={setReviewComment}
              reviewStatus={reviewStatus}
              submittingReview={reviewMutation.isPending}
              onSubmitReview={handleSubmitReview}
              onDeleteReview={handleDeleteReview}
            />
          </div>

          <aside style={{ display: 'grid', gap: 24 }}>
            <div className="vp-panel">
              <span className="vp-eyebrow vp-eyebrow--light">Sector Pin</span>
              <h3 style={{ fontFamily: 'var(--f-display)', fontSize: 22, margin: '8px 0 12px' }}>Location Map</h3>
              <FieldMap
                center={[location.lat, location.lng]}
                zoom={13}
                className="vp-dossier-minimap"
                pinPosition={{ lat: location.lat, lng: location.lng }}
                trailGeometry={location.trailGeometry}
              />
              <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--vp-muted)' }}>
                <span>Lat {location.lat.toFixed(4)}</span>
                <span>Lng {location.lng.toFixed(4)}</span>
              </div>
            </div>

            <SpotWeatherForecast lat={location.lat} lng={location.lng} />

            {nearbySpots.length > 0 && (
              <div className="vp-panel">
                <span className="vp-eyebrow vp-eyebrow--light">Nearby Coordinates</span>
                <h3 style={{ fontFamily: 'var(--f-display)', fontSize: 22, margin: '8px 0 4px' }}>Close to here</h3>
                <div className="vp-nearby-list">
                  {nearbySpots.map((spot) => (
                    <Link key={spot.id} to={`/location/${spot.id}`} className="vp-nearby-item">
                      <img src={spot.images[0]} alt="" loading="lazy" />
                      <div>
                        <h4>{spot.name}</h4>
                        <span>{spot.distanceKm} km away · {spot.difficulty}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </section>
    </div>
  );
}
