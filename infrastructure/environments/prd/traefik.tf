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
