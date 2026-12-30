from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Validated at start-up, like the Node services' loadEnv()."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    port: int = 4200
    database_url: str
    internal_token: str = Field(min_length=16)
    # Only these domains count as official sources (suffix match).
    crawler_user_agent: str = "EduLaunchBot/0.1 (university final-year project; https://github.com/AzimAminz/EduLaunch)"
    # JPT ePanduan: read politely, one request every few seconds (Step 9).
    epanduan_base_url: str = "https://online.mohe.gov.my/epanduan"
    epanduan_delay_seconds: float = 4.0
    # Readers working side by side, each waiting epanduan_delay_seconds between its own requests.
    epanduan_readers: int = 3
    # Re-read every institution's ePanduan list once a week (off by default: turn on only where reading is allowed).
    epanduan_weekly_recheck: bool = False
    # JPK's public lists of accredited skills programmes on MySPIKE, read again once a week.
    myspike_base_url: str = "https://www.myspike.my"
    myspike_weekly_recheck: bool = True
    # The AI that places those courses in a field of study: any OpenAI-compatible address. Empty uses the local model.
    # Only public course names are sent. For Gemini: https://generativelanguage.googleapis.com/v1beta/openai
    sorting_url: str = ""
    sorting_key: str = ""
    sorting_model: str = ""
    # Ask AI: published facts come from the catalogue; answers from free models running on this machine (llama.cpp's
    # llama-server, OpenAI-compatible). Empty URLs switch Ask AI off; the rest of the service works without it.
    catalogue_url: str = "http://127.0.0.1:4101"
    llm_url: str = "http://127.0.0.1:8090"
    embedding_url: str = "http://127.0.0.1:8091"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
