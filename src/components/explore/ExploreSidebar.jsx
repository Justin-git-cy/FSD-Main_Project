import React from 'react';
import { Compass, Search, ShieldAlert } from 'lucide-react';
import { getActiveWeatherWarning } from '../../utils/scoring';
import StarRating from '../StarRating';

export default function ExploreSidebar({
  mobileView,
  searchQuery,
  onSearchChange,
  categoryFilter,
  onCategoryChange,
  statusFilter,
  onStatusChange,
  sortBy,
  onSortChange,
  filteredLocs,
  loading,
  errorMsg,
  onRetry,
  selectedLoc,
  onSelectLoc,
  climate,
}) {
  return (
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
            onChange={(e) => onSearchChange(e.target.value)}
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
              onClick={() => onCategoryChange(cat.id)}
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
              onChange={(e) => onStatusChange(e.target.value)}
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
              onChange={(e) => onSortChange(e.target.value)}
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
            <button type="button" className="vp-btn-secondary" onClick={onRetry}>
              Retry
            </button>
          </div>
        ) : filteredLocs.length === 0 ? (
          <div className="vp-empty-state" style={{ padding: 28 }}>
            <Compass size={26} />
            <p>No locations match your active search and filters.</p>
          </div>
        ) : (
          filteredLocs.map((loc) => {
            const locWarning = getActiveWeatherWarning(loc, climate);
            const isSevere =
              locWarning && (locWarning.includes('DANGEROUS') || locWarning.includes('CRITICAL'));

            return (
              <button
                key={loc.id}
                type="button"
                onClick={() => onSelectLoc(loc)}
                className={`vp-explore-card${selectedLoc?.id === loc.id ? ' is-selected' : ''}`}
              >
                <div className="vp-explore-card-top">
                  <h2>{loc.name}</h2>
                  <span className="vp-badge vp-badge--category">
                    {loc.categoryId.replace('cat_', '')}
                  </span>
                </div>
                <p>{loc.description}</p>
                {locWarning && (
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
                )}
                <div className="vp-explore-card-foot">
                  <StarRating rating={loc.rating} px={12} />
                  <span>{loc.distanceKm} km · {loc.upvotes} votes</span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
