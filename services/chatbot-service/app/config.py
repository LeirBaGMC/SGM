from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    service_name: str = "chatbot-service"
    database_url: str = "postgresql+psycopg://chatbot:cambia-esto@localhost:5432/chatbot"
    rabbitmq_url: str = "amqp://sgm:cambia-esto@localhost:5672/"
    environment: str = "development"


settings = Settings()
