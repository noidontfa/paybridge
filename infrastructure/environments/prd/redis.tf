resource "kubernetes_persistent_volume_claim_v1" "redis_pvc" {
  metadata {
    name      = "redis-pvc"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }

  spec {
    access_modes = ["ReadWriteOnce"]
    resources {
      requests = {
        storage = "1Gi"
      }
    }
  }
}


resource "kubernetes_service_v1" "redis_service" {
  metadata {
    name      = "redis-service"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }

  spec {
    selector = {
      app = "redis-pod"
    }

    port {
      port        = 6379
      target_port = 6379
    }

    # Internal only: never expose Redis outside the cluster.
    type = "ClusterIP"
  }
}

resource "kubernetes_deployment_v1" "redis_deployment" {
  metadata {
    name      = "redis-deployment"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }

  spec {
    replicas = 1

    selector {
      match_labels = {
        app = "redis-pod"
      }
    }

    template {
      metadata {
        labels = {
          app = "redis-pod"
        }
      }

      spec {
        container {
          image = "redis:7-alpine"
          name  = "redis"

          volume_mount {
            name       = "redis-data"
            mount_path = "/data"
          }

          liveness_probe {
            exec {
              command = ["redis-cli", "ping"]
            }
            initial_delay_seconds = 5
            period_seconds        = 5
            timeout_seconds       = 5
            failure_threshold     = 5
          }
        }

        volume {
          name = "redis-data"
          persistent_volume_claim {
            claim_name = kubernetes_persistent_volume_claim_v1.redis_pvc.metadata[0].name
          }
        }
      }
    }
  }

}
