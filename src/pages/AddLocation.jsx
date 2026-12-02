import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Compass,
  Crosshair,
  MapPin,
  PlusCircle,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { addLocation, fetchCategories } from '../utils/storage';
import { parseGpxToGeoJson } from '../utils/gpx';
import FieldMap from '../components/map/FieldMap';
import PhotoUploader from '../components/PhotoUploader';
import './AddLocation.css';

const DEFAULT_IMG =
  'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=800&q=80';

export default function AddLocation() {
  const { user, authLoading } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const mapInstanceRef = useRef(null);

  const [categories, setCategories] = useState([]);
  const [formData, setFormData] = useState({
    name: '',
    categoryId: 'cat_trekking',
    difficulty: 'medium',
    description: '',
    lat: '12.9716',
    lng: '77.5946',
    images: [],
    bestSeason: 'Winter',
    summerSuitability: '0.6',
    monsoonSuitability: '0.5',
    winterSuitability: '0.9',
    rainyWarning: '',
    sunnyWarning: '',
    distanceKm: '',
    elevationGainM: '',
    durationHours: '',
    trailType: 'out-and-back',
    permitRequired: 'none',
    permitUrl: '',
    entryTimings: '',
    parkingAvailable: true,
    waterSource: false,
  });

  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [trailGeometry, setTrailGeometry] = useState(null);
  const [gpxError, setGpxError] = useState('');

  useEffect(() => {
    fetchCategories()
      .then((cats) => {
        if (cats.length > 0) {
          setCategories(cats);
        }
      })
      .catch(() => {});
  }, []);

  const handleMapClick = ({ lat, lng }) => {
    setFormData((prev) => ({
      ...prev,
      lat: lat.toFixed(4),
      lng: lng.toFixed(4),
    }));
  };

  const parsedLat = parseFloat(formData.lat);
  const parsedLng = parseFloat(formData.lng);
  const pinPosition =
    Number.isFinite(parsedLat) && Number.isFinite(parsedLng)
      ? { lat: parsedLat, lng: parsedLng }
      : null;

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.name.trim()) newErrors.name = 'Location name is required.';
    if (!formData.description.trim()) newErrors.description = 'Description is required.';

    const latNum = parseFloat(formData.lat);
    if (isNaN(latNum) || latNum < 12.0 || latNum > 14.2) {
      newErrors.lat = 'Latitude must fall within the Bangalore belt (12.0 to 14.2).';
    }

    const lngNum = parseFloat(formData.lng);
    if (isNaN(lngNum) || lngNum < 76.8 || lngNum > 79.0) {
      newErrors.lng = 'Longitude must fall within the Bangalore belt (76.8 to 79.0).';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      setSubmitError('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = pos.coords.latitude.toFixed(4);
        const nextLng = pos.coords.longitude.toFixed(4);
        setFormData((prev) => ({ ...prev, lat: nextLat, lng: nextLng }));
        mapInstanceRef.current?.flyTo([Number(nextLat), Number(nextLng)], 12, { duration: 0.9 });
      },
      () => {
        setSubmitError('Could not retrieve your GPS coordinates. Please allow location access or click the map.');
      }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (!validate() || !user) return;

    setSubmitting(true);
    const weatherWarnings = {};
    if (formData.rainyWarning.trim()) weatherWarnings.rainy = formData.rainyWarning.trim();
    if (formData.sunnyWarning.trim()) weatherWarnings.sunny = formData.sunnyWarning.trim();

    const selectedCat = categories.find((c) => c.id === formData.categoryId);
    const trailMeta = {};
    if (formData.distanceKm) trailMeta.distanceKm = parseFloat(formData.distanceKm);
    if (formData.elevationGainM) trailMeta.elevationGainM = parseFloat(formData.elevationGainM);
    if (formData.durationHours) trailMeta.durationHours = parseFloat(formData.durationHours);
    trailMeta.trailType = formData.trailType;
    trailMeta.permitRequired = formData.permitRequired;
    if (formData.permitUrl.trim()) trailMeta.permitUrl = formData.permitUrl.trim();
    if (formData.entryTimings.trim()) trailMeta.entryTimings = formData.entryTimings.trim();
    trailMeta.parkingAvailable = Boolean(formData.parkingAvailable);
    trailMeta.waterSource = Boolean(formData.waterSource);

    const newLoc = {
      name: formData.name.trim(),
      category: selectedCat?.mongoId || formData.categoryId,
      categoryId: formData.categoryId,
      difficulty: formData.difficulty,
      description: formData.description.trim(),
      lat: parseFloat(formData.lat),
      lng: parseFloat(formData.lng),
      images: formData.images,
      bestSeason: formData.bestSeason,
      seasonalSuitability: {
        summer: parseFloat(formData.summerSuitability),
        monsoon: parseFloat(formData.monsoonSuitability),
        winter: parseFloat(formData.winterSuitability),
      },
      weatherWarnings,
      trailMeta,
      ...(trailGeometry ? { trailGeometry } : {}),
    };

    try {
      const added = await addLocation(newLoc);
      queryClient.invalidateQueries({ queryKey: ['locations'] });
      navigate(`/location/${added.id || added._id}`);
    } catch (err) {
      setSubmitError(err.message || 'Could not publish location. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="vp-page">
        <section className="vp-page-hero">
          <div className="vp-container">
            <span className="vp-eyebrow"><span className="vp-eyebrow-dot" /> Field Submission</span>
            <h1>Checking session...</h1>
          </div>
        </section>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="vp-page">
        <section className="vp-page-hero">
          <div className="vp-container">
            <span className="vp-eyebrow"><span className="vp-eyebrow-dot" /> Contribution Ledger</span>
            <h1>Share a Discovery</h1>
            <p className="vp-page-hero-lead">
              Sign in as an Explorer or Pathfinder to pin new Bangalore trails, forts, and field notes to MongoDB.
            </p>
          </div>
        </section>
        <section className="vp-section">
          <div className="vp-container">
            <div className="vp-empty-state">
              <ShieldAlert size={34} />
              <h2>Explorer Session Required</h2>
              <p>Connect your explorer account so your discovery is attributed accurately and reviewed by the community.</p>
              <Link to="/login" state={{ from: '/add-location' }} className="vp-btn-dark">
                Sign in to ViewPoint
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="vp-page">
      <section className="vp-page-hero">
        <svg className="vp-page-hero-contours" viewBox="0 0 600 400" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((ring) => (
            <ellipse
              key={ring}
              cx="380"
              cy="190"
              rx={85 + ring * 52}
              ry={52 + ring * 32}
              transform="rotate(-22 380 190)"
              fill="none"
              stroke="rgba(194, 214, 123, 0.24)"
              strokeWidth="1"
            />
          ))}
        </svg>
        <div className="vp-container">
          <div className="vp-page-hero-inner">
            <div className="vp-page-hero-copy">
              <span className="vp-eyebrow"><span className="vp-eyebrow-dot" /> Field Submission</span>
              <h1>Share a New Discovery</h1>
              <p className="vp-page-hero-lead">
                {user.role === 'Pathfinder'
                  ? 'Logged in as a Pathfinder. Your submission will be verified immediately in the atlas.'
                  : 'Pin an unmapped trail, ruin, or historic landmark. Submissions enter Pending review until verified.'}
              </p>
            </div>
            <div className="vp-page-hero-actions">
              <Link to="/explore" className="vp-btn-outline-light">
                <Compass size={15} aria-hidden="true" />
                <span>Browse Atlas</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="vp-section">
        <div className="vp-container vp-add-grid">
          <form className="vp-panel vp-add-form" onSubmit={handleSubmit}>
            <div className="vp-form-section">
              <h2>01 / Core Route Identity</h2>
              <div className="vp-form-row-2">
                <div className="vp-field">
                  <label htmlFor="loc-name" className="vp-label">Location Name</label>
                  <input
                    id="loc-name"
                    type="text"
                    name="name"
                    className="vp-input"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="e.g. Makalidurga Ridge Fort"
                  />
                  {errors.name && <span className="vp-error-text">{errors.name}</span>}
                </div>

                <div className="vp-field">
                  <label htmlFor="loc-cat" className="vp-label">Terrain Category</label>
                  <select
                    id="loc-cat"
                    name="categoryId"
                    className="vp-select"
                    value={formData.categoryId}
                    onChange={handleChange}
                  >
                    {categories.length > 0 ? (
                      categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="cat_trekking">Trekking &amp; Hills</option>
                        <option value="cat_abandoned">Abandoned &amp; Ruins</option>
                        <option value="cat_historic">Historic Sights</option>
                      </>
                    )}
                  </select>
                </div>
              </div>

              <div className="vp-field">
                <label htmlFor="loc-desc" className="vp-label">Field Notes &amp; Access Description</label>
                <textarea
                  id="loc-desc"
                  name="description"
                  className="vp-textarea"
                  value={formData.description}
                  onChange={handleChange}
                  placeholder="Describe approach trail, parking, water points, gate timings, and hazards..."
                />
                {errors.description && <span className="vp-error-text">{errors.description}</span>}
              </div>
            </div>

            <div className="vp-form-section">
              <h2>02 / Coordinates, Difficulty &amp; Imagery</h2>
              <div className="vp-form-row-3">
                <div className="vp-field">
                  <label htmlFor="loc-lat" className="vp-label">Latitude</label>
                  <input
                    id="loc-lat"
                    type="text"
                    name="lat"
                    className="vp-input"
                    value={formData.lat}
                    onChange={handleChange}
                  />
                  {errors.lat && <span className="vp-error-text">{errors.lat}</span>}
                </div>
                <div className="vp-field">
                  <label htmlFor="loc-lng" className="vp-label">Longitude</label>
                  <input
                    id="loc-lng"
                    type="text"
                    name="lng"
                    className="vp-input"
                    value={formData.lng}
                    onChange={handleChange}
                  />
                  {errors.lng && <span className="vp-error-text">{errors.lng}</span>}
                </div>
                <div className="vp-field">
                  <label htmlFor="loc-diff" className="vp-label">Difficulty</label>
                  <select
                    id="loc-diff"
                    name="difficulty"
                    className="vp-select"
                    value={formData.difficulty}
                    onChange={handleChange}
                  >
                    <option value="easy">Easy / Walk</option>
                    <option value="medium">Medium / Trek</option>
                    <option value="hard">Hard / Climb</option>
                  </select>
                </div>
              </div>

              <div className="vp-form-row-2">
                <div className="vp-field">
                  <PhotoUploader
                    value={formData.images}
                    onChange={(nextImages) => setFormData((prev) => ({ ...prev, images: nextImages }))}
                    maxFiles={5}
                    scope="trail"
                    label="Trail Photos"
                  />
                </div>
                <div className="vp-field">
                  <label htmlFor="loc-season" className="vp-label">Best Season</label>
                  <select
                    id="loc-season"
                    name="bestSeason"
                    className="vp-select"
                    value={formData.bestSeason}
                    onChange={handleChange}
                  >
                    <option value="Winter">Winter</option>
                    <option value="Monsoon">Monsoon</option>
                    <option value="Summer">Summer</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="vp-form-section">
              <h2>03 / Seasonal Suitability &amp; Safety Advisories</h2>
              <div className="vp-form-row-3">
                <div className="vp-slider-field">
                  <div className="vp-slider-head">
                    <label htmlFor="suit-winter">Winter Fit</label>
                    <span>{Math.round(parseFloat(formData.winterSuitability) * 100)}%</span>
                  </div>
                  <input
                    id="suit-winter"
                    type="range"
                    min="0"
                    max="1"
                    step="0.1"
                    name="winterSuitability"
                    value={formData.winterSuitability}
                    onChange={handleChange}
                    className="vp-range"
                  />
                </div>
                <div className="vp-slider-field">
                  <div className="vp-slider-head">
                    <label htmlFor="suit-summer">Summer Fit</label>
                    <span>{Math.round(parseFloat(formData.summerSuitability) * 100)}%</span>
                  </div>
                  <input
                    id="suit-summer"
                    type="range"
                    min="0"
                    max="1"
                    step="0.1"
                    name="summerSuitability"
                    value={formData.summerSuitability}
                    onChange={handleChange}
                    className="vp-range"
                  />
                </div>
                <div className="vp-slider-field">
                  <div className="vp-slider-head">
                    <label htmlFor="suit-monsoon">Monsoon Fit</label>
                    <span>{Math.round(parseFloat(formData.monsoonSuitability) * 100)}%</span>
                  </div>
                  <input
                    id="suit-monsoon"
                    type="range"
                    min="0"
                    max="1"
                    step="0.1"
                    name="monsoonSuitability"
                    value={formData.monsoonSuitability}
                    onChange={handleChange}
                    className="vp-range"
                  />
                </div>
              </div>

              <div className="vp-form-row-2">
                <div className="vp-field">
                  <label htmlFor="warn-rain" className="vp-label">Rainy Weather Warning</label>
                  <input
                    id="warn-rain"
                    type="text"
                    name="rainyWarning"
                    className="vp-input"
                    value={formData.rainyWarning}
                    onChange={handleChange}
                    placeholder="e.g. DANGEROUS: Steep rock gets slick"
                  />
                </div>
                <div className="vp-field">
                  <label htmlFor="warn-sun" className="vp-label">Sunny Weather Advisory</label>
                  <input
                    id="warn-sun"
                    type="text"
                    name="sunnyWarning"
                    className="vp-input"
                    value={formData.sunnyWarning}
                    onChange={handleChange}
                    placeholder="e.g. CAUTION: Carry 3L water"
                  />
                </div>
              </div>
            </div>

            <div className="vp-form-section">
              <h2>04 / Trail Telemetry &amp; Access Permits</h2>
              <div className="vp-form-row-3">
                <div className="vp-field">
                  <label htmlFor="meta-dist" className="vp-label">Distance (km)</label>
                  <input
                    id="meta-dist"
                    type="number"
                    step="0.1"
                    min="0"
                    name="distanceKm"
                    className="vp-input"
                    value={formData.distanceKm}
                    onChange={handleChange}
                    placeholder="e.g. 4.5"
                  />
                </div>
                <div className="vp-field">
                  <label htmlFor="meta-elev" className="vp-label">Elevation Gain (m)</label>
                  <input
                    id="meta-elev"
                    type="number"
                    min="0"
                    name="elevationGainM"
                    className="vp-input"
                    value={formData.elevationGainM}
                    onChange={handleChange}
                    placeholder="e.g. 420"
                  />
                </div>
                <div className="vp-field">
                  <label htmlFor="meta-dur" className="vp-label">Est. Duration (hrs)</label>
                  <input
                    id="meta-dur"
                    type="number"
                    step="0.5"
                    min="0.25"
                    name="durationHours"
                    className="vp-input"
                    value={formData.durationHours}
                    onChange={handleChange}
                    placeholder="e.g. 3.5"
                  />
                </div>
              </div>

              <div className="vp-form-row-2">
                <div className="vp-field">
                  <label htmlFor="meta-permit" className="vp-label">Forest / Heritage Permit</label>
                  <select
                    id="meta-permit"
                    name="permitRequired"
                    className="vp-select"
                    value={formData.permitRequired}
                    onChange={handleChange}
                  >
                    <option value="none">No permit required</option>
                    <option value="aranya-vihara">Aranya Vihara (Karnataka EcoTourism)</option>
                    <option value="local-forest-checkpost">Local Forest Checkpost</option>
                    <option value="asi-ticket">ASI Heritage Ticket</option>
                  </select>
                </div>
                <div className="vp-field">
                  <label htmlFor="meta-timings" className="vp-label">Entry Timings / Cutoff</label>
                  <input
                    id="meta-timings"
                    type="text"
                    name="entryTimings"
                    className="vp-input"
                    value={formData.entryTimings}
                    onChange={handleChange}
                    placeholder="e.g. 06:00 AM – 09:30 AM entry cutoff"
                  />
                </div>
              </div>

              <div className="vp-form-row-2">
                <label className="vp-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formData.parkingAvailable}
                    onChange={(e) => setFormData((prev) => ({ ...prev, parkingAvailable: e.target.checked }))}
                  />
                  Parking available near trailhead
                </label>
                <label className="vp-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formData.waterSource}
                    onChange={(e) => setFormData((prev) => ({ ...prev, waterSource: e.target.checked }))}
                  />
                  Drinking water available on site
                </label>
              </div>

              <div className="vp-field">
                <label htmlFor="meta-gpx" className="vp-label">Optional Hiking Path (.gpx file)</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  <input
                    id="meta-gpx"
                    type="file"
                    accept=".gpx,application/gpx+xml,text/xml"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setGpxError('');
                      try {
                        const text = await file.text();
                        const geo = parseGpxToGeoJson(text);
                        setTrailGeometry(geo);
                        const [firstLng, firstLat] = geo.coordinates[0];
                        setFormData((prev) => ({
                          ...prev,
                          lat: firstLat.toFixed(4),
                          lng: firstLng.toFixed(4),
                        }));
                      } catch (err) {
                        setGpxError(err.message || 'Invalid GPX file');
                      }
                    }}
                  />
                  {trailGeometry && (
                    <button
                      type="button"
                      className="vp-btn-secondary"
                      style={{ minHeight: 30, padding: '3px 10px', fontSize: 12 }}
                      onClick={() => setTrailGeometry(null)}
                    >
                      Clear GPX ({trailGeometry.coordinates.length} pts)
                    </button>
                  )}
                </div>
                {gpxError && <span className="vp-error-text">{gpxError}</span>}
              </div>
            </div>

            {submitError && (
              <div className="vp-alert vp-alert--danger" role="alert">
                <ShieldAlert size={16} aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, paddingTop: 8 }}>
              <Link to="/explore" className="vp-btn-secondary">Cancel</Link>
              <button type="submit" className="vp-btn-dark" disabled={submitting}>
                <Send size={15} aria-hidden="true" />
                <span>{submitting ? 'Publishing...' : 'Publish Coordinate'}</span>
              </button>
            </div>
          </form>

          <aside className="vp-add-aside">
            <div className="vp-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span className="vp-eyebrow vp-eyebrow--light">
                  <MapPin size={13} aria-hidden="true" /> Click Map to Pin
                </span>
                <button
                  type="button"
                  onClick={handleUseCurrentGps}
                  className="vp-btn-secondary"
                  style={{ minHeight: 32, padding: '4px 10px', fontSize: 11.5 }}
                >
                  <Crosshair size={12} aria-hidden="true" /> Use My GPS
                </button>
              </div>
              <p style={{ margin: '8px 0 12px', fontSize: 13, color: 'var(--vp-muted)' }}>
                Click anywhere around Bangalore to auto-fill latitude and longitude.
              </p>
              <FieldMap
                center={[parsedLat || 12.9716, parsedLng || 77.5946]}
                zoom={10}
                className="vp-pin-map"
                pinPosition={pinPosition}
                trailGeometry={trailGeometry}
                onMapClick={handleMapClick}
                onMapReady={(map) => {
                  mapInstanceRef.current = map;
                }}
              />
              <div style={{ marginTop: 10, fontSize: 12, fontWeight: 700, color: 'var(--vp-ink)' }}>
                Pinned: {formData.lat}° N, {formData.lng}° E
              </div>
            </div>

            <div className="vp-panel">
              <span className="vp-eyebrow vp-eyebrow--light">
                <PlusCircle size={13} aria-hidden="true" /> Live Card Preview
              </span>
              <div className="vp-preview-card" style={{ marginTop: 12 }}>
                <img src={formData.images[0] || DEFAULT_IMG} alt="Preview" />
                <div className="vp-preview-body">
                  <div style={{ display: 'flex', gap: 6 }}>
                    <span className="vp-badge vp-badge--category">
                      {formData.categoryId.replace('cat_', '')}
                    </span>
                    <span className="vp-badge vp-badge--verified">{formData.difficulty}</span>
                  </div>
                  <h3>{formData.name.trim() || 'Untitled Trail Spot'}</h3>
                  <p>{formData.description.trim() || 'Your route description will appear here as you type.'}</p>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
