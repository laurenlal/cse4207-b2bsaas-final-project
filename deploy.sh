#!/usr/bin/env bash
# One-command deploy for Best2Buy. Run from the repo root:  ./deploy.sh
#   1. Builds the two Lambda Docker images and deploys the SAM stack (images go to ECR).
#   2. Builds the React app against the deployed API URL.
#   3. Uploads it to S3 and refreshes CloudFront.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
STACK="${STACK:-best2buy}"
REGION="${AWS_REGION:-us-east-1}"

# FRONTEND_ONLY=1 ./deploy.sh  -> skip the SAM build/deploy and just rebuild + upload the React app
FRONTEND_ONLY="${FRONTEND_ONLY:-0}"

for cmd in docker sam aws; do
  command -v "$cmd" >/dev/null || { echo "Missing '$cmd'. Install it first (see DEPLOY.md)."; exit 1; }
done
docker info >/dev/null 2>&1 || { echo "Docker isn't running. Start Docker Desktop and try again."; exit 1; }
aws sts get-caller-identity >/dev/null || { echo "Not signed in to AWS. Run 'aws configure' or 'aws login'."; exit 1; }

if [ "$FRONTEND_ONLY" != "1" ]; then
  echo "==> Building Lambda images"
  cd "$ROOT/infrastructure"
  sam build

  echo "==> Deploying stack '$STACK'"
  sam deploy --no-fail-on-empty-changeset
fi

output() {
  aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
}
API_URL="$(output ApiUrl)"
BUCKET="$(output FrontendBucketName)"
DIST_ID="$(output FrontendDistributionId)"
SITE_URL="$(output FrontendUrl)"

echo "==> Building frontend against $API_URL"
cd "$ROOT/frontend"
# Built in a Node container (version from .nvmrc), so the Node installed on your Mac doesn't matter.
# The anonymous /app/node_modules volume keeps the container's Linux packages out of your own node_modules.
NODE_VERSION="$(tr -d '[:space:]' < "$ROOT/.nvmrc" 2>/dev/null || echo 24)"
rm -rf dist
docker run --rm \
  -v "$ROOT/frontend":/app -v /app/node_modules -w /app \
  -e VITE_API_BASE_URL="$API_URL" \
  "public.ecr.aws/docker/library/node:${NODE_VERSION}-alpine" \
  sh -c "npm ci --no-audit --no-fund --loglevel=error && npm run build"

echo "==> Uploading to s3://$BUCKET"
# Hashed assets can be cached for a year; index.html must always be re-checked.
aws s3 sync dist "s3://$BUCKET" --delete --exclude index.html \
  --cache-control "public,max-age=31536000,immutable"
aws s3 cp dist/index.html "s3://$BUCKET/index.html" --cache-control "no-cache"
aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths "/*" >/dev/null

echo
echo "Done."
echo "  App: $SITE_URL   (first deploy: CloudFront can take a few minutes to go live)"
echo "  API: $API_URL/health"
