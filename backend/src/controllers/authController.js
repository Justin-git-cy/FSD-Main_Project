const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');
const { User } = require('../models');
const config = require('../config');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');
const { signToken, setAuthCookie, clearAuthCookie } = require('../middleware/auth');

const googleClient = config.googleClientId
  ? new OAuth2Client(config.googleClientId)
  : null;

const sanitizeUsername = (raw) => {
  const base = String(raw || 'explorer')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 24);
  return base || 'explorer';
};

const generateUniqueUsername = async (seed) => {
  const base = sanitizeUsername(seed);
  let candidate = base;
  let suffix = 1;
  while (await User.exists({ username: candidate })) {
    candidate = `${base}_${suffix}`;
    suffix += 1;
  }
  return candidate;
};

const formatUserResponse = (userDoc) => {
  const obj = userDoc.toJSON ? userDoc.toJSON() : { ...userDoc };
  delete obj.passwordHash;
  return obj;
};

// @desc    Public auth configuration (e.g., whether Google OAuth is enabled)
// @route   GET /api/auth/config
exports.getAuthConfig = asyncHandler(async (_req, res) => {
  res.status(200).json(
    new ApiResponse(
      200,
      {
        googleOAuthEnabled: Boolean(config.googleClientId),
        googleClientId: config.googleClientId || null,
      },
      'Auth configuration fetched'
    )
  );
});

// @desc    Register a new user with email & password
// @route   POST /api/auth/register
exports.register = asyncHandler(async (req, res) => {
  const { fullName, username, email, password } = req.body;

  if (!fullName || !fullName.trim()) {
    throw new ApiError(400, 'Full name is required');
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    throw new ApiError(400, 'A valid email address is required');
  }
  if (!password || String(password).length < 8) {
    throw new ApiError(400, 'Password must be at least 8 characters long');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existingEmail = await User.findOne({ email: normalizedEmail });
  if (existingEmail) {
    throw new ApiError(409, 'An account with this email already exists. Please sign in.');
  }

  let finalUsername;
  if (username && username.trim()) {
    finalUsername = sanitizeUsername(username.trim());
    if (finalUsername.length < 3) {
      throw new ApiError(400, 'Username must be at least 3 characters (letters, numbers, underscores)');
    }
    const existingUsername = await User.findOne({ username: finalUsername });
    if (existingUsername) {
      throw new ApiError(409, 'That username is already taken. Please choose another.');
    }
  } else {
    finalUsername = await generateUniqueUsername(normalizedEmail.split('@')[0]);
  }

  const passwordHash = await bcrypt.hash(String(password), 12);

  const user = await User.create({
    username: finalUsername,
    fullName: fullName.trim(),
    email: normalizedEmail,
    passwordHash,
    authProvider: 'local',
    role: 'Explorer',
    avatar: `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(finalUsername)}`,
    bio: '',
  });

  const token = signToken(user._id);
  setAuthCookie(res, token);

  res.status(201).json(
    new ApiResponse(
      201,
      { user: formatUserResponse(user), token },
      'Account created successfully'
    )
  );
});

// @desc    Sign in with email/username and password
// @route   POST /api/auth/login
exports.login = asyncHandler(async (req, res) => {
  const { identifier, email, username, password } = req.body;
  const loginKey = (identifier || email || username || '').trim().toLowerCase();

  if (!loginKey || !password) {
    throw new ApiError(400, 'Email or username and password are required');
  }

  const user = await User.findOne({
    $or: [{ email: loginKey }, { username: loginKey }],
  }).select('+passwordHash');

  if (!user) {
    throw new ApiError(401, 'Invalid credentials. Please check your email/username and password.');
  }

  if (!user.passwordHash) {
    throw new ApiError(
      400,
      'This account is linked with Google Sign-In. Please continue with Google.'
    );
  }

  const isMatch = await bcrypt.compare(String(password), user.passwordHash);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid credentials. Please check your email/username and password.');
  }

  const token = signToken(user._id);
  setAuthCookie(res, token);

  res.status(200).json(
    new ApiResponse(
      200,
      { user: formatUserResponse(user), token },
      'Signed in successfully'
    )
  );
});

// @desc    Sign in or register via Google OAuth ID Token (Google Identity Services)
// @route   POST /api/auth/google
exports.googleAuth = asyncHandler(async (req, res) => {
  const { credential } = req.body;

  if (!config.googleClientId || !googleClient) {
    throw new ApiError(
      503,
      'Google OAuth is not configured on the server. Set GOOGLE_CLIENT_ID in backend/.env.'
    );
  }

  if (!credential) {
    throw new ApiError(400, 'Google ID token credential is required');
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: config.googleClientId,
    });
    payload = ticket.getPayload();
  } catch (err) {
    throw new ApiError(401, 'Invalid or expired Google sign-in token. Please try again.');
  }

  if (!payload || !payload.email) {
    throw new ApiError(400, 'Google account did not provide a valid email address');
  }

  if (payload.email_verified !== true) {
    throw new ApiError(403, 'Google account email must be verified before signing in.');
  }

  const googleId = payload.sub;
  const email = payload.email.toLowerCase();
  const fullName = payload.name || email.split('@')[0];
  const picture = payload.picture || '';
  const emailVerified = true;

  let user = await User.findOne({ $or: [{ googleId }, { email }] });

  if (user) {
    let changed = false;
    if (!user.googleId) {
      user.googleId = googleId;
      user.authProvider = user.authProvider === 'local' ? 'both' : 'google';
      changed = true;
    }
    if (emailVerified && !user.emailVerified) {
      user.emailVerified = true;
      changed = true;
    }
    if (picture && (!user.avatar || user.avatar.includes('dicebear.com'))) {
      user.avatar = picture;
      changed = true;
    }
    if (changed) await user.save();
  } else {
    const uniqueUsername = await generateUniqueUsername(email.split('@')[0]);
    user = await User.create({
      username: uniqueUsername,
      fullName,
      email,
      googleId,
      authProvider: 'google',
      emailVerified,
      role: 'Explorer',
      avatar:
        picture ||
        `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(uniqueUsername)}`,
      bio: '',
    });
  }

  const token = signToken(user._id);
  setAuthCookie(res, token);

  res.status(200).json(
    new ApiResponse(
      200,
      { user: formatUserResponse(user), token },
      'Signed in with Google successfully'
    )
  );
});

// @desc    Get current authenticated user
// @route   GET /api/auth/me
exports.getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate({
    path: 'savedLocations',
    populate: [
      { path: 'category', select: 'name slug icon' },
      { path: 'createdBy', select: 'username fullName avatar role' },
    ],
  });

  res.status(200).json(new ApiResponse(200, formatUserResponse(user), 'Session active'));
});

// @desc    Sign out and clear session cookie
// @route   POST /api/auth/logout
exports.logout = asyncHandler(async (_req, res) => {
  clearAuthCookie(res);
  res.status(200).json(new ApiResponse(200, null, 'Signed out successfully'));
});
