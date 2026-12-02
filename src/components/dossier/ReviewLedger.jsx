import React from 'react';
import { Link } from 'react-router-dom';
import { MessageSquarePlus, Trash2 } from 'lucide-react';
import StarRating from '../StarRating';

export default function ReviewLedger({
  user,
  reviews,
  reviewRating,
  onRatingChange,
  reviewComment,
  onCommentChange,
  reviewStatus,
  submittingReview,
  onSubmitReview,
  onDeleteReview,
}) {
  return (
    <div className="vp-reviews-block">
      <span className="vp-eyebrow vp-eyebrow--light">
        <span className="vp-eyebrow-dot" /> 03 / Explorer Logs ({reviews.length})
      </span>
      <h2 className="vp-section-title">Community Reviews</h2>

      {user ? (
        <form className="vp-panel vp-review-form" onSubmit={onSubmitReview}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <span className="vp-label">Log your trail experience as @{user.username}</span>
            <StarRating
              rating={reviewRating}
              px={18}
              interactive
              showValue={false}
              onChange={onRatingChange}
            />
          </div>
          <div className="vp-field">
            <label htmlFor="review-comment" className="sr-only">Field observation</label>
            <textarea
              id="review-comment"
              className="vp-textarea"
              placeholder="Share trail condition, parking tips, water availability, or timing advice..."
              value={reviewComment}
              onChange={(e) => onCommentChange(e.target.value)}
            />
          </div>
          {reviewStatus.message && (
            <div className={`vp-alert vp-alert--${reviewStatus.type === 'ok' ? 'ok' : 'danger'}`}>
              <span>{reviewStatus.message}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="vp-btn-dark" disabled={submittingReview}>
              <MessageSquarePlus size={16} aria-hidden="true" />
              <span>{submittingReview ? 'Saving to MongoDB...' : 'Post Field Note'}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="vp-panel" style={{ margin: '18px 0 24px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 14, color: 'var(--vp-muted)' }}>
            Sign in with your Explorer account to post a review or condition update.
          </span>
          <Link to="/login" className="vp-btn-dark">Sign in to review</Link>
        </div>
      )}

      {reviews.length === 0 ? (
        <div className="vp-empty-state">
          <p>No explorer reviews logged for this coordinate yet. Be the first to add a condition report.</p>
        </div>
      ) : (
        <div className="vp-review-list">
          {reviews.map((rev) => {
            const author = rev.user || {};
            const canDeleteRev = Boolean(
              user &&
                (author._id === user.id ||
                  author.id === user.id ||
                  user.role === 'Admin')
            );
            return (
              <article className="vp-review-card" key={rev._id || rev.id}>
                <div className="vp-review-head">
                  <div className="vp-review-author">
                    <img
                      src={author.avatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${author.username || 'explorer'}`}
                      alt=""
                      width="34"
                      height="34"
                    />
                    <div>
                      <strong>{author.fullName || author.username || 'Explorer'}</strong>
                      <small>@{author.username || 'explorer'} · {author.role || 'Explorer'}</small>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <StarRating rating={rev.rating} px={13} />
                    {canDeleteRev && (
                      <button
                        type="button"
                        onClick={() => onDeleteReview(rev._id || rev.id)}
                        aria-label="Delete field note"
                        style={{
                          border: 0,
                          background: 'transparent',
                          color: 'var(--vp-muted)',
                          cursor: 'pointer',
                          padding: 4,
                        }}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="vp-review-comment">{rev.comment}</p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
