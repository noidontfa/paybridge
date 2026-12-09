# The realtime app (apps/realtime): it keeps the WebSockets of Console and
# checkout pages and delivers the Realtime Updates the API publishes on Redis.
resource "kubernetes_secret_v1" "realtime_secret" {
  metadata {
    name      = "realtime-secret"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }

  data = {
    PORT = var.realtime_port
    # The same Redis and channel as the API: that is how updates arrive.
    REDIS_URL        = var.api_redis_url
    REALTIME_CHANNEL = var.realtime_channel
    # The API's public keys, over the cluster network.
    API_JWKS_URL    = "http://${kubernetes_service_v1.api_service.metadata[0].name}:${var.api_port}/.well-known/jwks.json"
    ALLOWED_ORIGINS = join(",", var.realtime_allowed_origins)
  }
}

resource "docker_image" "realtime" {
  name = "paybridge-realtime:prd"

  build {
    context    = local.repo_root
    dockerfile = "apps/realtime/Dockerfile"
  }

  triggers = {
    dockerfile = filesha1("${local.repo_root}/apps/realtime/Dockerfile")
  }
}

resource "kubernetes_deployment_v1" "realtime_deployment" {
  metadata {
    name      = "realtime-deployment"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }

  spec {
    replicas = var.realtime_replicas
    selector {
      match_labels = {
        app = "realtime-pod"
      }
    }

    template {
      metadata {
        labels = {
          app = "realtime-pod"
        }
      }

      spec {
        container {
          name              = "realtime-container"
          image             = docker_image.realtime.name
          image_pull_policy = "IfNotPresent" # image is built locally, not pushed to a registry

          env_from {
            secret_ref {
              name = kubernetes_secret_v1.realtime_secret.metadata[0].name
            }
          }

          # 200 only once subscribed to Redis and holding the API's keys: no
          # socket is sent to an instance before that. Not a liveness probe,
          # because a Redis outage would then restart every instance.
          readiness_probe {
            http_get {
              path = "/health"
              port = var.realtime_port
            }
            period_seconds    = 5
            timeout_seconds   = 3
            failure_threshold = 3
          }

          resources {
            limits = {
              cpu    = "0.5"
              memory = "512Mi"
            }
            requests = {
              cpu    = "250m"
              memory = "128Mi"
            }
          }
        }
      }
    }
  }
}

resource "kubernetes_service_v1" "realtime_service" {
  metadata {
    name      = "realtime-service"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }

  spec {
    selector = {
      app = "realtime-pod"
    }

    port {
      port        = var.realtime_port
      target_port = var.realtime_port
    }

    # Exposed only through the Traefik ingress (traefik.tf). No session affinity:
    # any instance serves any socket.
    type = "ClusterIP"
  }
}
