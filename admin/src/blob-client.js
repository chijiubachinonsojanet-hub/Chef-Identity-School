/* Source for admin/vendor/blob-client.js (built by `npm run build:admin`).
   Exposes Vercel Blob's browser upload function to the back office, which
   uploads images straight to Blob with a one-file token issued by the server. */
import { put } from '@vercel/blob/client';

window.CIHABlob = { put };
