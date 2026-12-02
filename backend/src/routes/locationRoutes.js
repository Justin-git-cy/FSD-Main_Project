const express = require('express');
const router = express.Router();
const {
  getLocations,
  getLocationById,
  getNearbyLocations,
  createLocation,
  updateLocation,
  deleteLocation,
  upvoteLocation,
  verifyLocation,
  getRecommendations,
} = require('../controllers/locationController');
const { protect, optionalAuth, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  createLocationSchema,
  updateLocationSchema,
  verifyLocationSchema,
  recommendationsSchema,
} = require('../validators/schemas');

router.get('/', optionalAuth, getLocations);
router.post('/', protect, validate(createLocationSchema), createLocation);
router.post('/recommendations', optionalAuth, validate(recommendationsSchema), getRecommendations);
router.get('/:id/nearby', optionalAuth, getNearbyLocations);
router.get('/:id', optionalAuth, getLocationById);
router.put('/:id', protect, validate(updateLocationSchema), updateLocation);
router.delete('/:id', protect, deleteLocation);
router.patch('/:id/upvote', protect, upvoteLocation);
router.patch('/:id/verify', protect, requireRole('Pathfinder', 'Admin'), validate(verifyLocationSchema), verifyLocation);

module.exports = router;
