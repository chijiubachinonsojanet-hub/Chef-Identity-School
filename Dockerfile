# Chef Identity Hospitality Academy (CIHA) website: static site served by nginx
FROM nginx:1.27-alpine

# Custom server config (gzip, caching, security headers)
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Site files
COPY index.html /usr/share/nginx/html/
COPY css/ /usr/share/nginx/html/css/
COPY js/ /usr/share/nginx/html/js/
COPY assets/ /usr/share/nginx/html/assets/

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
