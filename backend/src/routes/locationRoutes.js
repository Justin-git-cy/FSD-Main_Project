const express = require('express');
const router = express.Router();
const {
  getLocations,
  getLocationById,
  createLocation,
  updateLocation,
  deleteLocation,
  upvoteLocation,
  verifyLocation,
  getRecommendations,
} = require('../controllers/locationController');
const { protect, optionalAuth, requireRole } = require('../middleware/auth');

router.get('/', optionalAuth, getLocations);
router.post('/', protect, createLocation);
router.post('/recommendations', optionalAuth, getRecommendations);
router.get('/:id', optionalAuth, getLocationById);
router.put('/:id', protect, updateLocation);
router.delete('/:id', protect, deleteLocation);
router.patch('/:id/upvote', protect, upvoteLocation);
router.patch('/:id/verify', protect, requireRole('Pathfinder', 'Admin'), verifyLocation);

module.exports = router;
