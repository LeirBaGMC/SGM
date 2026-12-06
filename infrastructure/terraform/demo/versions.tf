terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.7"
    }
  }
  backend "s3" {
    key          = "demo/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { Proyecto = "SGM", Capa = "demo", Demo = var.name }
  }
}

data "aws_caller_identity" "current" {}
data "aws_partition" "current" {}
data "aws_availability_zones" "available" { state = "available" }
data "terraform_remote_state" "permanent" {
  backend = "s3"
  config = {
    bucket = "sgm-tfstate-${data.aws_caller_identity.current.account_id}"
    key    = "permanent/terraform.tfstate"
    region = var.state_region
  }
}

locals {
  account_id = data.aws_caller_identity.current.account_id
  partition  = data.aws_partition.current.partition
  pool_id    = data.terraform_remote_state.permanent.outputs.cognito_user_pool_id
  pool_arn   = "arn:${local.partition}:cognito-idp:${var.region}:${local.account_id}:userpool/${local.pool_id}"
  services   = toset(["academic-service", "evidence-service", "followup-service", "notifications-service", "audit-service", "reports-service", "chatbot-service", "nginx"])
}
