variable "api_port" {
  type        = number
  description = "The port for the API"
  default     = 9999
}

variable "api_host" {
  type        = string
  description = "The host for the API"
  default     = "0.0.0.0"
}

variable "api_log_level" {
  type        = string
  description = "The log level for the API"
  default     = "debug"
}

variable "api_swagger_enabled" {
  type        = string
  description = "Whether the API swagger is enabled"
  default     = "true"
}

variable "api_redis_url" {
  type        = string
  description = "The Redis URL for the API"
  default     = "redis://redis-service:6379"
}

# Required by the API when NODE_ENV=production (the image sets it).
# Set in terraform.tfvars (gitignored). See terraform.tfvars.example.

variable "auth_jwt_private_key" {
  type        = string
  sensitive   = true
  description = "ES256 (P-256) PKCS#8 PEM private key that signs access tokens. Newlines as \\n on one line."
}

variable "gateway_credential_keys" {
  type        = string
  sensitive   = true
  description = "Keys that encrypt Gateway Connection credentials: id:base64key pairs, comma separated, each key 32 random bytes. The first encrypts; all decrypt."
}
