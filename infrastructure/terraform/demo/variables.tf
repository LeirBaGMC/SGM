variable "region" {
  type    = string
  default = "us-east-1"
}
variable "state_region" {
  type    = string
  default = "us-east-1"
}
variable "name" {
  type    = string
  default = "sgm-demo"
  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{2,23}$", var.name))
    error_message = "Usa entre 3 y 24 caracteres: minúsculas, números y guiones."
  }
}
variable "instance_type" {
  type    = string
  default = "t3.medium"
  validation {
    condition     = contains(["t3.medium", "t3.large", "t3.xlarge"], var.instance_type)
    error_message = "La AMI y las imágenes de la demo usan x86_64: selecciona t3.medium, t3.large o t3.xlarge."
  }
}
variable "identity_providers" {
  description = "Proveedores ya configurados en el pool permanente."
  type        = list(string)
  default     = ["COGNITO", "Google", "Microsoft"]
}
variable "compose_version" {
  type    = string
  default = "v2.39.4"
  validation {
    condition     = can(regex("^v[0-9]+\\.[0-9]+\\.[0-9]+$", var.compose_version))
    error_message = "Indica una versión fija de Compose, por ejemplo v2.39.4."
  }
}
variable "bedrock_model_ids" {
  description = "Modelos regionales permitidos. Los perfiles de inferencia entre regiones requieren una política específica."
  type        = set(string)
  default     = ["amazon.titan-embed-text-v2:0", "amazon.nova-micro-v1:0"]
}
