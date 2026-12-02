const mongoose = require('mongoose');
const { Location, Category, Review } = require('../models');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const { calculateLocationScore, calculateDistance } = require('../utils/scoring');

const DEFAULT_FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=800&q=80';

const decorateLocation = (locDoc, user) => {
  const obj = locDoc.toObject ? locDoc.toObject() : { ...locDoc };
  const userId = user?._id?.toString();
  const upvotedBy = Array.isArray(obj.upvotedBy)
    ? obj.upvotedBy.map((id) => id.toString())
    : [];
  const savedIds = Array.isArray(user?.savedLocations)
    ? user.savedLocations.map((id) => id.toString())
    : [];

  delete obj.upvotedBy;

  return {
    ...obj,
    hasUpvoted: userId ? upvotedBy.includes(userId) : false,
    isSaved: userId ? savedIds.includes(obj._id.toString()) : false,
  };
};

// @desc    Get all locations (with optional filters & pagination)
// @route   GET /api/locations
// @query   ?category=<id|slug>&status=verified|pending|rejected&difficulty=easy|medium|hard&search=<text>&sort=upvotes|name|rating|newest&page=1&limit=50
exports.getLocations = asyncHandler(async (req, res) => {
  const { category, status, difficulty, search, sort, page, limit } = req.query;

  const filter = {};
  if (category && category !== 'all') {
    if (mongoose.Types.ObjectId.isValid(category)) {
      filter.category = category;
    } else {
      const slug = String(category).replace(/^cat_/, '');
      const catDoc = await Category.findOne({ slug });
      if (catDoc) filter.category = catDoc._id;
    }
  }
  if (status && status !== 'all') {
    filter.verificationStatus = status;
  } else {
    // Hide rejected spots from default public listings unless explicitly requested
    filter.verificationStatus = { $ne: 'rejected' };
  }
  if (difficulty && ['easy', 'medium', 'hard'].includes(difficulty)) {
    filter.difficulty = difficulty;
  }
  if (search && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { description: { $regex: escaped, $options: 'i' } },
    ];
  }

  let sortOption = { upvotes: -1 };
  if (sort === 'name') sortOption = { name: 1 };
  if (sort === 'rating') sortOption = { rating: -1 };
  if (sort === 'newest') sortOption = { createdAt: -1 };

  const hasPagination = limit !== undefined || page !== undefined;
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = limit !== undefined ? Math.min(100, Math.max(1, parseInt(limit, 10) || 20)) : null;

  let query = Location.find(filter)
    .populate('category', 'name slug icon')
    .populate('createdBy', 'username fullName avatar role')
    .sort(sortOption);

  let total;
  if (hasPagination && limitNum) {
    total = await Location.countDocuments(filter);
    query = query.skip((pageNum - 1) * limitNum).limit(limitNum);
  }

  const locations = await query;
  const decorated = locations.map((loc) => decorateLocation(loc, req.user));
  const resolvedTotal = total !== undefined ? total : decorated.length;
  const resolvedLimit = limitNum || resolvedTotal || 1;
  const meta = {
    total: resolvedTotal,
    page: pageNum,
    limit: resolvedLimit,
    hasMore: hasPagination && limitNum ? pageNum * limitNum < resolvedTotal : false,
  };

  res.status(200).json(new ApiResponse(200, decorated, 'Locations fetched successfully', meta));
});

// @desc    Get single location by ID or fallback slug/name
// @route   GET /api/locations/:id
exports.getLocationById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  let location = null;

  if (mongoose.Types.ObjectId.isValid(id)) {
    location = await Location.findById(id)
      .populate('category', 'name slug icon')
      .populate('createdBy', 'username fullName avatar role');
  } else {
    const cleanQuery = String(id).replace(/^loc_/, '').replace(/[-_]+/g, ' ').trim();
    const escaped = cleanQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    location = await Location.findOne({
      name: { $regex: escaped, $options: 'i' },
    })
      .populate('category', 'name slug icon')
      .populate('createdBy', 'username fullName avatar role');
  }

  if (!location) throw new ApiError(404, 'Location not found');
  res
    .status(200)
    .json(
      new ApiResponse(200, decorateLocation(location, req.user), 'Location fetched successfully')
    );
});

// @desc    Create a new location (authenticated)
// @route   POST /api/locations
exports.createLocation = asyncHandler(async (req, res) => {
  const {
    name,
    description,
    category,
    categoryId: catInput,
    difficulty,
    lat,
    lng,
    images,
    bestSeason,
    seasonalSuitability,
    weatherWarnings,
    trailMeta,
    trailGeometry,
  } = req.body;

  if (!name || !name.trim()) throw new ApiError(400, 'Location name is required');
  if (!description || !description.trim()) throw new ApiError(400, 'Description is required');

  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
    throw new ApiError(400, 'Valid latitude is required');
  }
  if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
    throw new ApiError(400, 'Valid longitude is required');
  }

  let resolvedCat = category || catInput;
  if (!resolvedCat || !mongoose.Types.ObjectId.isValid(resolvedCat)) {
    const slug = String(resolvedCat || 'trekking').replace(/^cat_/, '');
    const foundCat = await Category.findOne({ slug });
    if (foundCat) {
      resolvedCat = foundCat._id;
    } else {
      const anyCat = await Category.findOne();
      if (!anyCat) throw new ApiError(400, 'No valid category exists');
      resolvedCat = anyCat._id;
    }
  }

  const canAutoVerify = ['Pathfinder', 'Admin'].includes(req.user.role);
  const cleanedImages = Array.isArray(images)
    ? images.map((url) => String(url || '').trim()).filter(Boolean)
    : [];

  const location = await Location.create({
    name: name.trim(),
    description: description.trim(),
    category: resolvedCat,
    difficulty: ['easy', 'medium', 'hard'].includes(difficulty) ? difficulty : 'medium',
    lat: latNum,
    lng: lngNum,
    images: cleanedImages.length > 0 ? cleanedImages : [DEFAULT_FALLBACK_IMAGE],
    bestSeason: ['Summer', 'Monsoon', 'Winter'].includes(bestSeason) ? bestSeason : 'Winter',
    seasonalSuitability: seasonalSuitability || { summer: 0.5, monsoon: 0.5, winter: 0.9 },
    weatherWarnings: weatherWarnings || {},
    ...(trailMeta ? { trailMeta } : {}),
    ...(trailGeometry ? { trailGeometry } : {}),
    createdBy: req.user._id,
    verificationStatus: canAutoVerify ? 'verified' : 'pending',
    rating: null,
    reviewCount: 0,
    upvotes: 0,
    upvotedBy: [],
  });

  const populated = await Location.findById(location._id)
    .populate('category', 'name slug icon')
    .populate('createdBy', 'username fullName avatar role');

  res
    .status(201)
    .json(
      new ApiResponse(201, decorateLocation(populated, req.user), 'Location created successfully')
    );
});

// @desc    Update a location (owner, Pathfinder, or Admin)
// @route   PUT /api/locations/:id
exports.updateLocation = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid location ID');
  }

  const location = await Location.findById(id);
  if (!location) throw new ApiError(404, 'Location not found');

  const isOwner = location.createdBy.toString() === req.user._id.toString();
  const isPrivileged = ['Pathfinder', 'Admin'].includes(req.user.role);
  if (!isOwner && !isPrivileged) {
    throw new ApiError(403, 'You do not have permission to edit this location');
  }

  const updatable = [
    'name',
    'description',
    'difficulty',
    'lat',
    'lng',
    'images',
    'bestSeason',
    'seasonalSuitability',
    'weatherWarnings',
    'trailMeta',
    'trailGeometry',
  ];
  for (const field of updatable) {
    if (req.body[field] !== undefined) {
      location[field] = req.body[field];
    }
  }

  await location.save();
  const populated = await Location.findById(location._id)
    .populate('category', 'name slug icon')
    .populate('createdBy', 'username fullName avatar role');

  res
    .status(200)
    .json(
      new ApiResponse(200, decorateLocation(populated, req.user), 'Location updated successfully')
    );
});

// @desc    Delete a location (owner or Admin)
// @route   DELETE /api/locations/:id
exports.deleteLocation = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid location ID');
  }

  const location = await Location.findById(id);
  if (!location) throw new ApiError(404, 'Location not found');

  const isOwner = location.createdBy.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'Admin';
  if (!isOwner && !isAdmin) {
    throw new ApiError(403, 'Only the creator or an admin can delete this location');
  }

  await Promise.all([
    Location.findByIdAndDelete(id),
    Review.deleteMany({ location: id }),
  ]);

  res.status(200).json(new ApiResponse(200, { id }, 'Location deleted successfully'));
});

// @desc    Toggle upvote on a location (authenticated, atomic deduplication per user)
// @route   PATCH /api/locations/:id/upvote
exports.upvoteLocation = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid location ID');
  }

  const userObjId = req.user._id;
  const updated = await Location.findByIdAndUpdate(
    id,
    [
      {
        $set: {
          upvotedBy: {
            $cond: [
              { $in: [userObjId, { $ifNull: ['$upvotedBy', []] }] },
              { $setDifference: [{ $ifNull: ['$upvotedBy', []] }, [userObjId]] },
              { $setUnion: [{ $ifNull: ['$upvotedBy', []] }, [userObjId]] },
            ],
          },
        },
      },
      {
        $set: {
          upvotes: { $size: '$upvotedBy' },
        },
      },
    ],
    { new: true }
  )
    .populate('category', 'name slug icon')
    .populate('createdBy', 'username fullName avatar role');

  if (!updated) throw new ApiError(404, 'Location not found');

  const decorated = decorateLocation(updated, req.user);

  res.status(200).json(
    new ApiResponse(
      200,
      decorated,
      decorated.hasUpvoted ? 'Upvote recorded' : 'Upvote removed'
    )
  );
});

// @desc    Verify or reject a pending location (Pathfinder / Admin only)
// @route   PATCH /api/locations/:id/verify
exports.verifyLocation = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid location ID');
  }

  const nextStatus = req.body?.status === 'rejected' ? 'rejected' : 'verified';

  const location = await Location.findByIdAndUpdate(
    id,
    { verificationStatus: nextStatus },
    { new: true }
  )
    .populate('category', 'name slug icon')
    .populate('createdBy', 'username fullName avatar role');

  if (!location) throw new ApiError(404, 'Location not found');
  res.status(200).json(
    new ApiResponse(
      200,
      decorateLocation(location, req.user),
      nextStatus === 'verified' ? 'Location verified' : 'Location rejected'
    )
  );
});

// @desc    Get recommended locations based on user preferences + weather
// @route   POST /api/locations/recommendations
exports.getRecommendations = asyncHandler(async (req, res) => {
  const { preferences, weather } = req.body;

  if (!preferences || !weather) {
    throw new ApiError(400, 'Preferences and weather data are required');
  }

  const locations = await Location.find({ verificationStatus: 'verified' })
    .populate('category', 'name slug icon')
    .populate('createdBy', 'username fullName avatar role');

  const scored = locations
    .map((loc) => {
      const decorated = decorateLocation(loc, req.user);
      const scoring = calculateLocationScore(decorated, preferences, weather);
      return { ...decorated, ...scoring };
    })
    .sort((a, b) => b.score - a.score);

  res.status(200).json(new ApiResponse(200, scored, 'Recommendations generated'));
});

// @desc    Get nearest verified locations using MongoDB 2dsphere $geoNear index
// @route   GET /api/locations/:id/nearby?maxKm=80&limit=3
exports.getNearbyLocations = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const maxKm = Math.min(300, Math.max(1, Number(req.query.maxKm) || 80));
  const limit = Math.min(20, Math.max(1, parseInt(req.query.limit, 10) || 3));

  let anchor = null;
  if (mongoose.Types.ObjectId.isValid(id)) {
    anchor = await Location.findById(id).select('_id lat lng');
  } else {
    const cleanQuery = String(id).replace(/^loc_/, '').replace(/[-_]+/g, ' ').trim();
    const escaped = cleanQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    anchor = await Location.findOne({ name: { $regex: escaped, $options: 'i' } }).select(
      '_id lat lng'
    );
  }
  if (!anchor) throw new ApiError(404, 'Location not found');

  let results = [];
  try {
    const agg = await Location.aggregate([
      {
        $geoNear: {
          near: { type: 'Point', coordinates: [anchor.lng, anchor.lat] },
          distanceField: 'distanceMeters',
          maxDistance: maxKm * 1000,
          query: { _id: { $ne: anchor._id }, verificationStatus: 'verified' },
          spherical: true,
        },
      },
      { $limit: limit },
    ]);

    if (agg.length > 0) {
      const populated = await Location.populate(agg, [
        { path: 'category', select: 'name slug icon' },
        { path: 'createdBy', select: 'username fullName avatar role' },
      ]);
      results = populated.map((doc) => ({
        ...decorateLocation(doc, req.user),
        distanceKm: Math.round((doc.distanceMeters / 1000) * 10) / 10,
      }));
    }
  } catch {
    // Fallback below if collection hasn't had geo points backfilled yet
  }

  if (results.length === 0) {
    const fallbackDocs = await Location.find({
      _id: { $ne: anchor._id },
      verificationStatus: 'verified',
    })
      .populate('category', 'name slug icon')
      .populate('createdBy', 'username fullName avatar role');

    results = fallbackDocs
      .map((doc) => ({
        ...decorateLocation(doc, req.user),
        distanceKm:
          Math.round(calculateDistance(anchor.lat, anchor.lng, doc.lat, doc.lng) * 10) / 10,
      }))
      .filter((doc) => doc.distanceKm <= maxKm)
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, limit);
  }

  res.status(200).json(new ApiResponse(200, results, 'Nearby locations fetched'));
});
