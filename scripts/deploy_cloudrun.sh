#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${1:-$(gcloud config get-value project)}"
REGION="${GCP_REGION:-us-central1}"
MAPS_KEY="${NEXT_PUBLIC_GOOGLE_MAPS_API_KEY:-}"

if [[ -z "${MAPS_KEY}" && -f "frontend/.env.local" ]]; then
  MAPS_KEY="$(grep -E '^NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=' frontend/.env.local | cut -d'=' -f2- || true)"
fi

echo "==> 1/3 Deploying first-milestones-agent to Cloud Run (${PROJECT_ID}, ${REGION})..."
gcloud run deploy first-milestones-agent \
  --source ./agent \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --allow-unauthenticated \
  --port 8080 \
  --quiet \
  --set-env-vars "GOOGLE_GENAI_USE_VERTEXAI=TRUE,GOOGLE_CLOUD_PROJECT=${PROJECT_ID},GOOGLE_CLOUD_LOCATION=${REGION},PROJECT_ID=${PROJECT_ID},A4I_DATASET=a4i_early_intervention,A4I_STATE=MS,A4I_STATE_FIPS=28,A4I_LOCATION=US,GEMINI_MODEL=gemini-2.5-pro,DEFAULT_MAX_DELAY_DAYS=45,ZERO_VEHICLE_SOFT_RADIUS_KM=5.0"

AGENT_URL="$(gcloud run services describe first-milestones-agent --project "${PROJECT_ID}" --region "${REGION}" --format='value(status.url)')"
echo "    Agent URL: ${AGENT_URL}"

IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/cloud-run-source-deploy/first-milestones-ui:latest"
echo "==> 2/3 Building first-milestones-ui image (${IMAGE})..."
gcloud builds submit ./frontend \
  --project "${PROJECT_ID}" \
  --config ./frontend/cloudbuild.yaml \
  --substitutions "_IMAGE=${IMAGE},_API_BASE_URL=${AGENT_URL},_MAPS_API_KEY=${MAPS_KEY}" \
  --quiet

echo "==> 3/3 Deploying first-milestones-ui to Cloud Run..."
gcloud run deploy first-milestones-ui \
  --project "${PROJECT_ID}" \
  --image "${IMAGE}" \
  --region "${REGION}" \
  --allow-unauthenticated \
  --port 8080 \
  --quiet

UI_URL="$(gcloud run services describe first-milestones-ui --project "${PROJECT_ID}" --region "${REGION}" --format='value(status.url)')"
echo "✅ Deployed:"
echo "   Agent: ${AGENT_URL}"
echo "   UI:    ${UI_URL}"
