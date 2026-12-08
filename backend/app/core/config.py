"""Application settings loaded from environment variables."""

from __future__ import annotations
from pathlib import Path
from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed runtime settings for the Sekku backend."""

    app_name: str = Field(default="Sekku")
    app_env: str = Field(default="development")
    debug: bool = Field(default=True)
    host: str = Field(default="0.0.0.0")
    port: int = Field(default=8000)
    api_v1_prefix: str = Field(default="/api/v1")
    log_level: str = Field(default="INFO")
    log_json: bool = Field(default=False)
    allowed_origins: list[str] = Field(default_factory=lambda: ["*"])
    request_id_header: str = Field(default="X-Request-ID")
    gzip_minimum_size: int = Field(default=500)
    database_path: str = Field(default="./sekku.sqlite3")
    auth_secret_key: str = Field(default="change-me-in-production")
    auth_token_ttl_seconds: int = Field(default=604800)

    github_token: str | None = Field(default=None)
    github_api_base_url: str = Field(default="https://api.github.com")
    github_allowed_extensions: str = Field(default=".py,.js,.ts,.jsx,.tsx")
    github_skipped_paths: str = Field(default="node_modules,.git,build,dist")
    github_max_file_lines: int = Field(default=500)
    github_max_retries: int = Field(default=3)
    github_retry_delay_seconds: float = Field(default=1.0)

    chroma_persist_directory: str = Field(default="./.chroma")
    supabase_url: str | None = Field(default=None)
    supabase_key: str | None = Field(default=None)
    gemini_api_key: str | None = Field(default=None)
    gemini_model: str = Field(default="gemini-2.5-flash")
    gemini_temperature: float = Field(default=0.1)
    gemini_max_output_tokens: int = Field(default=8192)
    llm_providers: str = Field(default="gemini,ollama")
    ollama_base_url: str | None = Field(default="http://localhost:11434")
    ollama_model: str = Field(default="qwen3:8b")
    ollama_num_ctx: int = Field(default=16384)
    rag_embedding_model: str = Field(default="sentence-transformers/all-MiniLM-L6-v2")
    rag_chunk_size: int = Field(default=1000)
    rag_chunk_overlap: int = Field(default=200)
    rag_query_limit: int = Field(default=8)

    model_config = SettingsConfigDict(
        env_file=str(Path(__file__).parent.parent.parent / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a cached settings instance for the current process."""

    return Settings()
