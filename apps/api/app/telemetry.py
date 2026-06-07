"""
OpenTelemetry tracing — instrumentação automática de FastAPI, httpx, Redis, Celery.

Habilitar com TRACING_ENABLED=true e OTEL_EXPORTER_OTLP_ENDPOINT=http://collector:4317.
"""

from __future__ import annotations

import logging

from fastapi import FastAPI

from app.config import settings

logger = logging.getLogger(__name__)

_initialized = False


def init_telemetry(app: FastAPI) -> None:
    """Inicializa tracing se TRACING_ENABLED=true. No-op caso contrário."""
    global _initialized
    if _initialized or not settings.TRACING_ENABLED:
        if not settings.TRACING_ENABLED:
            logger.info("Tracing desabilitado (TRACING_ENABLED=false)")
        return

    try:
        from opentelemetry import trace
        from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
        from opentelemetry.instrumentation.celery import CeleryInstrumentor
        from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
        from opentelemetry.instrumentation.httpx import HTTPXClientInstrumentor
        from opentelemetry.instrumentation.redis import RedisInstrumentor
        from opentelemetry.sdk.resources import SERVICE_NAME, Resource
        from opentelemetry.sdk.trace import TracerProvider
        from opentelemetry.sdk.trace.export import BatchSpanProcessor

        resource = Resource.create({SERVICE_NAME: settings.OTEL_SERVICE_NAME})
        provider = TracerProvider(resource=resource)
        exporter = OTLPSpanExporter(
            endpoint=settings.OTEL_EXPORTER_OTLP_ENDPOINT,
            insecure=True,
        )
        provider.add_span_processor(BatchSpanProcessor(exporter))
        trace.set_tracer_provider(provider)

        # Auto-instrumentação
        FastAPIInstrumentor.instrument_app(app)
        HTTPXClientInstrumentor().instrument()
        RedisInstrumentor().instrument()
        CeleryInstrumentor().instrument()

        logger.info(
            "OpenTelemetry inicializado (service=%s, endpoint=%s)",
            settings.OTEL_SERVICE_NAME,
            settings.OTEL_EXPORTER_OTLP_ENDPOINT,
        )
        _initialized = True
    except Exception as exc:  # noqa: BLE001
        logger.error("Falha ao inicializar OpenTelemetry: %s", exc)


def shutdown_telemetry() -> None:
    """Flush e shutdown do provider."""
    if not _initialized:
        return
    try:
        from opentelemetry import trace

        provider = trace.get_tracer_provider()
        if hasattr(provider, "shutdown"):
            provider.shutdown()  # type: ignore[attr-defined]
    except Exception as exc:  # noqa: BLE001
        logger.warning("Erro no shutdown do OTel: %s", exc)
