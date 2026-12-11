# Best 2 Buy | Shopping as a Service

**B2B SaaS — CSE 4207: Cloud Computing with Big Data Applications**  
Washington University in St. Louis · Fall 2026

**Lauren Lal · Katherine Feng · Abby Shen**

Best 2 Buy is a cloud-native shopping analytics dashboard that helps consumers compare retailer offers, explore historical prices, and identify meaningful price drops. Built around a serverless AWS architecture, the application collects Google Shopping data on a daily schedule and serves pricing insights through an interactive React dashboard.

Deployed Site: https://d323grwxetc56h.cloudfront.net

### Technology stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, JavaScript, CSS |
| Backend | Python 3.12, FastAPI, Uvicorn |
| Data source | SerpApi Google Shopping API |
| Database | Amazon DynamoDB |
| Compute | AWS Lambda, AWS Lambda Web Adapter |
| Scheduling | Amazon EventBridge Scheduler |
| API | Amazon API Gateway HTTP API |
| Hosting | Amazon S3, Amazon CloudFront |
| Notifications | Amazon SNS |
| Containerization | Docker, Amazon ECR |
| Infrastructure as Code | AWS SAM, AWS CloudFormation |
| Security and monitoring | IAM, SSM Parameter Store, CloudWatch |

## Local Development

### Prerequisites

- Python 3.12
- Node.js 24 (see `.nvmrc`) and npm
- Git

Clone this repository using the URL from GitHub and open its root directory.

### 1. Start the mock backend
Note: Due to our security configurations, you can access the site with real-time data using the deployed link above. If you would like to run this project locally, you can use our mock backend with mock data following the instructions below.

From the repository root:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn api.dev_server:app --reload --port 8001
```

The mock API uses deterministic simulated data and requires neither AWS credentials nor a SerpApi key.

### 2. Start the frontend

In a separate terminal, from the repository root:

```bash
cd frontend
nvm use
npm ci
printf 'VITE_API_BASE_URL=http://localhost:8001\n' > .env.local
npm run dev
```

If you do not use nvm, ensure Node.js 24 is installed and skip `nvm use`.

Open [http://localhost:5173](http://localhost:5173). Mock API documentation is available at [http://localhost:8001/docs](http://localhost:8001/docs).

## AWS Deployment

The production infrastructure is defined in `infrastructure/template.yaml` and defaults to `us-east-1` with ARM64 Lambda images. Deployment requires Docker, AWS CLI, AWS SAM CLI, AWS credentials with appropriate deployment permissions, and a SerpApi key. AWS resources and external API requests may incur charges.

### 1. Configure AWS and store the API key

```bash
aws configure
aws sts get-caller-identity
```

Store your SerpApi key as a SecureString in SSM Parameter Store. In Bash, the following avoids typing the key directly into shell history:

```bash
read -rs -p 'SerpApi key: ' SERPAPI_KEY; echo
aws ssm put-parameter \
  --region us-east-1 \
  --name /best2buy/serpapi-api-key \
  --type SecureString \
  --value "$SERPAPI_KEY"
unset SERPAPI_KEY
```

Skip parameter creation if it already exists. Never commit credentials or populated `.env` files.

### 2. Deploy the stack

From the repository root:

```bash
bash deploy.sh
```

The script builds both Lambda images using `sam build`, publishes them to private ECR repositories using `sam deploy`, and creates or updates the CloudFormation stack. SAM automatically manages the image repositories through `resolve_image_repos = true`.

The script then builds React inside a temporary Node.js container, uploads the static assets to S3, and invalidates the CloudFront cache. It prints the deployed frontend and API URLs when finished.

### 3. Seed the catalog and collect initial prices

With the backend virtual environment active, from `backend/`:

```bash
python -m scripts.seed_products
```

Ensure the configured table names and AWS region match the deployed stack. To manually invoke ingestion:

```bash
FN=$(aws cloudformation describe-stacks --region us-east-1 \
  --stack-name best2buy \
  --query "Stacks[0].Outputs[?OutputKey=='IngestionFunctionName'].OutputValue" \
  --output text)
aws lambda invoke --region us-east-1 --function-name "$FN" out.json
cat out.json
```

Manual ingestion consumes SerpApi requests. Subsequent scheduled runs populate historical observations automatically.

### 4. Subscribe to price alerts (optional)

Retrieve the `PriceAlertTopicArn` output from the CloudFormation stack and subscribe an email address through Amazon SNS. Confirm the subscription using the email sent by AWS. Alerts cover all monitored products, not individual browser wishlists.

### Frontend-only updates

```bash
FRONTEND_ONLY=1 bash deploy.sh
```

See [DEPLOY.md](DEPLOY.md) for additional deployment, troubleshooting, and teardown instructions.

## Docker

The multi-stage `backend/Dockerfile` defines two independent build targets:

| Target | Base / runtime | Purpose |
|---|---|---|
| `api` | Python 3.12-slim + Lambda Web Adapter 1.0.0 | Serve FastAPI HTTP requests |
| `ingestion` | AWS Python Lambda base image | Execute scheduled ingestion |

To build the API image locally from the repository root:

```bash
docker build --target api -t best2buy-api backend
```

Production images are intended for private Amazon ECR repositories, rather than Docker Hub. Successful publication can be verified in the AWS ECR console or through `aws lambda get-function` using the deployed function names.

## API Reference

| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | API health check |
| GET | `/products?q=...` | Cached Google Shopping search (requires external API configuration) |
| GET | `/wishlist` | Summary of tracked catalog items with price data |
| GET | `/wishlist/{product_id}` | Retailer offers and historical price analytics for a product |

Despite their names, the wishlist endpoints return catalog analytics; personal wishlist selections are stored in the browser.

## Testing

Backend (from `backend/`, with the virtual environment active):

```bash
python -m pip install -r requirements.txt -r requirements-dev.txt
python -m pytest
```

Frontend (from `frontend/`):

```bash
npm ci
npm test
npm run lint
npm run build
```

Backend tests cover analytics, product matching, notifications and ingestion. Frontend tests cover catalog, offer and wishlist logic.

This README was generated with assistance from OpenAI's ChatGPT using the project's source code and technical specifications. This site was developed as the final project for CSE 4207: Cloud Computing with Big Data Applications, Fall 2026.
