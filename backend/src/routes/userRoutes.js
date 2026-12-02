const express = require('express');
const router = express.Router();
const {
  getUserById,
  updateMe,
  updateMyPreferences,
  getSavedLocations,
  toggleSavedLocation,
} = require('../controllers/userController');
const { protect } = require('../middleware/auth');

router.put('/me', protect, updateMe);
router.put('/me/preferences', protect, updateMyPreferences);
router.get('/me/saved', protect, getSavedLocations);
router.post('/me/saved/:locationId', protect, toggleSavedLocation);
router.get('/:id', getUserById);

module.exports = router;
