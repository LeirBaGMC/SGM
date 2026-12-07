# API Gateway para AWS: la misma plantilla que en local, dentro de la imagen.
# Al arrancar, NGINX reemplaza ORIGIN_VERIFY_SECRET (y nada más) en la plantilla.
FROM nginx:1.27-alpine
ENV NGINX_ENVSUBST_FILTER=ORIGIN_VERIFY_SECRET
COPY templates /etc/nginx/templates
