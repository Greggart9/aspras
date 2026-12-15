# syntax=docker/dockerfile:1
FROM python:3.11-slim

ARG INTELLIGENCE_MODEL_REVISION=1110a243fdf4706b3f48f1d95db1a4f5529b4d41

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/app/.cache/huggingface \
    APP_ENV=production \
    HOST=0.0.0.0 \
    PORT=8000 \
    INTELLIGENCE_RUNTIME=onnx \
    INTELLIGENCE_MODEL_REVISION=${INTELLIGENCE_MODEL_REVISION} \
    INTELLIGENCE_ONNX_FILE=onnx/model.onnx \
    INTELLIGENCE_DEVICE=cpu \
    INTELLIGENCE_LOCAL_FILES_ONLY=true \
    INTELLIGENCE_EAGER_LOAD=true \
    INTELLIGENCE_BATCH_SIZE=8 \
    INTELLIGENCE_MAX_CONCURRENT_INFERENCES=1

WORKDIR /app

COPY requirements-prod.txt ./
RUN pip install --no-cache-dir -r requirements-prod.txt

COPY app ./app
COPY scripts/prepare_model.py ./scripts/prepare_model.py

# Pre-download and smoke-test the ONNX weights during build so container startup stays fast & offline
RUN APP_ENV=development INTELLIGENCE_LOCAL_FILES_ONLY=false \
    python scripts/prepare_model.py

RUN groupadd --system appuser && useradd --system --gid appuser appuser \
    && chown -R appuser:appuser /app

USER appuser

EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
