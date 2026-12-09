variable "console_api_base_url" {
  type        = string
  description = "The base URL of the PayBridge API that the Console forwards to"
  default     = "http://api-service:9999"
}

variable "console_port" {
  type        = number
  description = "The port for the Console"
  default     = 8888
}

variable "console_api_mocks" {
  type        = bool
  description = "Whether to serve the API from in-process mocks instead of a real API"
  default     = false
}

variable "console_operator_id" {
  type        = string
  description = "The ID of the operator that the Console says is signed in"
  default     = "operator"
}

variable "console_operator_name" {
  type        = string
  description = "The name of the operator that the Console says is signed in"
  default     = "Operator"
}

variable "console_realtime_url" {
  type        = string
  description = "The realtime app's WebSocket URL as browsers reach it (not the cluster service name). Empty turns realtime off"
  default     = "wss://realtime.paybridge.dev"
}
