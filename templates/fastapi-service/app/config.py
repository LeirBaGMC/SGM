from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    service_name: str = "__SERVICE__"
    database_url: str = "postgresql+psycopg://__DB__:cambia-esto@localhost:5432/__DB__"
    rabbitmq_url: str = "amqp://sgm:cambia-esto@localhost:5672/"
    environment: str = "development"


settings = Settings()
