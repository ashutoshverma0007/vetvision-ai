# VetVision AI

> Full-stack AI-assisted veterinary clinical platform combining deep learning cutaneous lesion screening (EfficientNet-B0 / ONNX Runtime), rule-based clinical priority triage, automated PDF screening reports, geospatial veterinarian discovery, and role-based veterinary tele-consultation workflows.

---

## Core Architecture & Engineering Highlights

- **Monorepo Architecture (TypeScript + Python)**: npm workspaces sharing strict contracts across `@vetvision/config`, `@vetvision/shared-types`, `@vetvision/validation` (Zod), `@vetvision/api` (Express + Prisma + PostgreSQL), `@vetvision/web` (React 18 + Vite + Tailwind + React Query), and `services/ai` (FastAPI + ONNX Runtime).
- **Decoupled Deep Learning Inference Microservice**:
  - 3-class Lumpy Skin Disease (LSD) lesion classification (`NORMAL`, `MILD`, `SEVERE`) powered by fine-tuned **EfficientNet-B0** exported to **ONNX** (`services/ai/models/efficientnetb0_lsd_v1.onnx`).
  - Leakage-controlled dataset pipeline (perceptual/hash deduplication, stratified split) achieving **90.54% test accuracy**, **0.9151 macro ROC-AUC**, and **0.8335 macro F1** (`n = 148` hold-out test set), with Grad-CAM visual explainability (`services/ai/research/explainability.py`).
  - Fail-safe AI safety contract: reports `MODEL_UNAVAILABLE` if weights/service are offline and flags `LOW_CONFIDENCE` when softmax confidence falls below the threshold (`0.65`) rather than fabricating predictions.
- **Rule-Based Priority Triage & PDF Screening Reports**:
  - Explainable clinical triage engine (`PRIORITY ASSESSMENT`: `ROUTINE`, `MODERATE`, `HIGH`, `URGENT_REVIEW`) combining visual classification probabilities, longitudinal scan history, and owner-reported systemic symptoms.
  - **Clinical Safety Guardrail**: systemic warning signs (e.g., `inability_to_stand`, `severe_weakness`, `rapid_deterioration`) force `URGENT_REVIEW` even if the visual skin scan predicts `NORMAL`.
  - Server-side binary PDF report generation via `pdfkit` (`GET /api/v1/scans/:id/report/pdf`) with 3-class probability bars, embedded scan photograph, rationale bullets, and disclaimer.
- **Geospatial Discovery & Veterinarian Matching**:
  - **Find a Vet** workflow integrating Google Maps JavaScript API & Places API (New) with browser geolocation and radius filtering (`15 km` – `100 km`).
  - Strict separation between public Google Places clinics and registered VetVision practitioners, ranked via **Haversine distance**, verification status, availability, and specialization matching.
- **Clinical Consultation State Machine & Security**:
  - Argon2id password hashing, HTTP-only cookie sessions, Zod input validation, magic-byte file upload verification + SHA-256 checksums, and RBAC (`OWNER`, `VETERINARIAN`, `ADMIN`).
  - Enforced consultation lifecycle (`REQUESTED -> ACCEPTED -> SCHEDULED -> IN_PROGRESS -> COMPLETED`) with immutable finalized clinical notes.

---

## 1. Prerequisites

- **Node.js**: `v20.0.0` or higher
- **npm**: `v10.0.0` or higher
- **Python**: `3.10` – `3.12` (with `pip` and `venv`)
- **PostgreSQL**: `v15` or `v16` (Docker Compose or embedded local Postgres via `npm run db:local`)

---

## 2. Installation

```bash
# Clone the repository
git clone https://github.com/ashutoshverma0007/vetvision-ai.git
cd vetvision-ai

# Install root & workspace npm dependencies
npm install

# Setup Python virtual environment for the AI service
cd services/ai
python -m venv .venv

# Activate virtual environment:
# Windows PowerShell: .venv\Scripts\Activate.ps1
# Linux / macOS:      source .venv/bin/activate

pip install -r requirements.txt
cd ../..
```

---

## 3. Environment Setup

Copy `.env.example` to `.env` in the root directory (and `apps/api/.env` if running API independently):

```bash
cp .env.example .env
```

Optional Google Maps configuration for live map tiles and Google Places discovery:
```ini
GOOGLE_MAPS_API_KEY=your_server_places_api_key_here
VITE_GOOGLE_MAPS_API_KEY=your_browser_maps_js_api_key_here
```
> If Google Maps keys are omitted, the application automatically activates an interactive vector proximity canvas and sample clinic fallback for local development.

---

## 4. Database Setup & Seeding

```bash
# Start PostgreSQL (Docker or local embedded daemon)
docker compose up -d postgres
# OR: npm run db:local

# Push schema & generate Prisma client
npx prisma db push
npm run db:generate

# Populate development seed data
npm run db:seed
```

### Development Seed Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| **Owner** | `owner@vetvision.ai` | `DevOwner123!` |
| **Veterinarian** | `vet@vetvision.ai` | `DevVet123!` |
| **Administrator** | `admin@vetvision.ai` | `DevAdmin123!` |

> Development credentials are intended strictly for local testing.

---

## 5. Running the Platform

```bash
# Start Node API (http://localhost:4000) & React Web App (http://localhost:5173)
npm run dev

# Start Python FastAPI AI Inference Service (http://localhost:8000)
cd services/ai
.venv\Scripts\python main.py
```

---

## 6. Testing & Verification

```bash
# Run backend Vitest suites (RBAC, validation, storage, priority engine, Haversine matching, PDF export, lifecycle)
npm test

# Run AI service Pytest suite (ONNX deployment, preprocessing, inference contracts, dataset splitting)
npm run test:ai

# Typecheck all TypeScript workspaces
npm run typecheck

# Build all workspaces and Vite production bundle
npm run build
```

---

## 7. Docker Compose

```bash
docker compose up -d --build
```

- **Web App**: `http://localhost:80`
- **Node REST API**: `http://localhost:4000`
- **PostgreSQL**: `localhost:5432`
- **AI Service**: Internal network at `http://ai:8000`

---

## Documentation Index

- [Architecture Specification](docs/architecture.md)
- [API Documentation](docs/api.md)
- [Database Schema & Models](docs/database.md)
- [AI Research & Inference Pipeline](docs/ai-pipeline.md)
- [Security Posture & Compliance](docs/security.md)
- [Deployment & Operations](docs/deployment.md)
