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
Data Flow — Resume SubmissionPlaintextCandidate uploads resume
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
3. Tech StackFrontendTechnologyVersionPurposeReact18.3UI frameworkVite5.3Build tool & dev serverTypeScript5.5Type safetyTailwindCSS3.4Utility-first stylingZustand4.5Global auth state managementReact Query5.50Server state & cachingReact Router6.25Client-side routingRecharts2.12Analytics chartsRadix UIlatestAccessible UI primitivesSocket.io-client4.7WebSocket for AI interviewsAxios1.7HTTP clientBackend (Node.js API)TechnologyVersionPurposeNode.js20+RuntimeFastify4.28HTTP frameworkTypeScript5.0Type safetyPrisma5.0ORM + migrationsPostgreSQL15Primary databaseBullMQ5.0Async job queueioredis5.4Redis clientJWT + bcryptlatestAuthenticationNodemailerlatestTransactional emailsZod3.23Request validationWinston3.13Structured loggingAI Service (Python)TechnologyVersionPurposePython3.11RuntimeFastAPI0.111HTTP frameworkOpenAI SDK1.35GPT-4o + embeddingspdfplumber0.11PDF text extractiondocx2txt0.8DOCX text extractionPinecone4.0Vector databasescikit-learn1.5Cosine similaritynumpy1.26Numerical operationsPydantic2.7Data validationInfrastructureServiceProviderPurposePostgreSQLNeon.tech (free tier)Primary databaseRedisUpstash (free tier)Queues + cachingEmailGmail SMTP / EtherealTransactional emailsFile StorageLocal diskResume uploadsVector DBPinecone (free tier)Semantic search4. FeaturesFor RecruitersJob Management — Create, edit, and publish jobs with a multi-step formAI JD Optimizer — Scans job descriptions for bias and rewrites them inclusivelyCandidate Pipeline — Kanban board (Applied -> Screened -> Shortlisted -> Interviewing -> Offer)AI Resume Screening — Automatic parsing, skill extraction, and 5-dimension scoringSemantic Matching — Hybrid score: 55% semantic similarity + 45% skill coverageAI Interview Scheduling — One-click scheduling with automated email invitesInterview Evaluation — AI evaluates completed interviews with transcript evidence quotesBias Monitoring — EEOC 4/5ths rule applied to selection pass rates by sourceAnalytics Dashboard — Hiring funnel, applications over time, source breakdown, bias reportsCandidate Feedback — AI-generated, protected-characteristic-safe rejection feedbackFor CandidatesBrowse Jobs — Search all open positions across organizationsApply with Resume — Upload PDF/DOCX for automated AI evaluationMy Applications — Track status, AI match scores, and feedbackAI Interview — Real-time conversational AI interview via WebSocket chatMy Profile — Manage skills, upload resume, and inspect extracted dataEmail Notifications — Verification, interview invites, and offer notifications5. Quick Start (Local Setup)PrerequisitesNode.js (v20+ recommended) & npmPython 3.11Accounts/keys for Neon PostgreSQL, Upstash Redis, OpenAI, and PineconeStep 1 — Start the API ServerOpen Terminal 1:PowerShellcd apps/api
npm install
npx prisma generate
npm run dev
Expected: HireIQ API running on port 3001Step 2 — Start the AI ServiceOpen Terminal 2:PowerShellcd apps/ai
venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8001
Expected: Uvicorn running on [http://127.0.0.1:8001](http://127.0.0.1:8001)Step 3 — Start the FrontendOpen Terminal 3:PowerShellcd apps/web
npm install
npm run dev
Expected: Local: http://localhost:5173/Verify ServicesPowerShellInvoke-RestMethod "http://localhost:3001/health"
Invoke-RestMethod "http://localhost:8001/health"
Then open http://localhost:5173 in your browser.6. Architecture Deep DiveAPI Server (apps/api)Built with Fastify v4 + TypeScript for high performance and plugin-based routing.JWT Authentication with bcrypt (12 rounds), email verification, and password reset flows.Zod schemas validate all request payloads before database operations.Public vs. Org-Scoped Jobs: Recruiters only see jobs in their Organization, while candidates can browse all OPEN jobs via /jobs/public.AI Services Layer (apps/ai)Decoupled Python FastAPI microservice (interactive docs at http://localhost:8001/docs).Concurrent Resume Pipeline: Extracts text (pdfplumber/docx2txt), then runs LLM extraction and embedding generation concurrently using asyncio.gather.Hybrid Scoring Engine:PlaintextOverall Score = (0.55 x Semantic Score) + (0.45 x Skill Coverage)
Streaming Interviews: Uses OpenAI streaming via SSE to the Node API, forwarded to the browser over WebSockets.Two-Pass JD Bias Scanner: Fast regex pass + deep LLM rewrite.EEOC 4/5ths Rule: Flags groups whose pass rate falls below 80% of the highest-performing group.Redis Caching: Caches embeddings (24h TTL) and LLM evaluations/analyses (1h TTL) using SHA-256 keys.Database, Queues & EmailPostgreSQL + Prisma ORM: Multi-tenant Organization model, Application state machine, AIEvaluation table (stores scores + reasoning), and a normalized Skill graph.BullMQ Worker (workers/resumeWorker.ts): Handles the 9-step resume processing pipeline asynchronously with 3 retry attempts and exponential backoff (5s, 10s, 20s).Email (Nodemailer): Uses Gmail SMTP in production and falls back to Ethereal in development.Security: Parameterized Prisma queries (SQLi prevention), React output escaping (XSS), JWT in Authorization headers, MIME/size validation on uploads, and org-scoped queries.7. Role-Based Access ControlRoleAccessRECRUITERFull access to org's jobs, candidates, interviews, and analyticsHIRING_MANAGERSame as RECRUITERADMINSame as RECRUITER + organization settingsCANDIDATEOwn applications, public jobs, own profile, and own interviews8. API ReferenceBase URL: http://localhost:3001/api/v1Auth Header: Authorization: Bearer <jwt_token>AuthPlaintextPOST /auth/register              Create account
POST /auth/login                 Login
GET  /auth/me                    Get current user
POST /auth/verify-email          Verify email with token
POST /auth/resend-verification   Resend verification email
POST /auth/forgot-password       Request password reset
POST /auth/reset-password        Reset password with token
JobsPlaintextGET    /jobs                     List org's jobs (recruiter)
GET    /jobs/public              List all open jobs (candidate)
POST   /jobs                     Create job
GET    /jobs/:id                 Get job detail
PATCH  /jobs/:id                 Update job
DELETE /jobs/:id                 Close job (soft delete)
POST   /jobs/analyze-jd          AI bias + effectiveness analysis
GET    /jobs/:id/candidates      Ranked candidates for job
POST   /jobs/:id/shortlist       Bulk shortlist candidates
GET    /jobs/:id/bias-report     Fairness report for job
ApplicationsPlaintextPOST  /applications              Submit application (multipart)
GET   /applications/my           Candidate's own applications
GET   /applications/:id          Get application detail
PATCH /applications/:id/status   Update status
GET   /applications/:id/evaluation  AI evaluation breakdown
POST  /applications/:id/feedback Generate rejection feedback
Candidates, Interviews & AnalyticsPlaintextGET  /candidates                 List pipeline candidates (recruiter)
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
9. Test CredentialsAfter running npm run db:seed:RoleEmailPasswordNotesRecruiterrecruiter@acme.compassword123Acme Corp org, 5 seeded jobsRecruiterrecruiter2@acme.compassword123Acme Corp orgCandidatecandidate1@example.compassword123Alex Rivera, 5 yrs expCandidatecandidate2@example.compassword123Jordan Kim, 4 yrs expCandidatecandidate3@example.compassword123Taylor Morgan, 6 yrs exp10. Environment VariablesCreate apps/api/.env:Code snippet# -- Core ----------------------------------------------------------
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
Built with React 18, Node.js 20, Python 3.11, GPT-4o, Pinecone, PostgreSQL, and RedisHireIQ — 2026
### How to update it on GitHub
1. Replace the contents of your local `README.md` with the markdown above and save it as **UTF-8**.
2. Run these commands in your `hireiq` folder:
   ```bash
   git add README.md
   git commit -m "Clean up README formatting and encoding"
   git push
