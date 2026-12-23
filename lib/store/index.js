'use strict';
/* Picks the storage backend from the environment (see lib/config.js).
   If the configuration is invalid (e.g. on Vercel without Supabase/Blob
   variables) a stub is exported whose `configError` explains what is missing;
   the app then answers 503 with that message instead of crashing at start-up. */

const { storage } = require('../config');

function load() {
  if (storage.error) return { mode: storage.mode, configError: storage.error, init() {} };
  if (storage.mode === 'cloud') return require('./supabase')(storage);
  return require('./file');
}

const store = load();
store.configError = store.configError || null;
module.exports = store;
