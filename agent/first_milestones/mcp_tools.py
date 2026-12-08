"""
Managed MCP Toolset connection for BigQuery remote endpoint.
Connects to https://bigquery.googleapis.com/mcp using Application Default Credentials
and streamable HTTP connection headers.
"""

import os
import logging
from typing import Any, Dict, Optional

logger = logging.getLogger(__name__)

_CACHED_TOOLSET = None
_CHECKED_CREDENTIALS = False

def _get_auth_headers(readonly_context: Any = None) -> Dict[str, str]:
    """
    Dynamically generates OAuth Bearer token and project headers for the BigQuery MCP server.
    Called on session creation and token refresh by ADK McpToolset.
    """
    token = None
    project_id = os.environ.get("PROJECT_ID") or os.environ.get("GOOGLE_CLOUD_PROJECT")

    try:
        import google.auth
        import google.auth.transport.requests
        credentials, detected_proj = google.auth.default(
            scopes=["https://www.googleapis.com/auth/bigquery"]
        )
        if not credentials.valid:
            credentials.refresh(google.auth.transport.requests.Request())
        token = credentials.token
        if not project_id or project_id in ("your-gcp-project-id", "class-demo"):
            project_id = detected_proj
    except Exception as e:
        logger.debug(f"Could not refresh ADC for MCP header provider: {e}")

    headers: Dict[str, str] = {
        "Accept": "application/json, text/event-stream"
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if project_id and project_id not in ("your-gcp-project-id", "class-demo"):
        headers["x-goog-user-project"] = project_id

    return headers

def get_bigquery_mcp_toolset() -> Optional[Any]:
    """
    Instantiates an ADK McpToolset connecting to Google's managed remote
    BigQuery MCP server: https://bigquery.googleapis.com/mcp.
    
    Provides standard tools:
    - execute_sql_readonly: Run read-only queries against BigQuery datasets
    - list_dataset_ids: Discover available BigQuery datasets
    - get_dataset_info: Inspect dataset metadata and location
    - list_table_ids: List tables in a dataset
    - get_table_info: Inspect table schema, row counts, and partitioning
    """
    global _CACHED_TOOLSET, _CHECKED_CREDENTIALS
    if _CHECKED_CREDENTIALS:
        return _CACHED_TOOLSET

    _CHECKED_CREDENTIALS = True
    
    # Fast check: If no credentials path and no gcloud config, avoid metadata timeout
    cred_path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS")
    has_gcloud = os.path.exists(os.path.expanduser("~/.config/gcloud/application_default_credentials.json"))
    if not cred_path and not has_gcloud and not os.environ.get("BIGQUERY_MCP_ENABLED"):
        logger.info("No local Application Default Credentials found; skipping remote BigQuery MCP.")
        return None

    mcp_url = os.environ.get("BIGQUERY_MCP_URL", "https://bigquery.googleapis.com/mcp")
    try:
        from google.adk.tools import McpToolset
        from google.adk.tools.mcp_tool import StreamableHTTPConnectionParams

        initial_headers = _get_auth_headers()

        toolset = McpToolset(
            connection_params=StreamableHTTPConnectionParams(
                url=mcp_url,
                headers=initial_headers,
                timeout=30.0,
            ),
            header_provider=_get_auth_headers,
            tool_list_cache_ttl_seconds=300.0,
        )
        logger.info(f"Successfully configured BigQuery remote McpToolset at {mcp_url}.")
        _CACHED_TOOLSET = toolset
        return toolset

    except Exception as e:
        logger.warning(
            f"Could not initialize remote BigQuery McpToolset ({e}). "
            "BigQuery operations will proceed via BigQueryGraphClient."
        )
        return None
