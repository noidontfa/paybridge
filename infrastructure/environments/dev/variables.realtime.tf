variable "realtime_port" {
  type        = number
  description = "The port for the realtime app (sockets and /health)"
  default     = 9996
}

variable "realtime_replicas" {
  type        = number
  description = "Instances of the realtime app. Each delivers to its own sockets, so none needs sticky sessions"
  default     = 2

  validation {
    condition     = var.realtime_replicas >= 2
    error_message = "Run at least 2 instances of the realtime app."
  }
}

variable "realtime_channel" {
  type        = string
  description = "The Redis channel the API publishes on and the realtime app reads"
  default     = "paybridge:realtime"
}

# The Console's service here, and `pnpm --filter @paybridge/checkout dev`.
variable "realtime_allowed_origins" {
  type        = list(string)
  description = "Origins of the Console and the checkout app: only their pages may open a socket"
  default     = ["http://localhost:8888", "http://localhost:3200"]
}
