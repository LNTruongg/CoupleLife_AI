
# CoupleLife AI

CoupleLife AI is a platform for location recommendations and date planning for couples in Ho Chi Minh City. It combines location data, semantic search, recommendation algorithms, and route optimization to help users build itineraries that suit their preferences, schedules, and budgets.

The system is built as a full-stack application and deployed on AWS in the Singapore Region (ap-southeast-1).

## 🎬 Project Demo

<p align="center">
  <a href="https://www.youtube.com/watch?v=PHCZ3AdHt4U">
    <img src="https://img.youtube.com/vi/PHCZ3AdHt4U/maxresdefault.jpg" width="800" alt="Project Demo">
  </a>
</p>

<p align="center">
  <a href="https://www.youtube.com/watch?v=PHCZ3AdHt4U">
    <img src="https://img.shields.io/badge/Watch%20Demo-FF0000?style=for-the-badge&logo=youtube&logoColor=white">
  </a>
</p>

## Authors

CoupleLife AI is designed and developed by:

| Full Name | Email |
| :--- | :--- |
| **Lê Nhật Trường** | lenhattruongbt71@gmail.com |
| **Trần Thành Phú** | thanhphutv0@gmail.com |
| **Hoàng Trọng Đàn** | hoangdan210705@gmail.com |
| **Dương Ngọc Hân** | dngochan89@gmail.com |
| **Võ Kim Đắc** | vokindac@gmail.com |

## Project Links

| Item | Link |
| :--- | :--- |
| Website | [CoupleLife AI](https://d2e5dd7odfq09h.cloudfront.net/) |
| Demo Video | [YouTube](https://youtu.be/PHCZ3AdHt4U) |
| Source Code | [GitHub Repository](https://github.com/LNTruongg/CoupleLife_AI) |
| Cost Estimate | [AWS Pricing Calculator](https://calculator.aws/#/estimate?id=01ec0aee30504f4a008d08d0db765ffb13d06485) |

## Key Features

- **Location Discovery:** Find restaurants, cafés, and recreational venues based on user needs.
- **Smart Recommendations:** Combine semantic search with criteria such as preferences, distance, and cost to rank locations.
- **Route-Based Search:** Discover locations along the route between the starting point and destination.
- **Date Itinerary Planning:** Select, add, remove, and reorder stops on the map.
- **Itinerary Optimization:** Calculate distances and travel times while accounting for budget and opening-hour constraints.
- **AI Assistant:** Help users find suitable locations and refine itineraries based on their needs.
- **AI-Powered Tarot:** Interpret Tarot card meanings and offer reflective insights into love, relationships, and everyday life.
- **Account Management:** Register, log in, save itineraries, and recover passwords using email OTP.

## Technology Stack

| Component | Technology |
| :--- | :--- |
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| UI & Animation | Lucide Icons, Framer Motion, GSAP |
| Backend | Python, FastAPI, RESTful API |
| AI Service | Python, FastAPI, Hybrid Recommendation |
| Large Language Model | Groq API — GPT-OSS-20B |
| Embedding Model | BGE-M3 — Cloudflare Workers AI |
| Semantic Search | Vector Search, Semantic Similarity |
| Recommendation Engine | Hybrid Ranking, Multi-Criteria Recommendation |
| Route Planning | OSRM (Open Source Routing Machine) |
| Route Optimization | 2-opt Algorithm |
| Geospatial Data | OpenStreetMap (OSM) |
| Interactive Map | Leaflet |
| Database | PostgreSQL |
| Database Migration | Alembic |
| Authentication | JWT, Session Management |
| Email & OTP | Gmail SMTP |
| Automated Testing | Pytest |
| Containerization | Docker |
| Container Registry | Amazon ECR |
| CI/CD | GitHub Actions |
| Deployment Strategy | Rolling Deployment, Rollback |
| Cloud Authentication | AWS IAM, OpenID Connect (OIDC) |
| Secrets Management | AWS Secrets Manager |
| Application Security | AWS WAF, Security Groups |
| Monitoring | Amazon CloudWatch, Amazon SNS |
| Cloud Infrastructure | Amazon Web Services (AWS) |
| Version Control | Git, GitHub |

## System Architecture

The application consists of three main components: the frontend, backend, and AI service.

```text
Frontend (React + TypeScript)
            |
            | REST API
            v
Backend (FastAPI)
     |            |
     |            +---- PostgreSQL
     |
     v
AI Service (FastAPI)
     |
     +---- Groq API
     +---- Cloudflare Workers AI
     +---- OSRM
```

- **Frontend:** Handles the user interface, maps, location search, and user interactions.
- **Backend:** Manages accounts, authentication, location data, itineraries, and database connections.
- **AI Service:** Handles semantic search, location ranking, itinerary optimization, and integration with AI services.

## AWS Deployment Architecture

The system is deployed across two Availability Zones to improve availability and minimize disruption if a server fails.

```text
                         Users
                           |
                         HTTPS
                           |
                  CloudFront + WAF
                      /         \
                     /           \
              Private S3         ALB
              (Frontend)      /       \
                             /         \
                   Private EC2 A    Private EC2 B
                   +-----------+    +-----------+
                   | Backend   |    | Backend   |
                   | AI Service|    | AI Service|
                   +-----------+    +-----------+
                             \         /
                              \       /
                           RDS PostgreSQL
                               Multi-AZ
```

### AWS Services

| Service | Role |
| :--- | :--- |
| Amazon VPC | Provides a private network with six subnets across two Availability Zones |
| Internet Gateway | Connects public resources to the internet |
| NAT Gateway | Allows EC2 instances in private subnets to access external services |
| Amazon EC2 | Runs the backend and AI service in Docker containers |
| Auto Scaling Group | Maintains the required number of EC2 instances for the application |
| Application Load Balancer | Distributes traffic and checks server health |
| Amazon RDS | Stores PostgreSQL data in a Multi-AZ configuration |
| Amazon S3 | Stores frontend files |
| Amazon CloudFront | Delivers content and provides HTTPS access |
| AWS WAF | Protects the application from abnormal requests |
| Amazon ECR | Stores Docker images |
| AWS IAM | Manages access permissions and authenticates GitHub Actions through OIDC |
| AWS Secrets Manager | Manages sensitive configuration information |
| AWS Systems Manager | Manages and deploys the application on EC2 instances |
| Amazon CloudWatch | Monitors resources and system health |
| Amazon SNS | Supports alert notifications |
| AWS CloudTrail | Tracks AWS API activity |
| AWS Budgets | Tracks costs and configures budget alerts |

### Network Design

- 1 VPC with CIDR 10.0.0.0/16.
- 2 Availability Zones in the Singapore Region.
- 2 public subnets for the ALB and NAT Gateways.
- 2 private application subnets for EC2 instances.
- 2 private database subnets for RDS.
- 2 NAT Gateways, one in each Availability Zone.
- An S3 Gateway Endpoint provides access to Amazon S3 from private subnets.
- Security Groups control traffic between components.

### Application Deployment

Each EC2 instance runs two Docker containers:

| Container | Port |
| :--- | :--- |
| Backend | 8080 |
| AI Service | 8000 |

The Application Load Balancer forwards API requests to the backend. The backend communicates with the AI service over an internal Docker network and connects to Amazon RDS PostgreSQL.

The frontend is built into static files, stored in a private S3 bucket, and delivered through CloudFront using Origin Access Control (OAC).

## CI/CD

Testing and deployment are automated through GitHub Actions.

```text
GitHub Repository
        |
        v
GitHub Actions
        |
        +---- Automated Testing
        +---- Frontend Build
        +---- Docker Build
        |
        v
AWS IAM OIDC Authentication
        |
        +---- Push Docker Images to ECR
        +---- Deploy Frontend to S3
        +---- CloudFront Invalidation
        +---- Database Migration
        +---- Rolling Deployment via SSM
        +---- Health Check
```

The pipeline uses IAM OIDC to authenticate with AWS without storing long-term AWS access keys in GitHub.

The backend and AI service are updated sequentially across the EC2 instances. The system checks application health after deployment and supports rollback if the new version fails.

## Repository Structure

```text
CoupleLife-AI/
├── frontend/           # User interface
├── backend/            # Backend API and business logic
├── ai-service/         # AI Recommendation Service
├── deploy/             # Deployment configuration and documentation
├── scripts/            # Utility scripts
├── .github/workflows/  # GitHub Actions workflows
└── README.md
```

## Local Development Setup

### Prerequisites

- Node.js and npm
- Python 3.10+
- PostgreSQL
- Docker
- Git

### Clone the Repository

```bash
git clone https://github.com/LNTruongg/CoupleLife_AI.git
cd CoupleLife_AI
```

Access to the GitHub repository is required.

### Run the Frontend

```bash
cd frontend
npm install
npm run dev
```

The frontend runs at the following address by default:

```text
http://localhost:5173
```

### Run the AI Service

```bash
cd ai-service
python -m venv .venv
```

Activate the virtual environment in Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
```

Or on Linux/macOS:

```bash
source .venv/bin/activate
```

Install the required dependencies:

```bash
pip install -r requirements.txt
```

Configure the AI service environment variables before starting the server.

```bash
python -m uvicorn server:app --host 127.0.0.1 --port 8000 --reload
```

### Configure the Backend

The backend requires a PostgreSQL connection and configuration for communication with the AI service.

Before starting the backend, set the environment variables, establish the database connection, and run migrations according to the configuration in the backend directory.

### Default Service Ports

| Service | Address |
| :--- | :--- |
| Frontend | http://localhost:5173 |
| Backend | http://localhost:8080 |
| AI Service | http://127.0.0.1:8000 |
| PostgreSQL | localhost:5432 |

## Security

- Do not store API keys, passwords, or database connection details directly in the source code.
- Use environment variables for local development and AWS Secrets Manager for production deployments.
- The backend and AI service are deployed in private subnets.
- The S3 bucket does not allow direct public access.
- Use CloudFront, AWS WAF, and Security Groups to control access.
- Use IAM OIDC for the CI/CD pipeline.

## AWS Operating Costs

Costs are estimated using AWS Pricing Calculator based on the current deployment configuration.

| Item | Estimated Cost |
| :--- | ---: |
| VPC, NAT Gateway, and Public IPv4 | $101.32/month |
| Amazon RDS | $46.40/month |
| Amazon EC2 and EBS | $42.38/month |
| Application Load Balancer | $24.24/month |
| AWS WAF | $7.60/month |
| Other services | $3.83/month |
| **Total Monthly Cost** | **$223.77** |
| **Estimated Cost for 14 Days** | **Approximately $103** |

Actual costs depend on operating time, traffic, and resource usage.

[View the detailed estimate on AWS Pricing Calculator](https://calculator.aws/#/estimate?id=01ec0aee30504f4a008d08d0db765ffb13d06485)

## Future Enhancements

- Collaborative itinerary planning and sharing between two users.
- Integrate date reminders.
- Adjust itineraries based on weather and traffic conditions.
- Expand location datasets to other cities.
- Improve recommendation quality and itinerary optimization algorithms.
- Explore integration with Amazon Bedrock.
- Use Amazon Route 53 and AWS Certificate Manager for a custom domain.
- Explore Amazon SQS, ElastiCache, and ECS Fargate.
- Strengthen security and optimize operating costs.

## Copyright

Copyright © 2026 CoupleLife AI.

Copyright belongs to the authors listed above.
All rights reserved.
