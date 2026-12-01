locals {
  # The Dockerfiles expect the REPO ROOT as build context (pnpm workspace).
  repo_root = abspath("${path.module}/../../..")

  # Built from the postgres variables so the credentials are defined once.
  # Must match the user, password and database that postgres.tf creates.
  api_database_url = "postgresql://${var.postgres_user}:${var.postgres_password}@postgres-service:5432/${var.postgres_db}?schema=public"
}
