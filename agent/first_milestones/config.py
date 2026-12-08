"""
Type-safe configuration and settings for First Milestones Early Intervention Triage Agent.
"""

import os
from dataclasses import dataclass
from pathlib import Path

# Load .env automatically if python-dotenv is present
try:
    from dotenv import load_dotenv
    # Look for .env in current directory, parent directory, and agent directory
    for env_path in [Path(".env"), Path("agent/.env"), Path(__file__).resolve().parent.parent / ".env"]:
        if env_path.is_file():
            load_dotenv(dotenv_path=env_path)
            break
except ImportError:
    pass

@dataclass
class Settings:
    project_id: str = (
        os.environ.get("PROJECT_ID")
        if os.environ.get("PROJECT_ID") not in (None, "", "your-gcp-project-id", "class-demo")
        else (os.environ.get("GOOGLE_CLOUD_PROJECT") or os.environ.get("BIGQUERY_PROJECT_ID") or "qwiklabs-gcp-00-9d0f65cb47af")
    )
    dataset_id: str = os.environ.get("A4I_DATASET") or os.environ.get("BIGQUERY_DATASET_ID", "a4i_early_intervention")
    target_state: str = (os.environ.get("A4I_STATE") or os.environ.get("TARGET_STATE", "MS")).upper()
    state_fips: str = os.environ.get("A4I_STATE_FIPS", "28")
    reservation: str = os.environ.get("A4I_GRAPH_RESERVATION", "a4i-graph")
    location: str = os.environ.get("A4I_LOCATION") or os.environ.get("BIGQUERY_LOCATION", "US")
    zero_vehicle_soft_radius_km: float = float(os.environ.get("ZERO_VEHICLE_SOFT_RADIUS_KM", "5.0"))
    aging_out_high_risk_months: int = int(os.environ.get("AGING_OUT_HIGH_RISK_MONTHS", "30"))
    aging_out_critical_months: int = int(os.environ.get("AGING_OUT_CRITICAL_MONTHS", "33"))
    model_name: str = os.environ.get("GEMINI_MODEL") or os.environ.get("GEMINI_MODEL_NAME", "gemini-2.5-pro")

    @property
    def dataset(self) -> str:
        return self.dataset_id
    
    @property
    def state_code(self) -> str:
        return self.target_state
    
    @property
    def gemini_model(self) -> str:
        return self.model_name

default_settings = Settings()
config = default_settings
AgentConfig = Settings
