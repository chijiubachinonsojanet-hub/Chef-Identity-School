'use strict';
/* Long-running server for Docker / Railway / plain Node (`npm start`).
   On Vercel this file is not used: api/index.js serves the same app as a function. */

const app = require('./app');
const { PORT } = require('./lib/config');

app.listen(PORT, () => console.log(`CIHA site on http://localhost:${PORT}  ·  back office on /admin`));
