const express = require('express');
const router = express.Router();
const { getLiveWeather } = require('../controllers/weatherController');

router.get('/', getLiveWeather);

module.exports = router;
