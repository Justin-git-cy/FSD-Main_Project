const crypto = require('crypto');
const config = require('../config');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const ApiResponse = require('../utils/ApiResponse');

const isCloudinaryConfigured = () =>
  Boolean(
    config.cloudinary?.cloudName &&
      config.cloudinary?.apiKey &&
      config.cloudinary?.apiSecret
  );

// @desc    Check whether Cloudinary direct media uploads are configured
// @route   GET /api/uploads/config
exports.getUploadConfig = asyncHandler(async (_req, res) => {
  res.status(200).json(
    new ApiResponse(
      200,
      {
        enabled: isCloudinaryConfigured(),
        cloudName: config.cloudinary?.cloudName || null,
      },
      'Upload configuration fetched'
    )
  );
});

// @desc    Generate a short-lived signed Cloudinary upload signature
// @route   POST /api/uploads/signature
exports.createUploadSignature = asyncHandler(async (req, res) => {
  if (!isCloudinaryConfigured()) {
    throw new ApiError(
      503,
      'Direct media uploads are not configured on this server. Paste an https:// image URL instead.'
    );
  }

  const scope = req.body?.scope === 'avatar' ? 'avatars' : 'trails';
  const folder = `viewpoint/${scope}`;
  const timestamp = Math.floor(Date.now() / 1000);
  const transformation =
    scope === 'avatars'
      ? 'f_auto,q_auto,w_400,h_400,c_fill'
      : 'f_auto,q_auto,w_1600,c_limit';

  // Cloudinary signatures hash sorted key=value pairs concatenated with the API secret
  const paramsToSign = `folder=${folder}&timestamp=${timestamp}&transformation=${transformation}`;
  const signature = crypto
    .createHash('sha1')
    .update(`${paramsToSign}${config.cloudinary.apiSecret}`)
    .digest('hex');

  res.status(200).json(
    new ApiResponse(
      200,
      {
        cloudName: config.cloudinary.cloudName,
        apiKey: config.cloudinary.apiKey,
        timestamp,
        folder,
        transformation,
        signature,
      },
      'Upload signature generated'
    )
  );
});
