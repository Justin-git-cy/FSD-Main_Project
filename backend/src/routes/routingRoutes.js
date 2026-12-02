const express = require('express');
const router = express.Router();
const { getRoadRoute } = require('../controllers/routingController');

router.get('/', getRoadRoute);

module.exports = router;
