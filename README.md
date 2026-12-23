# HireIQ — AI-Powered Hiring Platform

> A full-stack AI hiring platform that modernizes traditional ATS workflows with automated resume screening, semantic candidate matching, conversational AI interviews, and EEOC bias monitoring. Built with React, Node.js, Python, PostgreSQL, Redis, and OpenAI.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [System Architecture](#2-system-architecture)
3. [Tech Stack](#3-tech-stack)
4. [Features](#4-features)
5. [Quick Start (Local Setup)](#5-quick-start-local-setup)
6. [Architecture Deep Dive](#6-architecture-deep-dive)
7. [Role-Based Access Control](#7-role-based-access-control)
8. [API Reference](#8-api-reference)
9. [Test Credentials](#9-test-credentials)
10. [Environment Variables](#10-environment-variables)

---

## 1. Project Overview

HireIQ automates and improves recruitment by embedding AI at every stage of the hiring pipeline—from job description optimization to post-interview evaluation and bias-safe rejection feedback.

### Traditional ATS vs. HireIQ

| Traditional ATS | HireIQ |
| :--- | :--- |
| Manual resume screening | AI parses and scores every resume automatically |
| Subjective shortlisting | Hybrid semantic + skill matching with explainable scores |
| Manual phone/video scheduling | AI conducts text-based screening interviews |
| No bias detection | EEOC 4/5ths rule monitoring + JD bias scanner |
| Generic rejection emails | AI-generated, bias-safe personalized feedback |
| Limited reporting | Predictive insights, funnel analytics, and bias reports |

---

## 2. System Architecture

```text
+-------------------------------------------------------------------+
|                             BROWSER                               |
|                React 18 + Vite + TailwindCSS                      |
|           Recruiter Dashboard  |  Candidate Portal                |
+---------------------------------+---------------------------------+
                                  | HTTP / WebSocket
+---------------------------------v---------------------------------+
|                        NODE.JS API SERVER                         |
|                    Fastify v4 + TypeScript                        |
|      Auth | Jobs | Applications | Interviews | Analytics          |
|                   JWT + bcrypt + Zod validation                   |
+---------------+-----------------+-----------------+---------------+
                |                 |                 |
+---------------v----+  +---------v------+  +-------v---------------+
|     PostgreSQL     |  |     Redis      |  |   Python AI Service   |
|    (Neon.tech)     |  |   (Upstash)    |  |   FastAPI + GPT-4o    |
|    Prisma ORM      |  |    BullMQ      |  |   Pinecone Vectors    |
+--------------------+  +----------------+  +-----------+-----------+
                                                        |
                                            +-----------v-----------+
                                            |      OpenAI API       |
                                            |  GPT-4o + Embeddings  |
                                            +-----------------------+
```

### Data Flow — Resume Submission

```text
Candidate uploads resume
        |
        v
API receives file -> validates (PDF/DOCX, <10MB)
        |
        v
File saved to local disk (uploads/resumes/)
        |
        v
BullMQ job queued (async, returns 202 Accepted)
        |
        v
Worker picks up job:
  1. Read file from disk
  2. Call Python AI service to parse resume (structured JSON)
  3. Generate embedding (text-embedding-3-large, 1536 dims)
  4. Upsert vector to Pinecone
  5. Compute hybrid match score vs. job requirements
  6. Save AI evaluation & reasoning to PostgreSQL
  7. Update application status -> SCREENED
        |
        v
Recruiter sees ranked candidates in the Kanban pipeline
```

---

## 3. Tech Stack

### Frontend
| Technology | Version | Purpose |
| :--- | :--- | :--- |
| React | 18.3 | UI framework |
| Vite | 5.3 | Build tool & dev server |
| TypeScript | 5.5 | Type safety |
| TailwindCSS | 3.4 | Utility-first styling |
| Zustand | 4.5 | Global auth state management |
| React Query | 5.50 | Server state & caching |
| React Router | 6.25 | Client-side routing |
| Recharts | 2.12 | Analytics charts |
| Radix UI | latest | Accessible UI primitives |
| Socket.io-client | 4.7 | WebSocket for AI interviews |
| Axios | 1.7 | HTTP client |

### Backend (Node.js API)
| Technology | Version | Purpose |
| :--- | :--- | :--- |
| Node.js | 20+ | Runtime |
| Fastify | 4.28 | HTTP framework |
| TypeScript | 5.0 | Type safety |
| Prisma | 5.0 | ORM + migrations |
| PostgreSQL | 15 | Primary database |
| BullMQ | 5.0 | Async job queue |
| ioredis | 5.4 | Redis client |
| JWT + bcrypt | latest | Authentication |
| Nodemailer | latest | Transactional emails |
| Zod | 3.23 | Request validation |
| Winston | 3.13 | Structured logging |

### AI Service (Python)
| Technology | Version | Purpose |
| :--- | :--- | :--- |
| Python | 3.11 | Runtime |
| FastAPI | 0.111 | HTTP framework |
| OpenAI SDK | 1.35 | GPT-4o + embeddings |
| pdfplumber | 0.11 | PDF text extraction |
| docx2txt | 0.8 | DOCX text extraction |
| Pinecone | 4.0 | Vector database |
| scikit-learn | 1.5 | Cosine similarity |
| numpy | 1.26 | Numerical operations |
| Pydantic | 2.7 | Data validation |

### Infrastructure
| Service | Provider | Purpose |
| :--- | :--- | :--- |
| PostgreSQL | Neon.tech (free tier) | Primary database |
| Redis | Upstash (free tier) | Queues + caching |
| Email | Gmail SMTP / Ethereal | Transactional emails |
| File Storage | Local disk | Resume uploads |
| Vector DB | Pinecone (free tier) | Semantic search |

---

## 4. Features

### For Recruiters
- **Job Management** — Create, edit, and publish jobs with a multi-step form
- **AI JD Optimizer** — Scans job descriptions for bias and rewrites them inclusively
- **Candidate Pipeline** — Kanban board (`Applied -> Screened -> Shortlisted -> Interviewing -> Offer`)
- **AI Resume Screening** — Automatic parsing, skill extraction, and 5-dimension scoring
- **Semantic Matching** — Hybrid score: `55%` semantic similarity + `45%` skill coverage
- **AI Interview Scheduling** — One-click scheduling with automated email invites
- **Interview Evaluation** — AI evaluates completed interviews with transcript evidence quotes
- **Bias Monitoring** — EEOC 4/5ths rule applied to selection pass rates by source
- **Analytics Dashboard** — Hiring funnel, applications over time, source breakdown, bias reports
- **Candidate Feedback** — AI-generated, protected-characteristic-safe rejection feedback

### For Candidates
- **Browse Jobs** — Search all open positions across organizations
- **Apply with Resume** — Upload PDF/DOCX for automated AI evaluation
- **My Applications** — Track status, AI match scores, and feedback
- **AI Interview** — Real-time conversational AI interview via WebSocket chat
- **My Profile** — Manage skills, upload resume, and inspect extracted data
- **Email Notifications** — Verification, interview invites, and offer notifications

---

## 5. Quick Start (Local Setup)

### Prerequisites
- Node.js (v20+ recommended) & npm
- Python 3.11
- Accounts/keys for Neon PostgreSQL, Upstash Redis, OpenAI, and Pinecone

### Step 1 — Start the API Server
Open **Terminal 1**:
```powershell
cd apps/api
npm install
npx prisma generate
npm run dev
```
Expected: `HireIQ API running on port 3001`

### Step 2 — Start the AI Service
Open **Terminal 2**:
```powershell
cd apps/ai
venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8001
```
Expected: `Uvicorn running on http://127.0.0.1:8001`

### Step 3 — Start the Frontend
Open **Terminal 3**:
```powershell
cd apps/web
npm install
npm run dev
```
Expected: `Local: http://localhost:5173/`

### Verify Services
```powershell
Invoke-RestMethod "http://localhost:3001/health"
Invoke-RestMethod "http://localhost:8001/health"
```
Then open **http://localhost:5173** in your browser.

---

## 6. Architecture Deep Dive

### API Server (`apps/api`)
- Built with **Fastify v4 + TypeScript** for high performance and plugin-based routing.
- **JWT Authentication** with `bcrypt` (12 rounds), email verification, and password reset flows.
- **Zod** schemas validate all request payloads before database operations.
- **Public vs. Org-Scoped Jobs:** Recruiters only see jobs in their `Organization`, while candidates can browse all `OPEN` jobs via `/jobs/public`.

### AI Services Layer (`apps/ai`)
- Decoupled **Python FastAPI** microservice (interactive docs at `http://localhost:8001/docs`).
- **Concurrent Resume Pipeline:** Extracts text (`pdfplumber`/`docx2txt`), then runs LLM extraction and embedding generation concurrently using `asyncio.gather`.
- **Hybrid Scoring Engine:**
  ```text
  Overall Score = (0.55 x Semantic Score) + (0.45 x Skill Coverage)
  ```
- **Streaming Interviews:** Uses OpenAI streaming via SSE to the Node API, forwarded to the browser over WebSockets.
- **Two-Pass JD Bias Scanner:** Fast regex pass + deep LLM rewrite.
- **EEOC 4/5ths Rule:** Flags groups whose pass rate falls below `80%` of the highest-performing group.
- **Redis Caching:** Caches embeddings (24h TTL) and LLM evaluations/analyses (1h TTL) using SHA-256 keys.

### Database, Queues & Email
- **PostgreSQL + Prisma ORM:** Multi-tenant `Organization` model, `Application` state machine, `AIEvaluation` table (stores scores + reasoning), and a normalized `Skill` graph.
- **BullMQ Worker (`workers/resumeWorker.ts`):** Handles the 9-step resume processing pipeline asynchronously with 3 retry attempts and exponential backoff (5s, 10s, 20s).
- **Email (Nodemailer):** Uses Gmail SMTP in production and falls back to Ethereal in development.
- **Security:** Parameterized Prisma queries (SQLi prevention), React output escaping (XSS), JWT in Authorization headers, MIME/size validation on uploads, and org-scoped queries.

---

## 7. Role-Based Access Control

| Role | Access |
| :--- | :--- |
| `RECRUITER` | Full access to org's jobs, candidates, interviews, and analytics |
| `HIRING_MANAGER` | Same as `RECRUITER` |
| `ADMIN` | Same as `RECRUITER` + organization settings |
| `CANDIDATE` | Own applications, public jobs, own profile, and own interviews |

---

## 8. API Reference

**Base URL:** `http://localhost:3001/api/v1`  
**Auth Header:** `Authorization: Bearer <jwt_token>`

### Auth
```text
POST /auth/register              Create account
POST /auth/login                 Login
GET  /auth/me                    Get current user
POST /auth/verify-email          Verify email with token
POST /auth/resend-verification   Resend verification email
POST /auth/forgot-password       Request password reset
POST /auth/reset-password        Reset password with token
```

### Jobs
```text
GET    /jobs                     List org's jobs (recruiter)
GET    /jobs/public              List all open jobs (candidate)
POST   /jobs                     Create job
GET    /jobs/:id                 Get job detail
PATCH  /jobs/:id                 Update job
DELETE /jobs/:id                 Close job (soft delete)
POST   /jobs/analyze-jd          AI bias + effectiveness analysis
GET    /jobs/:id/candidates      Ranked candidates for job
POST   /jobs/:id/shortlist       Bulk shortlist candidates
GET    /jobs/:id/bias-report     Fairness report for job
```

### Applications
```text
POST  /applications              Submit application (multipart)
GET   /applications/my           Candidate's own applications
GET   /applications/:id          Get application detail
PATCH /applications/:id/status   Update status
GET   /applications/:id/evaluation  AI evaluation breakdown
POST  /applications/:id/feedback Generate rejection feedback
```

### Candidates, Interviews & Analytics
```text
GET  /candidates                 List pipeline candidates (recruiter)
GET  /candidates/me              Own profile (candidate)
POST /candidates/me/resume       Upload resume (candidate)
POST /candidates/me/skills       Add skill (candidate)

GET  /interviews                 List org's interviews (recruiter)
POST /interviews                 Schedule interview + send email
GET  /interviews/:id             Get interview detail
GET  /interviews/my              Candidate's own interviews
WS   /interviews/:id/stream      WebSocket AI interview stream

GET  /analytics/overview               Hiring funnel + stats
GET  /analytics/bias                   Fairness reports
GET  /analytics/predictions/:jobId     Success predictions
GET  /analytics/applications-over-time Time series data
```

---

## 9. Test Credentials

After running `npm run db:seed`:

| Role | Email | Password | Notes |
| :--- | :--- | :--- | :--- |
| Recruiter | `recruiter@acme.com` | `password123` | Acme Corp org, 5 seeded jobs |
| Recruiter | `recruiter2@acme.com` | `password123` | Acme Corp org |
| Candidate | `candidate1@example.com` | `password123` | Alex Rivera, 5 yrs exp |
| Candidate | `candidate2@example.com` | `password123` | Jordan Kim, 4 yrs exp |
| Candidate | `candidate3@example.com` | `password123` | Taylor Morgan, 6 yrs exp |

---

## 10. Environment Variables

Create `apps/api/.env`:

```env
# -- Core ----------------------------------------------------------
JWT_SECRET=your_super_secret_jwt_key
PORT=3001

# -- Database (Neon PostgreSQL) ------------------------------------
DATABASE_URL=postgresql://user:pass@host/db?sslmode=require

# -- Redis (Upstash) -----------------------------------------------
REDIS_URL=rediss://default:password@host:6379

# -- AI Service ----------------------------------------------------
AI_SERVICE_URL=http://localhost:8001
OPENAI_API_KEY=sk-proj-...
OPENAI_MODEL=gpt-3.5-turbo   # or gpt-4o

# -- Vector DB (Pinecone) ------------------------------------------
PINECONE_API_KEY=pcsk_...
PINECONE_INDEX=hireiq-candidates

# -- Email (Gmail SMTP) --------------------------------------------
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your@gmail.com
SMTP_PASS=xxxx_xxxx_xxxx_xxxx
EMAIL_FROM=HireIQ <your@gmail.com>

# -- App -----------------------------------------------------------
APP_URL=http://localhost:5173
CORS_ORIGIN=http://localhost:5173
```

---

*Built with React 18, Node.js 20, Python 3.11, GPT-4o, Pinecone, PostgreSQL, and Redis*  
*HireIQ — 2026*
