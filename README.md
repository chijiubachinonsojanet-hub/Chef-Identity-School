# Chef Identity Hospitality Academy (CIHA) — Website

*Education Beyond Seasoning.* · Port Harcourt, Rivers State, Nigeria

Static, responsive website for CIHA: food business education, culinary arts, hospitality management, research and professional development.

> **Status: draft.** Content, fees, programme structure and claims must be confirmed by CIHA leadership and approved before public launch.

## Structure

```
index.html          Single-page site (all sections)
css/style.css       Styles (burnt orange · white · deep charcoal · warm neutral)
js/main.js          Interactions: preloader, hero slideshow, scroll reveals,
                    school tabs, horizontal gallery, lightbox, WhatsApp line picker,
                    enquiry form (opens WhatsApp / email — no backend)
assets/img/         Photos and logo files (logo-full, logo-mark, white variants)
Dockerfile          nginx:alpine image serving the site
nginx.conf          gzip, caching and security headers
docker-compose.yml  Runs the site on http://localhost:8090
```

## Run locally

**Without Docker:** open `index.html` in a browser.

**With Docker:**

```bash
docker compose up -d --build   # start / rebuild → http://localhost:8090
docker compose down            # stop
```

## Before going live

- Confirm bootcamp fee, certificate claims, schools/academic structure, address and social handles
- Content-owner approval and brand review
- Replace the WhatsApp/email form with a real enquiry backend if needed
- Publish policy documents (handbook, refund, privacy, etc.) once approved
