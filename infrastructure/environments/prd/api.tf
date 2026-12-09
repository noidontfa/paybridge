resource "kubernetes_secret_v1" "api_secret" {
  metadata {
    name      = "api-secret"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }

  data = {
    PORT            = var.api_port
    HOST            = var.api_host
    LOG_LEVEL       = var.api_log_level
    SWAGGER_ENABLED = var.api_swagger_enabled
    DATABASE_URL    = local.api_database_url
    REDIS_URL       = var.api_redis_url
    # Read by the realtime app too (realtime.tf).
    REALTIME_CHANNEL = var.realtime_channel

    # Required when NODE_ENV=production (the API refuses to start without them).
    AUTH_JWT_PRIVATE_KEY    = var.auth_jwt_private_key
    GATEWAY_CREDENTIAL_KEYS = var.gateway_credential_keys
  }

}

# The kubernetes provider only accepts an image *name* (string), so the images
# are built here with the docker provider (context: local.repo_root, see locals.tf).
resource "docker_image" "api" {
  name = "paybridge-api:prd"

  build {
    context    = local.repo_root
    dockerfile = "apps/api/Dockerfile"
    target     = "runtime"
  }

  triggers = {
    dockerfile = filesha1("${local.repo_root}/apps/api/Dockerfile")
  }
}

resource "docker_image" "api_migrate" {
  name = "paybridge-api-migrate:prd"

  build {
    context    = local.repo_root
    dockerfile = "apps/api/Dockerfile"
    target     = "migrate"
  }

  triggers = {
    dockerfile = filesha1("${local.repo_root}/apps/api/Dockerfile")
  }
}

resource "kubernetes_deployment_v1" "api_deployment" {
  metadata {
    name      = "api-deployment"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }

  spec {
    replicas = 1
    selector {
      match_labels = {
        app = "api-pod"
      }
    }

    template {
      metadata {
        labels = {
          app = "api-pod"
        }
      }

      spec {
        container {
          name              = "api-container"
          image             = docker_image.api.name
          image_pull_policy = "IfNotPresent" # image is built locally, not pushed to a registry

          env_from {
            secret_ref {
              name = kubernetes_secret_v1.api_secret.metadata[0].name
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

resource "kubernetes_service_v1" "api_service" {
  metadata {
    name      = "api-service"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }
  spec {
    selector = {
      app = "api-pod"
    }

    port {
      port = var.api_port
      # The container listens on PORT from the secret, which is var.api_port too.
      target_port = var.api_port
    }

    # Exposed only through the Traefik ingress (traefik.tf).
    type = "ClusterIP"
  }

}

resource "terraform_data" "migration_trigger" {
  input = {
    image = docker_image.api_migrate.name
  }
}

resource "kubernetes_job_v1" "api_job" {
  metadata {
    name      = "api-job"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }
  spec {
    template {
      metadata {
        labels = {
          app = "api-job"
        }
      }

      spec {
        container {
          name              = "api-migration"
          image             = docker_image.api_migrate.name
          image_pull_policy = "IfNotPresent"

          env_from {
            secret_ref {
              name = kubernetes_secret_v1.api_secret.metadata[0].name
            }
          }

          command = ["pnpm", "exec", "prisma", "migrate", "deploy"]
        }

        restart_policy = "Never"
      }
    }
  }

  wait_for_completion = true

  lifecycle {
    replace_triggered_by = [
      terraform_data.migration_trigger
    ]
  }
}
