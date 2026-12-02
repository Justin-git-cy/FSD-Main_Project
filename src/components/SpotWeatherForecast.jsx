import React from 'react';
import { Cloud, CloudFog, CloudRain, Droplets, Sun, Wind } from 'lucide-react';
import { useSpotWeather } from '../hooks/useViewPointQueries';
import './SpotWeatherForecast.css';

const SkyIcon = ({ sky, size = 16 }) => {
  if (sky === 'rainy') return <CloudRain size={size} aria-hidden="true" />;
  if (sky === 'misty') return <CloudFog size={size} aria-hidden="true" />;
  if (sky === 'overcast') return <Cloud size={size} aria-hidden="true" />;
  return <Sun size={size} aria-hidden="true" />;
};

const formatDay = (dateStr, idx) => {
  if (idx === 0) return 'Today';
  const dt = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-US', { weekday: 'short' });
};

export default function SpotWeatherForecast({ lat, lng, compact = false }) {
  const { data: weather, isLoading } = useSpotWeather(lat, lng);

  if (isLoading || !weather) {
    return compact ? null : (
      <div className="vp-panel">
        <span className="vp-eyebrow vp-eyebrow--light">Spot Micro-Climate</span>
        <p style={{ fontSize: 13, color: 'var(--vp-muted)', marginTop: 8 }}>
          Fetching coordinates forecast...
        </p>
      </div>
    );
  }

  if (compact) {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          fontSize: 11.5,
          fontWeight: 700,
          color: 'var(--vp-ink)',
          marginTop: 6,
        }}
      >
        <SkyIcon sky={weather.weather} size={13} />
        <span>
          {weather.live ? 'Live peak' : 'Seasonal'}: {weather.temperature} · {weather.weather}
          {weather.windKmh ? ` · ${Math.round(weather.windKmh)} km/h wind` : ''}
        </span>
      </span>
    );
  }

  const days = Array.isArray(weather.forecast) ? weather.forecast : [];

  return (
    <div className="vp-panel vp-spot-weather">
      <div>
        <span className="vp-eyebrow vp-eyebrow--light">
          {weather.live ? 'Live Micro-Climate' : 'Seasonal Outlook'}
        </span>
        <div className="vp-spot-weather-now" style={{ marginTop: 10 }}>
          <div>
            <div className="vp-spot-temp">{weather.temperature}</div>
            <div style={{ fontSize: 12, color: 'var(--vp-muted)', textTransform: 'capitalize', marginTop: 4 }}>
              {weather.weather} · {weather.season}
            </div>
          </div>
          <SkyIcon sky={weather.weather} size={28} />
        </div>
      </div>

      <div className="vp-spot-stats">
        {weather.humidity !== null && weather.humidity !== undefined && (
          <span><Droplets size={13} aria-hidden="true" /> {weather.humidity}% humidity</span>
        )}
        {weather.windKmh !== null && weather.windKmh !== undefined && (
          <span><Wind size={13} aria-hidden="true" /> {Math.round(weather.windKmh)} km/h wind</span>
        )}
      </div>

      {days.length > 0 && (
        <div className="vp-forecast-grid" aria-label="3-day trail forecast">
          {days.map((day, idx) => (
            <div
              key={day.date || idx}
              className={`vp-forecast-day${day.rainProb >= 50 ? ' is-wet' : ''}`}
            >
              <span className="vp-forecast-date">{formatDay(day.date, idx)}</span>
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <SkyIcon sky={day.sky} size={15} />
              </div>
              <span className="vp-forecast-temps">
                {day.tempMax}° / {day.tempMin}°
              </span>
              <span className="vp-forecast-rain">{day.rainProb}% rain</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
