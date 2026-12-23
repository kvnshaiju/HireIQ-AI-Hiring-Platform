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
