# AWS 18-Point Teardown Checklist — CoupleLife AI (Couple Assistant)

**Project:** CoupleLife AI (Couple Assistant)  
**Tag Filter:** `Project = CoupleLifeAI`, `Environment = ProductionDemo`  
**Execution Date:** ____________________  
**Auditor:** ____________________  

---

## Section A: Primary Region (`ap-southeast-1` — Singapore)

| # | AWS Resource | Verification CLI Command | Expected Status | Checked |
| :-: | :--- | :--- | :---: | :---: |
| **1** | **NAT Gateway** | `aws ec2 describe-nat-gateways --filter "Name=tag:Project,Values=CoupleLifeAI" --query "NatGateways[?State!='deleted']" --region ap-southeast-1` | `[]` (Empty list) | [ ] |
| **2** | **Elastic IP** | `aws ec2 describe-addresses --filters "Name=tag:Project,Values=CoupleLifeAI" --query "Addresses" --region ap-southeast-1` | `[]` (Released, no unassociated EIPs incurring charges) | [ ] |
| **3** | **Application Load Balancer** | `aws elbv2 describe-load-balancers --query "LoadBalancers[?contains(LoadBalancerName, 'couplelife')]" --region ap-southeast-1` | `[]` (Deleted) | [ ] |
| **4** | **ALB Target Groups** | `aws elbv2 describe-target-groups --query "TargetGroups[?contains(TargetGroupName, 'couplelife')]" --region ap-southeast-1` | `[]` (Deleted) | [ ] |
| **5** | **EC2 Instances** | `aws ec2 describe-instances --filters "Name=tag:Project,Values=CoupleLifeAI" --query "Reservations[].Instances[?State.Name!='terminated'].InstanceId" --region ap-southeast-1` | `[]` (All terminated) | [ ] |
| **6** | **Orphaned EBS Volumes** | `aws ec2 describe-volumes --filters "Name=tag:Project,Values=CoupleLifeAI" "Name=status,Values=available" --region ap-southeast-1` | `[]` (Zero detached/orphaned gp3 volumes) | [ ] |
| **7** | **RDS PostgreSQL DB** | `aws rds describe-db-instances --query "DBInstances[?DBInstanceIdentifier=='couplelife-prod-postgres']" --region ap-southeast-1` | `[]` (Instance deleted) | [ ] |
| **8** | **RDS Subnet Groups** | `aws rds describe-db-subnet-groups --query "DBSubnetGroups[?DBSubnetGroupName=='couplelife-db-subnet-group']" --region ap-southeast-1` | `[]` (Deleted) | [ ] |
| **9** | **S3 Frontend Bucket** | `aws s3api list-buckets --query "Buckets[?contains(Name, 'couplelife')]" --region ap-southeast-1` | `[]` (Bucket completely deleted) | [ ] |
| **10** | **Route 53 Private Zone** | `aws route53 list-hosted-zones-by-name --dns-name "couplelife.internal." --query "HostedZones[?Name=='couplelife.internal.']"` | `[]` (Hosted zone deleted) | [ ] |
| **11** | **Secrets Manager** | `aws secretsmanager list-secrets --filters Key=tag-key,Values=Project Key=tag-value,Values=CoupleLifeAI --region ap-southeast-1` | `[]` (Marked deleted) | [ ] |
| **12** | **CloudWatch Log Groups** | `aws logs describe-log-groups --log-group-name-prefix "/aws/ec2/couplelife" --region ap-southeast-1` | Retention set to 0 or deleted | [ ] |
| **13** | **ECR Repositories** | `aws ecr describe-repositories --repository-names couplelife-backend couplelife-ai-service --region ap-southeast-1 2>&1` | `RepositoryNotFoundException` | [ ] |
| **14** | **Security Groups** | `aws ec2 describe-security-groups --filters "Name=tag:Project,Values=CoupleLifeAI" --query "SecurityGroups[?GroupName!='default']" --region ap-southeast-1` | `[]` (All custom SGs removed) | [ ] |
| **15** | **VPC & Subnets** | `aws ec2 describe-vpcs --filters "Name=tag:Project,Values=CoupleLifeAI" --query "Vpcs" --region ap-southeast-1` | `[]` (VPC, subnets, IGW removed) | [ ] |

---

## Section B: Global & Edge Region (`us-east-1` / Global)

| # | AWS Resource | Verification CLI Command | Expected Status | Checked |
| :-: | :--- | :--- | :---: | :---: |
| **16** | **CloudFront Distribution** | `aws cloudfront list-distributions --query "DistributionList.Items[?Comment=='CoupleLife Frontend Production Demo Distribution']"` | `null` or `[]` (Deleted) | [ ] |
| **17** | **CloudFront OAC** | `aws cloudfront list-origin-access-controls --query "OriginAccessControlList.Items[?Name=='couplelife-frontend-oac']"` | `null` or `[]` (Deleted) | [ ] |
| **18** | **WAF v2 Web ACL** | `aws wafv2 list-web-acls --scope CLOUDFRONT --region us-east-1 --query "WebACLs[?Name=='couplelife-prod-waf']"` | `[]` (Web ACL deleted in us-east-1) | [ ] |

---

## Section C: Financial & Billing Verification (Final Sign-off)

- [ ] **AWS Cost Explorer:** Granularity = Daily, Group by Service. Verify that projected daily spend drops to **$0.00 / day** within 24 hours of teardown.
- [ ] **AWS Budgets:** Confirm `couplelife-ai-30day-budget` has no active alerts firing.
- [ ] **Promotional Credits Remaining:** Document remaining credit balance for audit trail: `$_______________ USD`.
- [ ] **Total Spend for Demo Lifecycle:** Document total charges offset against credits: `$_______________ USD`.

**Sign-off Status:**  
[ ] **CLEAN TEARDOWN CONFIRMED — ZERO RECURRING CHARGES ACTIVE**  
Date: ________________________ Signature: ________________________
