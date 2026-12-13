# Se construye desde la RAÍZ del repo: docker build -f services/chatbot-service/Dockerfile .
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 ENVIRONMENT=production SERVICE_NAME=chatbot-service
RUN apt-get update && apt-get install -y --no-install-recommends curl tzdata && rm -rf /var/lib/apt/lists/* \
 && useradd --create-home app
WORKDIR /app
COPY packages/py-common /tmp/py-common
COPY services/chatbot-service/requirements.txt .
RUN pip install --no-cache-dir /tmp/py-common -r requirements.txt && rm -rf /tmp/py-common
COPY --chown=app:app services/chatbot-service/ .
USER app
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=3 CMD curl -fsS http://localhost:3000/health || exit 1
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 3000 --proxy-headers"]
