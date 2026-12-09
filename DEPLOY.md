# Deploying Best2Buy (serverless + Docker)

Everything runs on AWS serverless services. Both Lambda functions ship as **Docker container images**.

```
EventBridge Scheduler (daily 9 AM CT) ──> Ingestion Lambda  [Docker image: backend/Dockerfile, target "ingestion"]
                                              │  SerpApi ──> DynamoDB
Browser ──> CloudFront ──> S3 (React build)
   └──────> API Gateway (HTTP API) ──> API Lambda  [Docker image: target "api", FastAPI + Lambda Web Adapter]
                                              └──> DynamoDB
```

| Piece | Where it's defined |
|---|---|
| Both images | `backend/Dockerfile` (multi-stage: `api`, `ingestion`) |
| Lambdas, API, schedule, tables, S3, CloudFront | `infrastructure/template.yaml` |
| ECR repos for the images | created automatically by SAM (`resolve_image_repos` in `samconfig.toml`) |
| Full deploy | `./deploy.sh` |

## One-time prerequisites (on your Mac)

1. **Docker Desktop**: install it and make sure it's running.
2. **AWS CLI** and **AWS SAM CLI**: `brew install awscli aws-sam-cli`
3. **Sign in**: `aws configure` (or `aws login`), then `aws sts get-caller-identity`
4. **SerpApi key in SSM** (skip if you already did this):
   `aws ssm put-parameter --name /best2buy/serpapi-api-key --type SecureString --value YOUR_KEY`

## Deploy

From the repo root:

```bash
./deploy.sh
```

It builds both images, pushes them to ECR, deploys the stack (you confirm the changeset with `y`),
then builds the React app against the new API URL and uploads it to S3 behind CloudFront.
At the end it prints the app URL. The first CloudFront deploy can take 5–10 minutes to go live.

If the tables are empty, seed them once (from `backend/`): `python -m scripts.seed_products`

## Check it

```bash
curl -s "$(aws cloudformation describe-stacks --stack-name best2buy --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" --output text)/health"
```

Run the ingestion job by hand (the function name changes after this switch to images, so look it up):

```bash
FN=$(aws cloudformation describe-stacks --stack-name best2buy --query "Stacks[0].Outputs[?OutputKey=='IngestionFunctionName'].OutputValue" --output text)
aws lambda invoke --function-name "$FN" out.json && cat out.json
```

Logs: `cd infrastructure && sam logs -n ApiFunction --stack-name best2buy` (or `IngestionFunction`).

## Run the API container locally

The `api` image is the same one Lambda runs, so this is a good pre-deploy test:

```bash
docker build --target api -t best2buy-api backend
docker run --rm -p 8000:8000 --env-file .env -v ~/.aws:/root/.aws:ro best2buy-api
curl localhost:8000/health
```

## Tear down

```bash
aws s3 rm "s3://$(aws cloudformation describe-stacks --stack-name best2buy --query "Stacks[0].Outputs[?OutputKey=='FrontendBucketName'].OutputValue" --output text)" --recursive
cd infrastructure && sam delete --stack-name best2buy   # also deletes the tables and their data
```

## Troubleshooting

| Symptom | Fix |
|---|---|
| `Docker isn't running` / `sam build` can't reach Docker | Start Docker Desktop |
| Browser shows a CORS error | Use the CloudFront URL `deploy.sh` printed (or `http://localhost:5173`); those are the only allowed origins |
| `/wishlist` returns `{"count":0}` | Tables are empty: run `python -m scripts.seed_products`, then invoke the ingestion function |
| `exec format error` in Lambda logs | The image was built for the wrong CPU; the template expects arm64 (Apple Silicon). On an Intel Mac change `Architectures` in `template.yaml` to `[x86_64]` |
