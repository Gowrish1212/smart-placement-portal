# Smart Placement Portal — 3-Tier Cloud Web Application

The **Smart Placement Portal** is a 3-tier cloud web application built for college placement cells and deployed on **Amazon Web Services (AWS)** in `ap-south-1` (Mumbai). Instead of managing campus recruitment with manual spreadsheets and email attachments, it gives **Students** a self-service portal to check CGPA eligibility, upload PDF resumes to the cloud, and track application status, while giving **Placement Admins** a real-time dashboard to post drives, review candidates, and update hiring stages.

---

## Architecture Overview

```text
[ Student / Placement Admin Browser ]
                 │
                 ├─── HTTP (Port 80) ───► [ Nginx Reverse Proxy ]
                 │                                  │
                 │                                  ▼
                 │                  [ Node.js + Express REST API ]
                 │                   (Amazon EC2 — t3.micro, Ubuntu)
                 │                   Managed by PM2 Process Manager
                 │                            │            │
                 │               PostgreSQL   │            │ AWS SDK v3
                 │               (Port 5432)  │            │ (Pre-Signed URLs)
                 │                            ▼            ▼
                 │                  [ Amazon RDS ]   [ Amazon S3 ]
                 │                  (db.t4g.micro)   (Private Bucket)
                 │                   Private VPC            ▲
                 └─── Direct TLS PUT / GET (Pre-Signed) ────┘
```

---

## Technologies Used

* **Frontend:** HTML5, CSS3, Vanilla JavaScript (`Fetch API` for REST calls, `localStorage` for JWT session tokens)
* **Backend:** Node.js, Express.js, `pg` (PostgreSQL driver), `jsonwebtoken` (JWT role-based authentication), `bcryptjs` (password hashing), `dotenv` (environment configuration)
* **AWS Cloud Storage SDK:** `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` (AWS SDK v3)
* **AWS Cloud Infrastructure (`ap-south-1` — Mumbai):**
  * **Amazon EC2 (`t3.micro`, Ubuntu):** Runs the Node.js API and Nginx web server
  * **Amazon RDS (`db.t4g.micro`, PostgreSQL):** Stores users, student profiles, job drives, and applications in a private VPC database
  * **Amazon S3 (`smart-placement-resumes-gowrish-2026`):** Private object storage bucket for student PDF resumes
  * **AWS IAM & Security Groups:** Least-privilege IAM keys for S3 access and VPC firewall rules isolating RDS port `5432` from the public internet
* **Production Server Tools:** **Nginx** (reverse proxy routing port `80` HTTP traffic to Node.js on port `5000`) and **PM2** (process manager keeping the Node.js server running continuously)

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | HTML5, CSS3, Vanilla JavaScript (Fetch API, JWT Session Auth) |
| **Backend** | Node.js, Express.js, `pg` (`node-postgres`), `jsonwebtoken`, `bcryptjs`, `dotenv` |
| **AWS SDK** | `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` (v3) |
| **Cloud Services** | Amazon EC2 (Ubuntu), Amazon RDS (PostgreSQL), Amazon S3, AWS IAM, VPC Security Groups |
| **DevOps & Server** | Nginx Reverse Proxy, PM2 Process Manager, Git & GitHub |

---

## How It Was Developed & Deployed (Step-by-Step)

1. **Database & Backend Architecture:** Designed a normalized PostgreSQL schema (`users`, `student_profiles`, `jobs`, `applications`) and built a modular Express REST API (`src/controllers/`, `src/routes/`, `src/middleware/`) with `bcryptjs` password hashing and JWT Role-Based Access Control separating `student` and `admin` portals.
2. **Direct-to-S3 Pre-Signed Resume Pipeline:** Rather than routing heavy PDF uploads through the EC2 server, the backend generates short-lived **AWS S3 Pre-Signed `PUT` URLs** (5-minute expiry) so the browser uploads resumes directly to S3 over TLS, and generates **Pre-Signed `GET` URLs** (1-hour expiry) to view them securely while keeping the S3 bucket completely private (`Block all public access: On`).
3. **Cloud Provisioning on AWS (`ap-south-1`):**
   * Launched a private **RDS PostgreSQL** instance (`smart-placement-db`, `db.t4g.micro`) with public internet access disabled and inbound port `5432` allowed exclusively from the EC2 security group.
   * Created a private **S3 bucket** (`smart-placement-resumes-gowrish-2026`) with scoped CORS rules allowing `PUT`/`GET` requests strictly from the portal's origin.
   * Provisioned an **EC2 Ubuntu** instance (`smart-placement-server`, `t3.micro`), cloned the GitHub repository, configured production `.env` secrets, started the API via **PM2**, and configured **Nginx** as a reverse proxy on port `80`.

---

## Application Screenshots & Walkthrough

### 1. Student Placement Dashboard (`screenshots/live-dashboard.png`)
Displays verified CGPA (`7.50`), active placement drives (`TCS`, `Infosys`), one-click eligibility checks, the Verified S3 Resume Vault, and the student's live application status tracker.

![Student Dashboard](screenshots/live-dashboard.png)

### 2. Placement Admin Dashboard (`screenshots/admin-dashboard.png`)
Shows recruitment KPIs (`Total Students`, `Placed Count`, `Placement Rate`, `Active Jobs`), Quick Actions, Top Recruiters by CTC, department alerts, and the live candidate review pipeline.

![Admin Dashboard](screenshots/admin-dashboard.png)

### 3. End-to-End S3 Resume Retrieval (`screenshots/s3-resume-upload.png`)
Shows the uploaded PDF resume opening directly in the browser via a cryptographic AWS S3 Pre-Signed `GET` URL (`X-Amz-Signature`), proving files are served securely from S3 rather than local EC2 disk.

![S3 Resume Upload](screenshots/s3-resume-upload.png)

---

## AWS Cloud Infrastructure & Security (`ap-south-1`)

### 4. S3 Bucket Objects (`screenshots/aws-infrastructure.png`)
Confirms that uploaded student PDF resumes are stored cleanly inside `smart-placement-resumes-gowrish-2026/resumes/` in `ap-south-1`.

![S3 Objects](screenshots/aws-infrastructure.png)

### 5. S3 Public Access Block (`screenshots/aws-s3-security.png`)
Proves **Block all public access** is turned **On** with zero public bucket policies, protecting student resumes from unauthorized access.

![S3 Block Public Access](screenshots/aws-s3-security.png)

### 6. S3 CORS & Bucket Owner Enforcement (`screenshots/aws-s3-security2.png`)
Shows bucket-owner-enforced ACLs and the JSON CORS policy restricting browser `PUT`/`GET` requests strictly to the portal's origin.

![S3 CORS Policy](screenshots/aws-s3-security2.png)

### 7. Managed RDS PostgreSQL (`screenshots/aws-rds-database.png`)
Shows `smart-placement-db` (`db.t4g.micro`) running PostgreSQL in `ap-south-1c` with **Internet access gateway: Disabled**, proving the database is isolated inside a private VPC.

![RDS Database](screenshots/aws-rds-database.png)

### 8. EC2 Compute Tier (`screenshots/aws-ec2-compute.png`)
Shows `smart-placement-server` (`t3.micro`, Ubuntu) running with `3/3 status checks passed`, hosting the PM2-managed Node.js API and Nginx reverse proxy.

![EC2 Instance](screenshots/aws-ec2-compute.png)

---

## Local Development Setup

1. **Clone the repository:**
   ```bash
   git clone [https://github.com/Gowrish1212/smart-placement-portal.git](https://github.com/Gowrish1212/smart-placement-portal.git)
   cd smart-placement-portal
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Create `.env` in the project root:**
   ```env
   PORT=5000
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=placement_db
   DB_USER=postgres
   DB_PASSWORD=your_postgres_password
   JWT_SECRET=your_jwt_secret_key
   AWS_REGION=ap-south-1
   S3_BUCKET_NAME=your-private-s3-bucket-name
   AWS_ACCESS_KEY_ID=your_iam_access_key_id
   AWS_SECRET_ACCESS_KEY=your_iam_secret_access_key
   ```

4. **Initialize PostgreSQL & start the server:**
   ```bash
   psql -U postgres -d placement_db -f database/schema.sql
   npm start
   ```
   Open `http://localhost:5000` in your browser.