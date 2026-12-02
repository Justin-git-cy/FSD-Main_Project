/**
 * Idempotent non-destructive backfill script to populate `geo` (GeoJSON Point)
 * and curated `trailMeta` on existing Location documents without deleting data.
 *
 * Usage: cd backend && node src/seeds/backfillGeoAndMeta.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { Location } = require('../models');
const { BANGALORE_TRAIL_META, BANGALORE_TRAIL_GEOMETRY } = require('./trailMetaCatalog');

const runBackfill = async () => {
  try {
    await connectDB();
    const locations = await Location.find({});
    let updatedCount = 0;

    for (const loc of locations) {
      let dirty = false;
      if (
        !loc.geo ||
        !Array.isArray(loc.geo.coordinates) ||
        loc.geo.coordinates.length !== 2
      ) {
        loc.geo = { type: 'Point', coordinates: [loc.lng, loc.lat] };
        dirty = true;
      }

      const catalogMeta = BANGALORE_TRAIL_META[loc.name];
      if (catalogMeta && (!loc.trailMeta || !loc.trailMeta.distanceKm)) {
        loc.trailMeta = catalogMeta;
        dirty = true;
      }

      const catalogGeo = BANGALORE_TRAIL_GEOMETRY[loc.name];
      if (catalogGeo && (!loc.trailGeometry || !loc.trailGeometry.coordinates?.length)) {
        loc.trailGeometry = catalogGeo;
        dirty = true;
      }

      if (dirty) {
        await loc.save();
        updatedCount += 1;
      }
    }

    await Location.syncIndexes();
    console.log(`Backfill complete: ${updatedCount}/${locations.length} locations updated, indexes synced.`);
    await mongoose.connection.close();
    process.exit(0);
  } catch (err) {
    console.error('Backfill failed:', err);
    process.exit(1);
  }
};

runBackfill();
