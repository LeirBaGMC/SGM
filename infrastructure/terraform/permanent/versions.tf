terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # El bucket lo crea scripts/aws-bootstrap.sh. El nombre se pasa en "terraform init"
  # con -backend-config="bucket=..." (lo hace scripts/tf.sh).
  backend "s3" {
    key          = "permanent/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.region

  default_tags {
    tags = {
      Proyecto = "SGM"
      Capa     = "permanent"
    }
  }
}
