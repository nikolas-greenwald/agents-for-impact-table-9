"""
Strict Live BigQuery Client for First Milestones.

NO SIMULATION OR MOCK FALLBACKS.
Queries are executed strictly against Google Cloud BigQuery.
If BigQuery is unreachable, tables do not exist, or authentication fails,
this client raises a BigQueryExecutionError with the exact upstream
Google Cloud diagnostic error and documentation on how to load the tables.
"""

import os
import json
import logging
import urllib.request
import urllib.error
from typing import Any, Dict, List, Optional
from first_milestones.config import config

logger = logging.getLogger(__name__)

class BigQueryExecutionError(RuntimeError):
    """Raised when a live BigQuery query fails or the dataset/table is inaccessible."""
    pass

class BigQueryGraphClient:
    def __init__(self, project_id: Optional[str] = None, dataset: Optional[str] = None):
        self.project_id = project_id or os.environ.get("PROJECT_ID") or os.environ.get("GOOGLE_CLOUD_PROJECT") or config.project_id
        if self.project_id == "your-gcp-project-id" or self.project_id == "class-demo":
            # Check if environment has a real project id
            real_proj = os.environ.get("GOOGLE_CLOUD_PROJECT") or os.environ.get("PROJECT_ID")
            if real_proj and real_proj not in ("your-gcp-project-id", "class-demo"):
                self.project_id = real_proj
        self.dataset = dataset or os.environ.get("A4I_DATASET") or config.dataset
        self.state_code = config.state_code
        self._auth_credentials = None
        self._auth_initialized = False

    def _get_auth_token(self) -> str:
        if not self._auth_initialized:
            try:
                import google.auth
                import google.auth.transport.requests
                self._auth_credentials, detected_project_id = google.auth.default(
                    scopes=["https://www.googleapis.com/auth/bigquery"]
                )
                self._auth_credentials.refresh(google.auth.transport.requests.Request())
                if (not self.project_id or self.project_id in ("class-demo", "your-gcp-project-id")) and detected_project_id:
                    self.project_id = detected_project_id
                self._auth_initialized = True
                logger.info(f"Initialized BigQuery ADC credentials for project: {self.project_id}")
            except Exception as e:
                self._auth_initialized = True
                raise BigQueryExecutionError(
                    f"BigQuery Authentication Failed: Could not resolve Google Cloud Application Default Credentials (ADC). "
                    f"Please run 'gcloud auth application-default login' and configure GOOGLE_CLOUD_PROJECT. "
                    f"Details: {e}"
                ) from e
                
        if not self._auth_credentials or not hasattr(self._auth_credentials, "token") or not self._auth_credentials.token:
            raise BigQueryExecutionError(
                "BigQuery Authentication Failed: ADC credentials resolved but OAuth access token is missing or expired."
            )
        return self._auth_credentials.token

    def execute_query(self, query: str, parameters: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
        """
        Executes query directly against Google Cloud BigQuery.
        STRICT LIVE ONLY: NO FALLBACK TO MOCK/SIMULATION DATA.
        """
        token = self._get_auth_token()
        
        if not self.project_id or self.project_id in ("class-demo", "your-gcp-project-id"):
            raise BigQueryExecutionError(
                f"Configuration Error: PROJECT_ID is set to invalid placeholder '{self.project_id}'. "
                "Set PROJECT_ID or GOOGLE_CLOUD_PROJECT in agent/.env to your active Google Cloud project (e.g. qwiklabs-gcp-00-9d0f65cb47af)."
            )

        # 1. Try google.cloud.bigquery if installed
        try:
            from google.cloud import bigquery
            client = bigquery.Client(project=self.project_id)
            job_config = bigquery.QueryJobConfig()
            if parameters:
                query_params = []
                for k, v in parameters.items():
                    if isinstance(v, int):
                        query_params.append(bigquery.ScalarQueryParameter(k, "INT64", v))
                    elif isinstance(v, float):
                        query_params.append(bigquery.ScalarQueryParameter(k, "FLOAT64", v))
                    elif isinstance(v, bool):
                        query_params.append(bigquery.ScalarQueryParameter(k, "BOOL", v))
                    else:
                        query_params.append(bigquery.ScalarQueryParameter(k, "STRING", str(v)))
                job_config.query_parameters = query_params
            
            job = client.query(query, job_config=job_config)
            rows = [dict(row) for row in job.result()]
            print(f"[LIVE BIGQUERY] Executed query against `{self.project_id}.{self.dataset}` ({len(rows)} rows returned)")
            return rows
        except ImportError:
            pass # Use REST API fallback below
        except Exception as e:
            raise BigQueryExecutionError(f"BigQuery Query Execution Failed: {e}") from e

        # 2. Direct REST API execution using ADC token
        url = f"https://bigquery.googleapis.com/bigquery/v2/projects/{self.project_id}/queries"
        payload = {
            "query": query,
            "useLegacySql": False,
            "timeoutMs": 30000
        }
        
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
                "x-goog-user-project": self.project_id
            },
            method="POST"
        )
        
        try:
            with urllib.request.urlopen(req, timeout=35) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            err_body = ""
            try:
                err_body = e.read().decode("utf-8")
                err_json = json.loads(err_body)
                err_message = err_json.get("error", {}).get("message", err_body)
            except Exception:
                err_message = err_body or e.reason
            raise BigQueryExecutionError(
                f"BigQuery Live Query Failed (HTTP {e.code}): {err_message}\n"
                f"Project: {self.project_id}, Dataset: {self.dataset}\n"
                f"If tables are missing, run 'bash scripts/load.sh {self.state_code}' from the repo root."
            ) from e
        except Exception as e:
            raise BigQueryExecutionError(f"Network error querying BigQuery: {e}") from e
            
        schema_fields = [f["name"] for f in data.get("schema", {}).get("fields", [])]
        rows_data = data.get("rows", [])
        
        results = []
        for row in rows_data:
            row_dict = {}
            for idx, val_obj in enumerate(row.get("f", [])):
                field_name = schema_fields[idx] if idx < len(schema_fields) else f"col_{idx}"
                row_dict[field_name] = val_obj.get("v")
            results.append(row_dict)
            
        print(f"[LIVE BIGQUERY] Executed query against `{self.project_id}.{self.dataset}` ({len(results)} rows returned)")
        return results

bq_client = BigQueryGraphClient()

def get_bq_graph_client(settings=None) -> BigQueryGraphClient:
    """Helper factory to retrieve the BigQueryGraphClient singleton or configured instance."""
    if settings is not None:
        return BigQueryGraphClient(
            project_id=getattr(settings, "project_id", None),
            dataset=getattr(settings, "dataset_id", getattr(settings, "dataset", None))
        )
    return bq_client
