variable "kube_context" {
  type        = string
  description = "The kubeconfig context for the cluster that prd is deployed to"
  default     = "minikube"
}
