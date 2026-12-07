from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    service_name: str = "reports-service"
    database_url: str = "postgresql+psycopg://reports:cambia-esto@localhost:5432/reports"
    rabbitmq_url: str = "amqp://sgm:cambia-esto@localhost:5672/"
    academic_url: str = "http://academic-service:3000"
    internal_token: str = ""
    parameters_ttl_seconds: int = 60
    environment: str = "development"


settings = Settings()
