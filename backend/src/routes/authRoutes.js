const express = require('express');
const router = express.Router();
const {
  getAuthConfig,
  register,
  login,
  googleAuth,
  getMe,
  logout,
} = require('../controllers/authController');
const { protect } = require('../middleware/auth');

router.get('/config', getAuthConfig);
router.post('/register', register);
router.post('/login', login);
router.post('/google', googleAuth);
router.get('/me', protect, getMe);
router.post('/logout', logout);

module.exports = router;
