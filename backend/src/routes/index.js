const express = require('express');
const router = express.Router();

const authRoutes = require('./authRoutes');
const userRoutes = require('./userRoutes');
const categoryRoutes = require('./categoryRoutes');
const locationRoutes = require('./locationRoutes');
const reviewRoutes = require('./reviewRoutes');
const weatherRoutes = require('./weatherRoutes');
const routingRoutes = require('./routingRoutes');
const uploadRoutes = require('./uploadRoutes');

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/categories', categoryRoutes);
router.use('/locations', locationRoutes);
router.use('/reviews', reviewRoutes);
router.use('/weather', weatherRoutes);
router.use('/routing', routingRoutes);
router.use('/uploads', uploadRoutes);

module.exports = router;
