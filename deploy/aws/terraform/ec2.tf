# ==============================================================================
# EC2 Instances — Backend Gateway & AI Service (Private Subnets, Zero Public IP)
# ==============================================================================

# Amazon Linux 2023 AMI lookup (x86_64)
data "aws_ami" "amazon_linux_2023" {
  most_recent = true
  owners      = ["amazon"]

  filter {
    name   = "name"
    values = ["al2023-ami-2023.*-x86_64"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

# 1. EC2 Backend Gateway Instance
resource "aws_instance" "backend" {
  ami                         = data.aws_ami.amazon_linux_2023.id
  instance_type               = var.ec2_instance_type
  subnet_id                   = aws_subnet.private_app_1a.id
  vpc_security_group_ids      = [aws_security_group.backend.id]
  iam_instance_profile        = aws_iam_instance_profile.ec2_profile.name
  associate_public_ip_address = false # Strict private subnet requirement

  user_data = file("${path.module}/../user-data-backend.sh")

  root_block_device {
    volume_size           = 20
    volume_type           = "gp3"
    iops                  = 3000
    throughput            = 125
    encrypted             = true
    delete_on_termination = true
    tags = {
      Name = "${var.project_name}-EBS-Backend"
    }
  }

  tags = {
    Name = "${var.project_name}-EC2-Backend"
    Role = "BackendGateway"
  }

  lifecycle {
    ignore_changes = [ami]
  }
}

# 2. EC2 AI Service Instance
resource "aws_instance" "ai" {
  ami                         = data.aws_ami.amazon_linux_2023.id
  instance_type               = var.ec2_instance_type
  subnet_id                   = aws_subnet.private_app_1b.id
  vpc_security_group_ids      = [aws_security_group.ai.id]
  iam_instance_profile        = aws_iam_instance_profile.ec2_profile.name
  associate_public_ip_address = false # Strict private subnet requirement

  user_data = file("${path.module}/../user-data-ai-service.sh")

  root_block_device {
    volume_size           = 20
    volume_type           = "gp3"
    iops                  = 3000
    throughput            = 125
    encrypted             = true
    delete_on_termination = true
    tags = {
      Name = "${var.project_name}-EBS-AIService"
    }
  }

  tags = {
    Name = "${var.project_name}-EC2-AIService"
    Role = "AIServiceEngine"
  }

  lifecycle {
    ignore_changes = [ami]
  }
}
