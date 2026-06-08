"""Observability module — Logging and Prometheus Metrics."""

import time
import logging
import uuid
from typing import Callable

from fastapi import FastAPI, Request, Response
from prometheus_client import Counter, Histogram, generate_latest, CONTENT_TYPE_LATEST
from pythonjsonlogger import jsonlogger

# --- Metrics Definitions ---
REQUEST_COUNT = Counter(
    "fastci_request_count_total",
    "Total HTTP requests",
    ["method", "endpoint", "http_status"]
)

REQUEST_LATENCY = Histogram(
    "fastci_request_latency_seconds",
    "HTTP request latency",
    ["method", "endpoint"]
)

BUILD_COUNT = Counter(
    "fastci_builds_total",
    "Total builds triggered",
    ["status"]
)

# --- Logging Setup ---
class CustomJsonFormatter(jsonlogger.JsonFormatter):
    def add_fields(self, log_record, record, message_dict):
        super(CustomJsonFormatter, self).add_fields(log_record, record, message_dict)
        if not log_record.get('timestamp'):
            # This doesn't use a fixed timezone but standard isoformat
            now = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(record.created))
            log_record['timestamp'] = now
        if log_record.get('level'):
            log_record['level'] = log_record['level'].upper()
        else:
            log_record['level'] = record.levelname

def setup_logging():
    """Configure structured JSON logging."""
    logger = logging.getLogger("pykins")
    logger.setLevel(logging.INFO)
    
    # Remove existing handlers to avoid duplicates
    for handler in logger.handlers[:]:
        logger.removeHandler(handler)
        
    logHandler = logging.StreamHandler()
    formatter = CustomJsonFormatter('%(timestamp)s %(level)s %(name)s %(message)s')
    logHandler.setFormatter(formatter)
    logger.addHandler(logHandler)

# --- Middleware ---
async def metrics_middleware(request: Request, call_next: Callable) -> Response:
    """Middleware to track request metrics and inject request ID."""
    start_time = time.time()
    
    # Generate request ID
    request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
    
    # Execute request
    try:
        response = await call_next(request)
        status_code = response.status_code
    except Exception:
        status_code = 500
        raise
    finally:
        latency = time.time() - start_time
        route = request.url.path
        # Optional: you could match routes to avoid path parameter explosion in metrics
        REQUEST_COUNT.labels(method=request.method, endpoint=route, http_status=status_code).inc()
        REQUEST_LATENCY.labels(method=request.method, endpoint=route).observe(latency)
        
    response.headers["X-Request-ID"] = request_id
    return response

def setup_observability(app: FastAPI):
    """Integrate observability features into the FastAPI app."""
    setup_logging()
    app.middleware("http")(metrics_middleware)
    
    @app.get("/metrics", tags=["system"])
    def get_metrics():
        return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)
