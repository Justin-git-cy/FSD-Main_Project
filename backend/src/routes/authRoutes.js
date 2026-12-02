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
const { validate } = require('../middleware/validate');
const {
  registerSchema,
  loginSchema,
  googleAuthSchema,
} = require('../validators/schemas');

router.get('/config', getAuthConfig);
router.post('/register', validate(registerSchema), register);
router.post('/login', validate(loginSchema), login);
router.post('/google', validate(googleAuthSchema), googleAuth);
router.get('/me', protect, getMe);
router.post('/logout', logout);

module.exports = router;
