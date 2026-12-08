"""
Top-level agent module for ADK discovery when running directly inside the agent/ folder.
"""

from first_milestones.agents.coordinator import create_coordinator_agent
from first_milestones.config import default_settings

root_agent = create_coordinator_agent(default_settings)

__all__ = ["root_agent"]
