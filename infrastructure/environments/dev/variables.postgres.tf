variable "postgres_user" {
  type        = string
  description = "The username for the PostgreSQL database"
  default     = "postgres"
}

variable "postgres_password" {
  type        = string
  sensitive   = true
  description = "The password for the PostgreSQL database. Set in terraform.tfvars."
}

variable "postgres_db" {
  type        = string
  description = "The database for the PostgreSQL database"
  default     = "paybridge"
}
