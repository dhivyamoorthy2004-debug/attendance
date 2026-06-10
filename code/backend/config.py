"""
Application configuration loaded from .env via pydantic-settings.
Edit config.py to change model defaults or application-level constants.
"""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # ------------------------------------------------------------------ #
    # LLM / LiteLLM
    # ------------------------------------------------------------------ #
    OPENAI_BASE_URL: str = "http://127.0.0.1:1234/v1"
    OPENAI_API_KEY: str = "123"

    # Default model sent to LiteLLM.
    # Prefix "openai/" makes LiteLLM route to the OpenAI-compatible endpoint.
    DEFAULT_MODEL: str = "openai/google/gemma-4-e4b"

    # ------------------------------------------------------------------ #
    # Database
    # ------------------------------------------------------------------ #
    DB_USERNAME: str = "postgres"
    DB_PASSWORD: str = "AshokKrishna333"
    DB_HOST_NAME: str = "localhost"
    DB_DATABASE_NAME: str = "postgres"

    # ------------------------------------------------------------------ #
    # Application
    # ------------------------------------------------------------------ #
    APP_NAME: str = "Personal Assistant"
    DEBUG: bool = True

    # ------------------------------------------------------------------ #
    # CORS
    # ------------------------------------------------------------------ #
    CORS_ORIGINS: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    @property
    def DATABASE_URL(self) -> str:
        return (
            f"postgresql+asyncpg://{self.DB_USERNAME}:{self.DB_PASSWORD}"
            f"@{self.DB_HOST_NAME}/{self.DB_DATABASE_NAME}"
        )


settings = Settings()
