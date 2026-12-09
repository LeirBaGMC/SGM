from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    service_name: str = "chatbot-service"
    database_url: str = "postgresql+psycopg://chatbot:cambia-esto@localhost:5432/chatbot"
    rabbitmq_url: str = "amqp://sgm:cambia-esto@localhost:5672/"
    environment: str = "development"
    # Servicios que el bot consulta en nombre del usuario (acciones).
    followup_url: str = "http://followup-service:3000"
    evidence_url: str = "http://evidence-service:3000"
    reports_url: str = "http://reports-service:3000"
    academic_url: str = "http://academic-service:3000"
    timeout_servicios: float = 5.0
    # n8n como cerebro opcional (vacío = solo reglas locales). Ver app/n8n.py.
    n8n_webhook_url: str = ""
    n8n_webhook_token: str = ""
    n8n_timeout: float = 15.0


settings = Settings()
