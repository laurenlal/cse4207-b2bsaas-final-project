# Two images from one Dockerfile. SAM picks the stage with DockerBuildTarget.
#   api        -> FastAPI app (api/main.py) on Lambda via the Lambda Web Adapter.
#                 The same image runs locally: docker run -p 8000:8000 ...
#   ingestion  -> daily ingestion Lambda (ingestion/handler.py) on the AWS Python base image.

# ---------- API ----------
FROM public.ecr.aws/docker/library/python:3.12-slim AS api

# Lambda Web Adapter: turns API Gateway events into plain HTTP requests to uvicorn,
# so the FastAPI app needs no Lambda-specific code.
COPY --from=public.ecr.aws/awsguru/aws-lambda-adapter:1.0.0 /lambda-adapter /opt/extensions/lambda-adapter

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    AWS_LWA_PORT=8000 \
    AWS_LWA_READINESS_CHECK_PATH=/health \
    CACHE_DIR=/tmp/cache

WORKDIR /var/task
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY api ./api
COPY ingestion ./ingestion
COPY shared ./shared

EXPOSE 8000
CMD ["python", "-m", "uvicorn", "api.main:app", "--host", "0.0.0.0", "--port", "8000"]


# ---------- Ingestion ----------
FROM public.ecr.aws/lambda/python:3.12 AS ingestion

COPY requirements.txt ${LAMBDA_TASK_ROOT}/
RUN pip install --no-cache-dir -r requirements.txt

COPY ingestion ${LAMBDA_TASK_ROOT}/ingestion
COPY shared ${LAMBDA_TASK_ROOT}/shared

CMD ["ingestion.handler.lambda_handler"]
