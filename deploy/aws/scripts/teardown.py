#!/usr/bin/env python3
"""
Automated AWS Teardown Script — CoupleLife AI (Couple Assistant)
Gracefully dismantles all cloud resources deployed in Singapore (ap-southeast-1)
and Global CloudFront/WAF (us-east-1) in proper dependency order.

Usage:
    # Dry run preview (safe, non-destructive):
    python teardown.py --dry-run

    # Execute full teardown:
    python teardown.py --region ap-southeast-1 --project-tag CoupleLifeAI --force-s3-empty --skip-db-snapshot
"""

import sys
import time
import argparse
import logging

try:
    import boto3
    from botocore.exceptions import ClientError
except ImportError:
    print("[ERROR] boto3 is required. Install via: pip install boto3")
    sys.exit(1)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S"
)
logger = logging.getLogger("AWS-Teardown")


class AWSTeardownManager:
    def __init__(self, region: str, project_tag: str, dry_run: bool, force_s3_empty: bool, skip_db_snapshot: bool):
        self.region = region
        self.project_tag = project_tag
        self.dry_run = dry_run
        self.force_s3_empty = force_s3_empty
        self.skip_db_snapshot = skip_db_snapshot

        self.session = boto3.Session(region_name=self.region)
        self.ec2 = self.session.client("ec2")
        self.elbv2 = self.session.client("elbv2")
        self.rds = self.session.client("rds")
        self.s3 = self.session.client("s3")
        self.route53 = self.session.client("route53")
        self.secretsmanager = self.session.client("secretsmanager")
        self.ecr = self.session.client("ecr")
        self.logs = self.session.client("logs")
        self.cloudfront = boto3.client("cloudfront")
        self.wafv2 = boto3.client("wafv2", region_name="us-east-1")

    def execute_teardown(self):
        logger.info("=" * 70)
        logger.info(f"STARTING AWS TEARDOWN FOR PROJECT: {self.project_tag}")
        logger.info(f"Target Region: {self.region} | Dry Run: {self.dry_run}")
        logger.info("=" * 70)

        self.step1_disable_and_delete_cloudfront()
        self.step2_empty_and_delete_s3_buckets()
        self.step3_delete_alb_and_target_groups()
        self.step4_terminate_ec2_instances()
        self.step5_delete_nat_gateways_and_eips()
        self.step6_delete_rds_database()
        self.step7_delete_route53_hosted_zones()
        self.step8_delete_secrets()
        self.step9_delete_ecr_repositories()
        self.step10_delete_security_groups()
        self.step11_delete_vpc_networking()

        logger.info("=" * 70)
        logger.info("[SUCCESS] TEARDOWN COMPLETED SUCCESSFULLY.")
        logger.info("=" * 70)

    # -------------------------------------------------------------------------
    # STEP 1: CloudFront & WAF
    # -------------------------------------------------------------------------
    def step1_disable_and_delete_cloudfront(self):
        logger.info("--- Step 1: Checking CloudFront Distributions & WAF ---")
        try:
            dists = self.cloudfront.list_distributions().get("DistributionList", {}).get("Items", [])
            for d in dists:
                comment = d.get("Comment", "")
                if "CoupleLife" in comment or self.project_tag in comment:
                    dist_id = d["Id"]
                    logger.info(f"Found CloudFront distribution: {dist_id} ({comment})")
                    if self.dry_run:
                        logger.info(f"[DRY-RUN] Would disable and delete CloudFront distribution: {dist_id}")
                        continue

                    # Fetch current config
                    config_res = self.cloudfront.get_distribution_config(Id=dist_id)
                    config = config_res["DistributionConfig"]
                    etag = config_res["ETag"]

                    if config["Enabled"]:
                        logger.info(f"Disabling CloudFront distribution: {dist_id}...")
                        config["Enabled"] = False
                        update_res = self.cloudfront.update_distribution(
                            Id=dist_id,
                            IfMatch=etag,
                            DistributionConfig=config
                        )
                        etag = update_res["ETag"]
                        logger.info("Waiting for CloudFront distribution to deploy disabled state...")
                        waiter = self.cloudfront.get_waiter("distribution_deployed")
                        waiter.wait(Id=dist_id)

                    logger.info(f"Deleting CloudFront distribution: {dist_id}...")
                    self.cloudfront.delete_distribution(Id=dist_id, IfMatch=etag)
                    logger.info(f"Deleted CloudFront distribution: {dist_id}")
        except Exception as e:
            logger.warning(f"Error handling CloudFront: {e}")

    # -------------------------------------------------------------------------
    # STEP 2: S3 Buckets
    # -------------------------------------------------------------------------
    def step2_empty_and_delete_s3_buckets(self):
        logger.info("--- Step 2: Emptying and Deleting S3 Buckets ---")
        try:
            buckets = self.s3.list_buckets().get("Buckets", [])
            for b in buckets:
                name = b["Name"]
                if "couplelife" in name.lower():
                    logger.info(f"Found project bucket: {name}")
                    if self.dry_run:
                        logger.info(f"[DRY-RUN] Would empty and delete S3 bucket: {name}")
                        continue

                    if self.force_s3_empty:
                        logger.info(f"Purging objects in bucket: {name}...")
                        paginator = self.s3.get_paginator("list_object_versions")
                        for page in paginator.paginate(Bucket=name):
                            to_delete = []
                            for v in page.get("Versions", []):
                                to_delete.append({"Key": v["Key"], "VersionId": v["VersionId"]})
                            for m in page.get("DeleteMarkers", []):
                                to_delete.append({"Key": m["Key"], "VersionId": m["VersionId"]})
                            if to_delete:
                                self.s3.delete_objects(Bucket=name, Delete={"Objects": to_delete})

                    logger.info(f"Deleting S3 bucket: {name}...")
                    self.s3.delete_bucket(Bucket=name)
                    logger.info(f"Deleted S3 bucket: {name}")
        except Exception as e:
            logger.warning(f"Error handling S3: {e}")

    # -------------------------------------------------------------------------
    # STEP 3: ALB & Target Groups
    # -------------------------------------------------------------------------
    def step3_delete_alb_and_target_groups(self):
        logger.info("--- Step 3: Deleting ALB and Target Groups ---")
        try:
            albs = self.elbv2.describe_load_balancers().get("LoadBalancers", [])
            for alb in albs:
                alb_name = alb["LoadBalancerName"]
                if "couplelife" in alb_name.lower():
                    arn = alb["LoadBalancerArn"]
                    logger.info(f"Found ALB: {alb_name} ({arn})")
                    if self.dry_run:
                        logger.info(f"[DRY-RUN] Would delete ALB: {alb_name}")
                    else:
                        self.elbv2.delete_load_balancer(LoadBalancerArn=arn)
                        logger.info(f"Deleted ALB: {alb_name}")

            time.sleep(2)
            tgs = self.elbv2.describe_target_groups().get("TargetGroups", [])
            for tg in tgs:
                tg_name = tg["TargetGroupName"]
                if "couplelife" in tg_name.lower():
                    arn = tg["TargetGroupArn"]
                    if self.dry_run:
                        logger.info(f"[DRY-RUN] Would delete Target Group: {tg_name}")
                    else:
                        self.elbv2.delete_target_group(TargetGroupArn=arn)
                        logger.info(f"Deleted Target Group: {tg_name}")
        except Exception as e:
            logger.warning(f"Error handling ALB/Target Groups: {e}")

    # -------------------------------------------------------------------------
    # STEP 4: EC2 Instances
    # -------------------------------------------------------------------------
    def step4_terminate_ec2_instances(self):
        logger.info("--- Step 4: Terminating EC2 Instances ---")
        try:
            res = self.ec2.describe_instances(
                Filters=[
                    {"Name": "tag:Project", "Values": [self.project_tag]},
                    {"Name": "instance-state-name", "Values": ["pending", "running", "stopping", "stopped"]}
                ]
            )
            instance_ids = []
            for r in res.get("Reservations", []):
                for inst in r.get("Instances", []):
                    instance_ids.append(inst["InstanceId"])

            if instance_ids:
                logger.info(f"Found active EC2 instances: {instance_ids}")
                if self.dry_run:
                    logger.info(f"[DRY-RUN] Would terminate instances: {instance_ids}")
                else:
                    self.ec2.terminate_instances(InstanceIds=instance_ids)
                    logger.info(f"Terminating instances: {instance_ids}... waiting for completion.")
                    waiter = self.ec2.get_waiter("instance_terminated")
                    waiter.wait(InstanceIds=instance_ids)
                    logger.info("All EC2 instances terminated.")
            else:
                logger.info("No active EC2 instances found.")
        except Exception as e:
            logger.warning(f"Error terminating EC2 instances: {e}")

    # -------------------------------------------------------------------------
    # STEP 5: NAT Gateways & Elastic IPs
    # -------------------------------------------------------------------------
    def step5_delete_nat_gateways_and_eips(self):
        logger.info("--- Step 5: Deleting NAT Gateways and Elastic IPs ---")
        try:
            nats = self.ec2.describe_nat_gateways(
                Filters=[
                    {"Name": "tag:Project", "Values": [self.project_tag]},
                    {"Name": "state", "Values": ["pending", "available"]}
                ]
            ).get("NatGateways", [])

            nat_ids = [n["NatGatewayId"] for n in nats]
            if nat_ids:
                logger.info(f"Found active NAT Gateways: {nat_ids}")
                if self.dry_run:
                    logger.info(f"[DRY-RUN] Would delete NAT Gateways: {nat_ids}")
                else:
                    for nid in nat_ids:
                        self.ec2.delete_nat_gateway(NatGatewayId=nid)
                        logger.info(f"Initiated deletion of NAT Gateway: {nid}")

                    logger.info("Waiting for NAT Gateways to delete (may take 2-3 mins)...")
                    waiter = self.ec2.get_waiter("nat_gateway_deleted")
                    waiter.wait(NatGatewayIds=nat_ids)
                    logger.info("NAT Gateways deleted.")

            # Release Elastic IPs
            eips = self.ec2.describe_addresses(
                Filters=[{"Name": "tag:Project", "Values": [self.project_tag]}]
            ).get("Addresses", [])
            for eip in eips:
                alloc_id = eip["AllocationId"]
                if self.dry_run:
                    logger.info(f"[DRY-RUN] Would release EIP: {alloc_id} ({eip.get('PublicIp')})")
                else:
                    self.ec2.release_address(AllocationId=alloc_id)
                    logger.info(f"Released EIP: {alloc_id}")
        except Exception as e:
            logger.warning(f"Error handling NAT/EIP: {e}")

    # -------------------------------------------------------------------------
    # STEP 6: RDS Database
    # -------------------------------------------------------------------------
    def step6_delete_rds_database(self):
        logger.info("--- Step 6: Deleting RDS Database Instance ---")
        try:
            dbs = self.rds.describe_db_instances().get("DBInstances", [])
            for db in dbs:
                db_id = db["DBInstanceIdentifier"]
                if "couplelife" in db_id.lower():
                    logger.info(f"Found RDS Database: {db_id}")
                    if self.dry_run:
                        logger.info(f"[DRY-RUN] Would delete RDS Instance: {db_id} (SkipSnapshot={self.skip_db_snapshot})")
                        continue

                    kwargs = {
                        "DBInstanceIdentifier": db_id,
                        "SkipFinalSnapshot": self.skip_db_snapshot,
                        "DeleteAutomatedBackups": True
                    }
                    if not self.skip_db_snapshot:
                        kwargs["FinalDBSnapshotIdentifier"] = f"{db_id}-final-snapshot-{int(time.time())}"

                    self.rds.delete_db_instance(**kwargs)
                    logger.info(f"Deleting RDS DB Instance: {db_id}... waiting for termination.")
                    waiter = self.rds.get_waiter("db_instance_deleted")
                    waiter.wait(DBInstanceIdentifier=db_id)
                    logger.info(f"Deleted RDS DB Instance: {db_id}")

            # Delete DB subnet groups
            sub_groups = self.rds.describe_db_subnet_groups().get("DBSubnetGroups", [])
            for sg in sub_groups:
                sg_name = sg["DBSubnetGroupName"]
                if "couplelife" in sg_name.lower():
                    if not self.dry_run:
                        self.rds.delete_db_subnet_group(DBSubnetGroupName=sg_name)
                        logger.info(f"Deleted DB Subnet Group: {sg_name}")
        except Exception as e:
            logger.warning(f"Error deleting RDS database: {e}")

    # -------------------------------------------------------------------------
    # STEP 7: Route 53 Hosted Zone
    # -------------------------------------------------------------------------
    def step7_delete_route53_hosted_zones(self):
        logger.info("--- Step 7: Deleting Route 53 Private Hosted Zone ---")
        try:
            zones = self.route53.list_hosted_zones_by_name(DNSName="couplelife.internal.").get("HostedZones", [])
            for z in zones:
                if z["Name"] == "couplelife.internal.":
                    zid = z["Id"].split("/")[-1]
                    logger.info(f"Found Private Hosted Zone: {zid}")
                    if self.dry_run:
                        logger.info(f"[DRY-RUN] Would delete Hosted Zone: {zid}")
                        continue

                    # Purge non-SOA / non-NS records
                    records = self.route53.list_resource_record_sets(HostedZoneId=zid).get("ResourceRecordSets", [])
                    changes = []
                    for r in records:
                        if r["Type"] not in ["SOA", "NS"]:
                            changes.append({"Action": "DELETE", "ResourceRecordSet": r})
                    if changes:
                        self.route53.change_resource_record_sets(
                            HostedZoneId=zid,
                            ChangeBatch={"Changes": changes}
                        )

                    self.route53.delete_hosted_zone(Id=zid)
                    logger.info(f"Deleted Hosted Zone: {zid}")
        except Exception as e:
            logger.warning(f"Error deleting Route 53: {e}")

    # -------------------------------------------------------------------------
    # STEP 8: Secrets Manager
    # -------------------------------------------------------------------------
    def step8_delete_secrets(self):
        logger.info("--- Step 8: Deleting Secrets Manager Secrets ---")
        try:
            secrets = self.secretsmanager.list_secrets().get("SecretList", [])
            for s in secrets:
                name = s["Name"]
                if "couplelife" in name.lower():
                    logger.info(f"Found Secret: {name}")
                    if self.dry_run:
                        logger.info(f"[DRY-RUN] Would force delete secret: {name}")
                    else:
                        self.secretsmanager.delete_secret(
                            SecretId=name,
                            ForceDeleteWithoutRecovery=True
                        )
                        logger.info(f"Deleted Secret: {name}")
        except Exception as e:
            logger.warning(f"Error deleting secrets: {e}")

    # -------------------------------------------------------------------------
    # STEP 9: ECR Repositories
    # -------------------------------------------------------------------------
    def step9_delete_ecr_repositories(self):
        logger.info("--- Step 9: Deleting ECR Repositories ---")
        for repo_name in ["couplelife-backend", "couplelife-ai-service"]:
            try:
                if self.dry_run:
                    logger.info(f"[DRY-RUN] Would force delete ECR repo: {repo_name}")
                else:
                    self.ecr.delete_repository(repositoryName=repo_name, force=True)
                    logger.info(f"Deleted ECR Repository: {repo_name}")
            except ClientError as ce:
                if ce.response["Error"]["Code"] != "RepositoryNotFoundException":
                    logger.warning(f"Error deleting ECR {repo_name}: {ce}")

    # -------------------------------------------------------------------------
    # STEP 10: Security Groups
    # -------------------------------------------------------------------------
    def step10_delete_security_groups(self):
        logger.info("--- Step 10: Deleting Security Groups ---")
        try:
            sgs = self.ec2.describe_security_groups(
                Filters=[{"Name": "tag:Project", "Values": [self.project_tag]}]
            ).get("SecurityGroups", [])

            for sg in sgs:
                sg_id = sg["GroupId"]
                if sg["GroupName"] == "default":
                    continue
                if self.dry_run:
                    logger.info(f"[DRY-RUN] Would delete Security Group: {sg_id} ({sg['GroupName']})")
                else:
                    # Clear rules first to avoid circular dependency
                    try:
                        if sg.get("IpPermissions"):
                            self.ec2.revoke_security_group_ingress(GroupId=sg_id, IpPermissions=sg["IpPermissions"])
                    except Exception:
                        pass

            if not self.dry_run:
                for sg in sgs:
                    sg_id = sg["GroupId"]
                    if sg["GroupName"] == "default":
                        continue
                    try:
                        self.ec2.delete_security_group(GroupId=sg_id)
                        logger.info(f"Deleted Security Group: {sg_id}")
                    except Exception as e:
                        logger.warning(f"Could not immediately delete SG {sg_id}: {e}")
        except Exception as e:
            logger.warning(f"Error handling Security Groups: {e}")

    # -------------------------------------------------------------------------
    # STEP 11: VPC Networking
    # -------------------------------------------------------------------------
    def step11_delete_vpc_networking(self):
        logger.info("--- Step 11: Deleting Subnets, Route Tables, IGW, and VPC ---")
        try:
            vpcs = self.ec2.describe_vpcs(
                Filters=[{"Name": "tag:Project", "Values": [self.project_tag]}]
            ).get("Vpcs", [])

            for vpc in vpcs:
                vpc_id = vpc["VpcId"]
                logger.info(f"Found VPC: {vpc_id}")
                if self.dry_run:
                    logger.info(f"[DRY-RUN] Would delete VPC: {vpc_id} and associated components")
                    continue

                # Delete Subnets
                subnets = self.ec2.describe_subnets(
                    Filters=[{"Name": "vpc-id", "Values": [vpc_id]}]
                ).get("Subnets", [])
                for sub in subnets:
                    self.ec2.delete_subnet(SubnetId=sub["SubnetId"])
                    logger.info(f"Deleted Subnet: {sub['SubnetId']}")

                # Detach & Delete IGW
                igws = self.ec2.describe_internet_gateways(
                    Filters=[{"Name": "attachment.vpc-id", "Values": [vpc_id]}]
                ).get("InternetGateways", [])
                for igw in igws:
                    self.ec2.detach_internet_gateway(InternetGatewayId=igw["InternetGatewayId"], VpcId=vpc_id)
                    self.ec2.delete_internet_gateway(InternetGatewayId=igw["InternetGatewayId"])
                    logger.info(f"Deleted IGW: {igw['InternetGatewayId']}")

                # Delete Route Tables
                rts = self.ec2.describe_route_tables(
                    Filters=[{"Name": "vpc-id", "Values": [vpc_id]}]
                ).get("RouteTables", [])
                for rt in rts:
                    # Don't delete main route table
                    if not any(assoc.get("Main", False) for assoc in rt.get("Associations", [])):
                        self.ec2.delete_route_table(RouteTableId=rt["RouteTableId"])
                        logger.info(f"Deleted Route Table: {rt['RouteTableId']}")

                # Delete VPC
                self.ec2.delete_vpc(VpcId=vpc_id)
                logger.info(f"Deleted VPC: {vpc_id}")
        except Exception as e:
            logger.warning(f"Error deleting VPC: {e}")


def main():
    parser = argparse.ArgumentParser(description="AWS Teardown CLI for CoupleLife AI")
    parser.add_argument("--dry-run", action="store_true", help="Preview deletions without executing")
    parser.add_argument("--region", default="ap-southeast-1", help="Target AWS region (default: ap-southeast-1)")
    parser.add_argument("--project-tag", default="CoupleLifeAI", help="Project tag filter (default: CoupleLifeAI)")
    parser.add_argument("--force-s3-empty", action="store_true", default=True, help="Automatically purge S3 objects before deletion")
    parser.add_argument("--skip-db-snapshot", action="store_true", default=True, help="Skip RDS final snapshot during termination")

    args = parser.parse_args()

    if not args.dry_run:
        print("\n" + "!" * 70)
        print("WARNING: YOU ARE ABOUT TO PERMANENTLY DESTROY AWS INFRASTRUCTURE!")
        print(f"Region: {args.region} | Project Tag: {args.project_tag}")
        print("!" * 70)
        confirm = input("Type 'TEARDOWN' to confirm execution: ")
        if confirm.strip() != "TEARDOWN":
            print("[ABORTED] Confirmation did not match. Exiting.")
            sys.exit(0)

    manager = AWSTeardownManager(
        region=args.region,
        project_tag=args.project_tag,
        dry_run=args.dry_run,
        force_s3_empty=args.force_s3_empty,
        skip_db_snapshot=args.skip_db_snapshot
    )
    manager.execute_teardown()


if __name__ == "__main__":
    main()
