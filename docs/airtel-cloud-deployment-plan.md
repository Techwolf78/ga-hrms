# GA-HRMS — Airtel Cloud Deployment Plan

> **Account:** `gryphon` (Existing Airtel Cloud Account)  
> **New Cell:** `hrms` *(fully isolated from `rxone` — separate VPC, VM, DB & buckets)*  
> **Region / AZ:** `South-AZ1`  
> **Setup Type:** Developer self-managed (**₹0 setup fee**)

---

## 1. Architecture Overview

```mermaid
flowchart LR
    U["Users (Browser / Mobile)"] -->|"HTTPS :443"| NG["Nginx + Let's Encrypt SSL"]
    subgraph CELL["Airtel Cloud Cell: hrms (VPC 10.1.0.0/24)"]
        NG --> API["Node.js / Express (PM2)"]
        API -->|"localhost :5432"| PG["PostgreSQL (ga_hrms)"]
        API -->|"S3-compatible API"| S3["Bucket: hrms-store"]
        CRON["Daily pg_dump Cron"] -->|"S3-compatible API"| BK["Bucket: hrms-db-backups"]
    end
    API -->|"SMTP :587 (TLS)"| M365["Office 365 (hrmsadmin@gryphonacademy.co.in)"]
```

---

## 2. Airtel Cloud Resources Checklist

Create resources inside the **`hrms` cell** in this exact order:

### 2.1 Networking (`Networking → ...`)
- [ ] **VPC:** `hrms_vpc`
  - IPv4 CIDR: `10.1.0.0/24` *(non-overlapping with `rxone_vpc` `10.0.0.0/24`)*
- [ ] **Security Group:** `hrms-app-sg`
  - **Inbound Rules:**
    | Port | Protocol | Source | Purpose |
    | :---: | :---: | :--- | :--- |
    | `22` | TCP | Office / Dev IP only | SSH access |
    | `80` | TCP | `0.0.0.0/0` | HTTP → redirect to HTTPS |
    | `443` | TCP | `0.0.0.0/0` | HTTPS (API / App) |
    - **Do NOT open `5432` (PostgreSQL)** publicly — keep bound to `127.0.0.1`.
  - **Outbound Rules:** Allow all *(apt, npm, SSL renewal, AWS SES, Object Storage)*.
- [ ] **Public IP (Static IPv4):** `hrms-public-ip` *(attach to `hrms-server`)*.

### 2.2 Storage (`Storage → ...`)
> **Note:** On Airtel Cloud, VM block disks are billed separately from Compute Engine.

- [ ] **Volume (Block Storage):** `hrms-root-vol`
  - Size: **80 GiB** *(or **100 GiB** if minimum)*
  - Type: `Default Backend`
  - AZ: `South-AZ1`
  - Attach to: `hrms-server`
- [ ] **Object Storage Buckets (Private, `South-AZ1`):**
  - `hrms-store` — employee documents, geo-selfies, offer/probation letters, payslips
  - `hrms-db-backups` — daily automated compressed `pg_dump` backups *(replaces paid ₹8.80/GB VM snapshots)*
  - Generate dedicated S3-compatible **Access Key + Secret Key** scoped only to `hrms-*` buckets.

### 2.3 Compute (`Compute → Virtual Machines`)
- [ ] **Virtual Machine:** `hrms-server`
  - Flavor: **2 vCPU, 4 GB RAM** *(same Ubuntu OS as `rxone`)*
  - VPC: `hrms_vpc`
  - Security Group: `hrms-app-sg`
  - Attached Volume: `hrms-root-vol` (80–100 GiB)
  - Attached Public IP: `hrms-public-ip`
  - SSH Key Pair: dedicated key for `hrms-server`

---

## 3. Inside-VM Setup Steps (via SSH)

### 3.1 System Update, Swap (2 GB) & Firewall
```bash
sudo apt update && sudo apt upgrade -y

# Add 2 GB swap safety net (helps during PDF generation & payroll runs)
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# OS-level firewall (defense in depth)
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

### 3.2 Install Core Stack
- [ ] **Node.js (LTS)** + **PM2** (`npm i -g pm2 && pm2 install pm2-logrotate`)
- [ ] **PostgreSQL** (`sudo apt install postgresql -y`)
  - Keep `listen_addresses = 'localhost'` (default)
  - Create dedicated DB `ga_hrms` and least-privilege DB user
- [ ] **Nginx** + **Certbot** (`sudo apt install nginx certbot python3-certbot-nginx -y`)
  - Configure reverse proxy for `api.<yourdomain>` → Node.js backend port
  - Issue free SSL certificate: `sudo certbot --nginx -d api.<yourdomain>`
  - *(Verify auto-renewal: `sudo certbot renew --dry-run`)*

### 3.3 Deploy Backend & Environment
- [ ] Clone `ga-hrms-backend` and install dependencies
- [ ] Configure `.env` (production):
  - `DATABASE_URL` pointing to `127.0.0.1:5432/ga_hrms`
  - Airtel Object Storage endpoint, region, bucket (`hrms-store`), Access Key, Secret Key
  - AWS SES SMTP / API credentials (`ap-south-1`)
  - Strong JWT secret & frontend CORS origin
- [ ] Run database migrations
- [ ] Start with PM2 and enable startup on reboot:
  ```bash
  pm2 start dist/index.js --name ga-hrms-api
  pm2 save
  pm2 startup
  ```

### 3.4 Automated Daily Database Backups (`hrms-db-backups`)
- [ ] Configure a daily cron job (`crontab -e`, e.g. `0 2 * * *` = 2:00 AM IST):
  - Run `pg_dump -U <user> -d ga_hrms | gzip > /tmp/ga_hrms_$(date +%F).sql.gz`
  - Upload to `s3://hrms-db-backups/daily/` using `aws s3 cp --endpoint-url=<airtel-s3-endpoint>`
  - Delete local `/tmp/*.sql.gz` after successful upload
  - Add bucket lifecycle rule to auto-expire backups older than **30 days** (or retain monthly snapshots)
- [ ] Test **one full restore** into a temporary DB to verify backups work!

---

## 4. External Services (Outside Airtel Cloud)

- [ ] **DNS (`A` Record):** Point `api.<yourdomain>` → `hrms-public-ip`
- [ ] **Email — Office 365 SMTP (₹0 extra — already live!):**
  - `SMTP_HOST=smtp.office365.com`
  - `SMTP_PORT=587`
  - `SMTP_USER=hrmsadmin@gryphonacademy.co.in`
  - `SMTP_PASS="<mailbox-password>"`
  - `EMAIL_FROM="GA-HRMS <hrmsadmin@gryphonacademy.co.in>"`
  - Authenticated SMTP enabled in M365 Admin Center; every sent email appears automatically in Outlook's **Sent Items** tab.

---

## 5. What NOT to Create (Cost Savings)

- **No separate DB VM** — PostgreSQL runs cleanly on the same 4 GB VM.
- **No Load Balancer** — unnecessary for a single VM.
- **No paid Airtel VM Backup** (`₹8.80/GB/mo`) — use daily `pg_dump` → `hrms-db-backups` (`~₹1.80–₹1.98/GB/mo`).
- **No NAT Gateway / Kubernetes / Baremetal Server.**

---

## 6. Estimated Monthly & Yearly Cost

> Based on our live **`gryphon` CostLens rate card** (`16 GB = ₹308/day`, `8 GB = ₹154/day`, `Public IP = ₹9/day`, `Block Storage = ₹6/GB/mo`) and AWS SES `ap-south-1` pricing (\$1 ≈ ₹92.50).

| Component | Specs | Airtel `hrms` Cell (excl. GST) | AWS Lightsail Benchmark (excl. GST) |
| :--- | :--- | :---: | :---: |
| **VM** | 2 vCPU, 4 GB RAM, Ubuntu | ~₹2,310 *(₹77/day × 30)* | ₹2,220 *(incl. 80 GB + IP)* |
| **Block Storage** | 80 GB SSD Volume | ~₹480 *(₹6/GB/mo)* | Included |
| **Public IP** | 1 Static IPv4 | ~₹270 *(₹9/day × 30)* | Included |
| **Object Storage** | ~20 GB (`hrms-store` + `hrms-db-backups`) | ~₹40 | ~₹55 |
| **Transactional Email** | Office 365 SMTP (`hrmsadmin@gryphonacademy.co.in`) | **₹0** *(existing M365)* | ~₹93 |
| **Setup Fee** | Developer self-setup | **₹0** | **₹0** |
| **Subtotal (excl. GST)** | | **~₹3,100 / mo** | **~₹2,367 / mo** |
| **Total (incl. 18% GST)** | | **~₹3,658 / mo** | **~₹2,793 / mo** |
| **Yearly (incl. 18% GST)** | | **~₹43,896 / yr** | **~₹33,517 / yr** |

*Confirm with Ashish that the new `hrms` cell uses the exact same `gryphon` Monthly Commit rate card as `rxone` (the public Airtel calculator shows higher rates, e.g. `₹3,388/mo` for Compute).*

---

## 7. Post-Deployment Verification Checklist

- [ ] `https://api.<yourdomain>/health` returns HTTP 200 with valid SSL
- [ ] Port `5432` is **unreachable** from outside the VM
- [ ] File upload & presigned download work with `hrms-store`
- [ ] Test email sends via AWS SES and lands in inbox (not spam)
- [ ] Manual run of backup cron uploads `.sql.gz` to `hrms-db-backups`
- [ ] `pm2 status` shows app online; rebooting VM brings API + Nginx + PostgreSQL back automatically
- [ ] CostLens shows `hrms` cell resources billed at expected daily commit rates

