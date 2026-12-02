import React from 'react';
import { ArrowUpRight, Navigation } from 'lucide-react';
import { buildGoogleMapsDirectionsUrl, formatDuration } from '../../utils/routing';

export default function RouteDirectionsPanel({
  userOrigin,
  selectedLoc,
  routeLoading,
  routeInfo,
  showSteps,
  onToggleSteps,
}) {
  return (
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
              onClick={onToggleSteps}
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
  );
}
