# Run HireIQ

Open **3 terminals** and run one command in each.

---

### Terminal 1 — API
```powershell
cd hireiq/apps/api && npm run dev
```

### Terminal 2 — AI Service
```powershell
cd hireiq/apps/ai && venv\Scripts\activate && python -m uvicorn main:app --reload --port 8001
```

### Terminal 3 — Frontend
```powershell
cd hireiq/apps/web && npm run dev
```

---

Open **http://localhost:5173**

| Role | Email | Password |
|---|---|---|
| Recruiter | recruiter@acme.com | password123 |
| Candidate | candidate1@example.com | password123 |
