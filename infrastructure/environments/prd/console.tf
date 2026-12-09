
resource "kubernetes_secret_v1" "console_secret" {
  metadata {
    name      = "console-secret"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }

  data = {
    CONSOLE_API_BASE_URL  = var.console_api_base_url
    CONSOLE_API_MOCKS     = var.console_api_mocks
    CONSOLE_OPERATOR_ID   = var.console_operator_id
    CONSOLE_OPERATOR_NAME = var.console_operator_name
    # The realtime app as BROWSERS reach it; empty, the Console only polls.
    CONSOLE_REALTIME_URL = var.console_realtime_url
  }
}

resource "docker_image" "console" {
  name = "paybridge-console:prd"

  build {
    context    = local.repo_root
    dockerfile = "apps/console/Dockerfile"
  }

  triggers = {
    dockerfile = filesha1("${local.repo_root}/apps/console/Dockerfile")
  }
}

resource "kubernetes_deployment_v1" "console_deployment" {
  metadata {
    name      = "console-deployment"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }

  spec {
    replicas = 1
    selector {
      match_labels = {
        app = "console-pod"
      }
    }
    template {
      metadata {
        labels = {
          app = "console-pod"
        }
      }

      spec {
        container {
          name              = "console-container"
          image             = docker_image.console.name
          image_pull_policy = "IfNotPresent"

          env_from {
            secret_ref {
              name = kubernetes_secret_v1.console_secret.metadata[0].name
            }
          }

          resources {
            limits = {
              cpu    = "0.5"
              memory = "512Mi"
            }
            requests = {
              cpu    = "250m"
              memory = "50Mi"
            }
          }
        }
      }
    }
  }
}

resource "kubernetes_service_v1" "console_service" {
  metadata {
    name      = "console-service"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }

  spec {
    selector = {
      app = "console-pod"
    }

    port {
      port        = var.console_port
      target_port = 8888
    }

    # Exposed only through the Traefik ingress (traefik.tf).
    type = "ClusterIP"
  }
}
