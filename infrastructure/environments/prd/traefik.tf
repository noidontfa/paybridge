resource "helm_release" "traefik" {
  name       = "traefik"
  repository = "https://traefik.github.io/charts"
  chart      = "traefik"
  namespace  = kubernetes_namespace_v1.prd.metadata[0].name
  version    = "43.0.0" # Pinned for reproducible builds

  values = [
    yamlencode({
      deployment = {
        replicas = 1
      }
      ports = {
        websecure = {
          transport = {
            respondingTimeouts = {
              # How long an idle connection is kept: above the realtime app's
              # 30 s heartbeat. WebSocket upgrades need no setting.
              idleTimeout = "180s"
            }
          }
        }
        web = {
          http = {
            redirections = {
              entryPoint = {
                to        = "websecure"
                scheme    = "https"
                permanent = true
              }
            }
          }
        }
      }
      providers = {
        kubernetesCRD = {
          enabled = true
        }
        kubernetesIngress = {
          enabled = true
        }
      }
      service = {
        spec = {
          type = "LoadBalancer"
        }
      }
      ingressRoute = {
        dashboard = {
          enabled = false # Keep disabled externally; access via kubectl port-forward
        }
      }
    })
  ]
}

resource "kubernetes_ingress_v1" "app" {
  metadata {
    name      = "app-ingress"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }

  spec {
    ingress_class_name = "traefik"

    rule {
      host = "paybridge.dev"
      http {
        path {
          path      = "/"
          path_type = "Prefix"
          backend {
            service {
              name = "app-service"
              port {
                number = 80
              }
            }
          }
        }
      }
    }
  }

  depends_on = [helm_release.traefik]
}


resource "kubernetes_ingress_v1" "api" {
  metadata {
    name      = "api-ingress"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }

  spec {
    ingress_class_name = "traefik"

    rule {
      host = "api.paybridge.dev"
      http {
        path {
          path      = "/"
          path_type = "Prefix"
          backend {
            service {
              name = kubernetes_service_v1.api_service.metadata[0].name
              port {
                number = var.api_port
              }
            }
          }
        }
      }
    }
  }

  depends_on = [helm_release.traefik]
}


resource "kubernetes_ingress_v1" "console" {
  metadata {
    name      = "console-ingress"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }

  spec {
    ingress_class_name = "traefik"

    rule {
      host = "console.paybridge.dev"
      http {
        path {
          path      = "/"
          path_type = "Prefix"
          backend {
            service {
              name = kubernetes_service_v1.console_service.metadata[0].name
              port {
                number = var.console_port
              }
            }
          }
        }
      }
    }
  }

  depends_on = [helm_release.traefik]
}

# WebSockets (wss://realtime.paybridge.dev). No sticky sessions.
resource "kubernetes_ingress_v1" "realtime" {
  metadata {
    name      = "realtime-ingress"
    namespace = kubernetes_namespace_v1.prd.metadata[0].name
  }

  spec {
    ingress_class_name = "traefik"

    rule {
      host = "realtime.paybridge.dev"
      http {
        path {
          path      = "/"
          path_type = "Prefix"
          backend {
            service {
              name = kubernetes_service_v1.realtime_service.metadata[0].name
              port {
                number = var.realtime_port
              }
            }
          }
        }
      }
    }
  }

  depends_on = [helm_release.traefik]
}
