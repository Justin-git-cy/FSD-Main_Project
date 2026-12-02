const express = require('express');
const router = express.Router();
const {
  getReviews,
  createReview,
  deleteReview,
} = require('../controllers/reviewController');
const { protect } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createReviewSchema } = require('../validators/schemas');

router.get('/', getReviews);
router.post('/', protect, validate(createReviewSchema), createReview);
router.delete('/:id', protect, deleteReview);

module.exports = router;
