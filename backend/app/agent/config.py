import os
from pathlib import Path
from dotenv import load_dotenv

# Ensure environment variables are loaded
load_dotenv(override=False)

# User-provided Gemini & Google Cloud Project Config
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "AQ.Ab8RN6KgWA_JI7Fa0eCDzmxSYbxppOgya2CgeXZdQRBbYTtZfQ")
GOOGLE_CLOUD_PROJECT = os.getenv("GOOGLE_CLOUD_PROJECT", "jave-505605")
GOOGLE_CLOUD_LOCATION = os.getenv("GOOGLE_CLOUD_LOCATION", "us-central1")
GEMINI_FLASH_MODEL = os.getenv("GEMINI_FLASH_MODEL", "gemini-2.0-flash")
