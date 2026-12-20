# Image légère pour hébergement statique sur Coolify (derrière Cloudflare Tunnel)
FROM nginx:alpine

# Configuration Nginx optimisée (ES Modules, Web Worker, revalidation cache, /health)
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copie uniquement les fichiers nécessaires à l'exécution (aucun doc/script exposé)
COPY index.html /usr/share/nginx/html/index.html
COPY favicon.ico /usr/share/nginx/html/favicon.ico
COPY favicon.png /usr/share/nginx/html/favicon.png
COPY src/ /usr/share/nginx/html/src/
COPY styles/ /usr/share/nginx/html/styles/

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/health || exit 1
