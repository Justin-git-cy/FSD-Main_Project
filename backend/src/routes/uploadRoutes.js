const express = require('express');
const router = express.Router();
const { z } = require('zod');
const { getUploadConfig, createUploadSignature } = require('../controllers/uploadController');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const signatureSchema = {
  body: z.object({
    scope: z.enum(['trail', 'avatar']).default('trail'),
  }),
};

router.get('/config', getUploadConfig);
router.post('/signature', protect, validate(signatureSchema), createUploadSignature);

module.exports = router;
