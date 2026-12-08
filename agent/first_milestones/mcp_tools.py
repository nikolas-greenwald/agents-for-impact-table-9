"""
Managed MCP Toolset connection for BigQuery remote endpoint.
Connects to https://bigquery.googleapis.com/mcp using Application Default Credentials
and streamable HTTP connection headers.
"""

import os
import logging
from typing import List, Optional

logger = logging.getLogger(__name__)

def get_bigquery_mcp_toolset():
    """
    Instantiates an ADK MCPToolset connecting to Google's managed remote
    BigQuery MCP server: https://bigquery.googleapis.com/mcp.
    
    If ADK or remote credentials are not available in the current environment,
    returns a mock or None gracefully.
    """
    try:
        import google.auth
        import google.auth.transport.requests
        from google.adk.tools.mcp_tool.mcp_toolset import MCPToolset
        from google.adk.tools.mcp_tool.mcp_session_manager import StreamableHTTPConnectionParams

        credentials, project_id = google.auth.default(
            scopes=["https://www.googleapis.com/auth/bigquery"]
        )
        credentials.refresh(google.auth.transport.requests.Request())

        headers = {
            "Authorization": f"Bearer {credentials.token}",
            "x-goog-user-project": project_id or os.environ.get("PROJECT_ID", "class-demo")
        }

        toolset = MCPToolset(
            connection_params=StreamableHTTPConnectionParams(
                url="https://bigquery.googleapis.com/mcp",
                headers=headers
            ),
            tool_filter=[
                "list_dataset_ids",
                "get_dataset_info",
                "list_table_ids",
                "get_table_info",
                "execute_sql"
            ]
        )
        logger.info("Successfully configured BigQuery remote MCPToolset.")
        return toolset

    except Exception as e:
        logger.warning(
            f"Could not initialize remote BigQuery MCPToolset ({e}). "
            "BigQuery operations will proceed via BigQueryGraphClient."
        )
        return None
