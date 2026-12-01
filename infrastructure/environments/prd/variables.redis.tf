variable "redis_password" {
  type        = string
  sensitive   = true
  description = "The password for the Redis database. Set in terraform.tfvars. Not yet used by redis.tf."
}
