terraform {
  required_providers {
    kubernetes = {
      source = "hashicorp/kubernetes"
    }
    docker = {
      source  = "kreuzwerker/docker"
      version = "~> 3.0"
    }
  }

  # State is kept in infrastructure/.state/ so it isn't mixed in with the code.
  backend "local" {
    path = "../../.state/dev.tfstate"
  }
}
