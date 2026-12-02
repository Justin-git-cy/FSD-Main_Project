const mongoose = require('mongoose');
const { User, Location } = require('../models');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');

// @desc    Get single public user profile by ID
// @route   GET /api/users/:id
exports.getUserById = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select(
    'username fullName role avatar bio createdAt'
  );
  if (!user) throw new ApiError(404, 'User not found');
  res.status(200).json(new ApiResponse(200, user, 'User fetched successfully'));
});

// @desc    Update authenticated user's profile
// @route   PUT /api/users/me
exports.updateMe = asyncHandler(async (req, res) => {
  const allowedFields = ['fullName', 'avatar', 'bio', 'theme'];
  const updates = {};
  for (const field of allowedFields) {
    if (req.body[field] !== undefined) {
      updates[field] =
        typeof req.body[field] === 'string' ? req.body[field].trim() : req.body[field];
    }
  }

  if (updates.fullName !== undefined && !updates.fullName) {
    throw new ApiError(400, 'Full name cannot be empty');
  }

  const user = await User.findByIdAndUpdate(req.user._id, updates, {
    new: true,
    runValidators: true,
  });

  if (!user) throw new ApiError(404, 'User not found');
  res.status(200).json(new ApiResponse(200, user, 'Profile updated successfully'));
});

// @desc    Update authenticated user's trail preferences & GPS anchor
// @route   PUT /api/users/me/preferences
exports.updateMyPreferences = asyncHandler(async (req, res) => {
  const { preferredCategories, preferredDifficulty, searchRadius, currentLocation } = req.body;

  const currentPrefs = req.user.preferences?.toObject
    ? req.user.preferences.toObject()
    : req.user.preferences || {};

  const nextPrefs = {
    preferredCategories:
      Array.isArray(preferredCategories) && preferredCategories.length > 0
        ? preferredCategories
        : currentPrefs.preferredCategories || ['cat_trekking', 'cat_abandoned', 'cat_historic'],
    preferredDifficulty:
      ['easy', 'medium', 'hard'].includes(preferredDifficulty)
        ? preferredDifficulty
        : currentPrefs.preferredDifficulty || 'medium',
    searchRadius:
      Number.isFinite(Number(searchRadius))
        ? Math.min(200, Math.max(10, Number(searchRadius)))
        : currentPrefs.searchRadius || 60,
    currentLocation: {
      lat:
        currentLocation && Number.isFinite(Number(currentLocation.lat))
          ? Number(currentLocation.lat)
          : currentPrefs.currentLocation?.lat ?? 12.974,
      lng:
        currentLocation && Number.isFinite(Number(currentLocation.lng))
          ? Number(currentLocation.lng)
          : currentPrefs.currentLocation?.lng ?? 77.601,
    },
  };

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { preferences: nextPrefs },
    { new: true, runValidators: true }
  );

  res.status(200).json(
    new ApiResponse(200, user.preferences, 'Preferences saved successfully')
  );
});

// @desc    Get authenticated user's saved/bookmarked locations
// @route   GET /api/users/me/saved
exports.getSavedLocations = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate({
    path: 'savedLocations',
    populate: [
      { path: 'category', select: 'name slug icon' },
      { path: 'createdBy', select: 'username fullName avatar role' },
    ],
  });

  res.status(200).json(
    new ApiResponse(200, user?.savedLocations || [], 'Saved locations fetched')
  );
});

// @desc    Toggle bookmark/save for a location (atomic array toggle)
// @route   POST /api/users/me/saved/:locationId
exports.toggleSavedLocation = asyncHandler(async (req, res) => {
  const { locationId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(locationId)) {
    throw new ApiError(400, 'Invalid location ID');
  }

  const locationExists = await Location.exists({ _id: locationId });
  if (!locationExists) {
    throw new ApiError(404, 'Location not found');
  }

  const locObjId = new mongoose.Types.ObjectId(locationId);
  const updatedUser = await User.findByIdAndUpdate(
    req.user._id,
    [
      {
        $set: {
          savedLocations: {
            $cond: [
              { $in: [locObjId, { $ifNull: ['$savedLocations', []] }] },
              { $setDifference: [{ $ifNull: ['$savedLocations', []] }, [locObjId]] },
              { $setUnion: [{ $ifNull: ['$savedLocations', []] }, [locObjId]] },
            ],
          },
        },
      },
    ],
    { new: true }
  );

  const savedIds = (updatedUser?.savedLocations || []).map((id) => id.toString());
  const isSaved = savedIds.includes(locationId.toString());

  res.status(200).json(
    new ApiResponse(
      200,
      {
        saved: isSaved,
        savedLocations: savedIds,
      },
      isSaved ? 'Saved to your trail ledger' : 'Removed from saved spots'
    )
  );
});
