"""
Root module for First Milestones ADK Agent.
Exports `root_agent` and agent factories.
"""

from first_milestones.config import default_settings, Settings
from first_milestones.agents.coordinator import create_coordinator_agent
from first_milestones.agents.equity_auditor import create_equity_auditor_agent

# Default root agent instance for ADK CLI / runtime discovery
root_agent = create_coordinator_agent(default_settings)

__all__ = [
    "root_agent",
    "create_coordinator_agent",
    "create_equity_auditor_agent",
    "default_settings",
    "Settings"
]
