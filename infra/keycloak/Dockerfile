ARG KEYCLOAK_VERSION=26.6.3@sha256:5fdbf2dbb5897cc34e82de49d13e23db011f9925089dbc555fc095f2c8bc1dac
ARG KEYCLOAK_IMAGE=quay.io/keycloak/keycloak:${KEYCLOAK_VERSION}

FROM ${KEYCLOAK_IMAGE} AS builder

ENV KC_DB=postgres
ENV KC_HEALTH_ENABLED=true
ENV KC_METRICS_ENABLED=true
ENV KC_PROXY_HEADERS=xforwarded
ENV KC_HTTP_ENABLED=true

WORKDIR /opt/keycloak

RUN /opt/keycloak/bin/kc.sh build

FROM ${KEYCLOAK_IMAGE}

COPY --from=builder --chown=keycloak:keycloak /opt/keycloak/ /opt/keycloak/

ENV KC_DB=postgres
ENV KC_HEALTH_ENABLED=true
ENV KC_METRICS_ENABLED=true
ENV KC_PROXY_HEADERS=xforwarded
ENV KC_HTTP_ENABLED=true

LABEL org.opencontainers.image.title="Keycloak Custom" \
      org.opencontainers.image.version="26.6.3" \
      org.opencontainers.image.description="Keycloak 26.6.3 optimized image for SaaS Campaigns" \
      org.opencontainers.image.source="https://github.com/anomalyco/wa"

USER keycloak

ENTRYPOINT ["/opt/keycloak/bin/kc.sh"]
