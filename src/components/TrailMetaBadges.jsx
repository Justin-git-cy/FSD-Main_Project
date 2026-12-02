import React from 'react';
import {
  ArrowUpRight,
  Clock,
  Droplets,
  Footprints,
  Mountain,
  ParkingCircle,
  Ticket,
} from 'lucide-react';
import './TrailMetaBadges.css';

const PERMIT_LABELS = {
  'aranya-vihara': 'Aranya Vihara Forest Permit Required',
  'asi-ticket': 'ASI Heritage Entry Ticket',
  'local-forest-checkpost': 'Local Forest Checkpost Entry',
};

export default function TrailMetaBadges({ trailMeta, compact = false }) {
  if (!trailMeta) return null;

  const {
    distanceKm,
    elevationGainM,
    durationHours,
    permitRequired,
    permitUrl,
    entryTimings,
    parkingAvailable,
    waterSource,
  } = trailMeta;

  const hasMetrics =
    Number.isFinite(Number(distanceKm)) ||
    Number.isFinite(Number(elevationGainM)) ||
    Number.isFinite(Number(durationHours)) ||
    (permitRequired && permitRequired !== 'none');

  if (!hasMetrics) return null;

  const permitText = PERMIT_LABELS[permitRequired];

  return (
    <div className="vp-trail-meta-strip" aria-label="Trail telemetry and permits">
      {Number(distanceKm) > 0 && (
        <span className="vp-trail-pill">
          <Footprints size={12} aria-hidden="true" />
          {distanceKm} km
        </span>
      )}
      {Number(elevationGainM) > 0 && (
        <span className="vp-trail-pill">
          <Mountain size={12} aria-hidden="true" />
          +{elevationGainM} m gain
        </span>
      )}
      {Number(durationHours) > 0 && (
        <span className="vp-trail-pill">
          <Clock size={12} aria-hidden="true" />
          ~{durationHours} hr
        </span>
      )}
      {!compact && parkingAvailable !== undefined && (
        <span className="vp-trail-pill">
          <ParkingCircle size={12} aria-hidden="true" />
          {parkingAvailable ? 'Parking' : 'No parking'}
        </span>
      )}
      {!compact && waterSource !== undefined && (
        <span className="vp-trail-pill">
          <Droplets size={12} aria-hidden="true" />
          {waterSource ? 'Water available' : 'Carry water'}
        </span>
      )}
      {permitText && (
        permitUrl ? (
          <a
            href={permitUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="vp-trail-pill vp-trail-pill--permit"
          >
            <Ticket size={12} aria-hidden="true" />
            <span>{permitText}</span>
            <ArrowUpRight size={12} aria-hidden="true" />
          </a>
        ) : (
          <span className="vp-trail-pill vp-trail-pill--permit">
            <Ticket size={12} aria-hidden="true" />
            <span>{permitText}</span>
          </span>
        )
      )}
      {!compact && entryTimings && (
        <span className="vp-trail-timings">
          <Clock size={12} aria-hidden="true" />
          Entry window: {entryTimings}
        </span>
      )}
    </div>
  );
}
