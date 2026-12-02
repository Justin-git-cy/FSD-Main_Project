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
const { validate } = require('../middleware/validate');
const {
  updateProfileSchema,
  updatePreferencesSchema,
} = require('../validators/schemas');

router.put('/me', protect, validate(updateProfileSchema), updateMe);
router.put('/me/preferences', protect, validate(updatePreferencesSchema), updateMyPreferences);
router.get('/me/saved', protect, getSavedLocations);
router.post('/me/saved/:locationId', protect, toggleSavedLocation);
router.get('/:id', getUserById);

module.exports = router;
