resource "kubernetes_namespace_v1" "prd" {
  metadata {
    name = "prd"
  }

}
