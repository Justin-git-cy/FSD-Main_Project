const mongoose = require('mongoose');
const { Review, Location, User } = require('../models');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');

const syncLocationRating = async (locationId) => {
  const [stats] = await Review.aggregate([
    { $match: { location: new mongoose.Types.ObjectId(locationId) } },
    {
      $group: {
        _id: '$location',
        avgRating: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  if (!stats || stats.count === 0) {
    await Location.findByIdAndUpdate(locationId, { rating: null, reviewCount: 0 });
    return;
  }

  await Location.findByIdAndUpdate(locationId, {
    rating: Math.round(stats.avgRating * 10) / 10,
    reviewCount: stats.count,
  });
};

// @desc    Get reviews for a location or by a user
// @route   GET /api/reviews?locationId=<id>&userId=<id>
exports.getReviews = asyncHandler(async (req, res) => {
  const { locationId, userId } = req.query;
  const filter = {};

  if (locationId) {
    if (mongoose.Types.ObjectId.isValid(locationId)) {
      filter.location = locationId;
    } else {
      return res.status(200).json(new ApiResponse(200, [], 'Reviews fetched successfully'));
    }
  }

  if (userId) {
    if (mongoose.Types.ObjectId.isValid(userId)) {
      filter.user = userId;
    } else {
      const userDoc = await User.findOne({ username: String(userId).toLowerCase() });
      if (userDoc) filter.user = userDoc._id;
      else return res.status(200).json(new ApiResponse(200, [], 'Reviews fetched successfully'));
    }
  }

  const reviews = await Review.find(filter)
    .populate('user', 'username fullName avatar role')
    .populate('location', 'name difficulty bestSeason')
    .sort({ createdAt: -1 });

  res.status(200).json(new ApiResponse(200, reviews, 'Reviews fetched successfully'));
});

// @desc    Add or update authenticated user's review for a location
// @route   POST /api/reviews
exports.createReview = asyncHandler(async (req, res) => {
  const { location, rating, comment } = req.body;

  if (!location || !rating || !comment || !comment.trim()) {
    throw new ApiError(400, 'Location, rating, and comment are required');
  }

  const ratingNum = Number(rating);
  if (!Number.isFinite(ratingNum) || ratingNum < 1 || ratingNum > 5) {
    throw new ApiError(400, 'Rating must be between 1 and 5');
  }

  if (!mongoose.Types.ObjectId.isValid(location)) {
    throw new ApiError(400, 'Invalid location ID');
  }

  const loc = await Location.findById(location);
  if (!loc) throw new ApiError(404, 'Location not found');

  const review = await Review.findOneAndUpdate(
    { location: loc._id, user: req.user._id },
    { rating: ratingNum, comment: comment.trim() },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );

  await syncLocationRating(loc._id);

  const populated = await Review.findById(review._id)
    .populate('user', 'username fullName avatar role')
    .populate('location', 'name difficulty bestSeason');

  res.status(201).json(new ApiResponse(201, populated, 'Field review saved successfully'));
});

// @desc    Delete a review (author or Admin)
// @route   DELETE /api/reviews/:id
exports.deleteReview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid review ID');
  }

  const review = await Review.findById(id);
  if (!review) throw new ApiError(404, 'Review not found');

  const isOwner = review.user.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'Admin';
  if (!isOwner && !isAdmin) {
    throw new ApiError(403, 'You can only delete your own reviews');
  }

  const locationId = review.location;
  await Review.findByIdAndDelete(id);
  await syncLocationRating(locationId);

  res.status(200).json(new ApiResponse(200, { id }, 'Review deleted successfully'));
});
