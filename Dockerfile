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

# Modules et styles rangés dans un dossier nommé d'après leur contenu : chaque mise à jour change toutes les adresses,
# donc aucun ancien fichier gardé par un navigateur ou par Cloudflare ne peut resservir (les imports sont relatifs)
RUN set -e; cd /usr/share/nginx/html; \
    empreinte=$(find src styles -type f | LC_ALL=C sort | xargs sha1sum | sha1sum | cut -c1-12); \
    mkdir "v-$empreinte"; \
    mv src styles "v-$empreinte/"; \
    sed -i -E "s#(href|src)=\"(\./)?(src|styles)/#\1=\"v-$empreinte/\3/#" index.html; \
    grep -q "src=\"v-$empreinte/src/main.js\"" index.html; \
    ! grep -qE "(href|src)=\"(\./)?(src|styles)/" index.html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/health || exit 1
