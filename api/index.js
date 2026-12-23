'use strict';
/* Vercel Function entry point. vercel.json rewrites every request that is not a
   static file in public/ to this function; Express sees the original URL. */

module.exports = require('../app');
