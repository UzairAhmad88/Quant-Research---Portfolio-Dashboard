# Quant Research Dashboard with AI Analyst

A web app that calculates investment risk from real daily market prices and uses **Google Gemini** to explain the results in plain language. For education only, not investment advice.

**Live app:** https://quant-research-portfolio-dashboard.vercel.app/

![Dashboard](docs/submission/screenshots/dashboard.png)

## AI features

| Feature | What it does |
| :--- | :--- |
| Research report | Explains the trend, risk and market comparison for one symbol |
| Portfolio review | Compares each holding's weight with its share of the risk |
| Strategy builder | Turns a moving average idea in plain English into a backtest and explains it |
| Follow-up questions | Answers from the same calculated figures |

Code calculates every figure. Gemini explains them. The server then checks that each number in the answer exists in the data.

## How it works

```text
browser -> /api/ai -> check input -> Yahoo Finance prices -> calculate figures
        -> Gemini (rules + prompt + figures, JSON output) -> number check -> browser
```

| Path | Purpose |
| :--- | :--- |
| `api/ai.mjs` | AI endpoint, input checks and request limit |
| `api/_lib/prompts.mjs` | All prompts and response schemas |
| `api/_lib/grounding.mjs` | Number check |
| `api/market.mjs` | Daily prices from Yahoo Finance |
| `frontend/src/lib/quantCore.mjs` | Calculations shared by server and browser |
| `frontend/src/pages/AiAnalystPage.tsx` | AI Analyst page |

If real prices cannot be loaded, the app shows sample data and labels it as simulated.

## Other pages

Dashboard, Market Monitor, Market Data, Returns, Portfolio, Correlation, Volatility, Risk Engine, Feature Explorer, Strategies, Parameter Lab, Backtesting, Monte Carlo, Regime Lab, Research Notes, Glossary and Settings.

## Run locally

```bash
cp .env.example .env.local   # then set GEMINI_API_KEY (free key: https://aistudio.google.com/apikey)
cd frontend
npm install
npm run dev
```

The key stays on the server. Never give it a name that starts with `VITE_`, because those values are sent to the browser.

## Test and build

```bash
cd frontend
npx tsc --noEmit
npm test -- --run
npm run build
```

## Deploy

Vercel builds the frontend and the two functions in `api/` from `vercel.json`. Add `GEMINI_API_KEY` under Settings > Environment Variables, then redeploy.

## Technology

React 19, TypeScript, Vite 6, Tailwind CSS, TanStack Query, Zustand, Vercel Functions (Node.js), Google Gemini, Vitest.

## Optional Python backend

`backend/` holds an earlier FastAPI and PostgreSQL version for local use. The Vercel app does not use it.

```bash
docker compose up --build
curl http://localhost:8000/health
```

### Database backups
```bash
# Automated timestamped backup
./scripts/backup_db.sh

# Database restore
./scripts/restore_db.sh ./backups/quant_backup_quant_dashboard_YYYYMMDD_HHMMSS.sql.gz
```

---

## Documentation

- **Deployment**: [`docs/deployment/`](docs/deployment/architecture.md)
- **Security**: [`docs/security/`](docs/security/security-overview.md)
- **Testing**: [`docs/testing/`](docs/testing/testing-strategy.md)
- **Calculations & Methodology**: [`docs/CALCULATIONS.md`](docs/CALCULATIONS.md)
- **API Contracts**: [`docs/API.md`](docs/API.md)
- **Release Notes**: [`RELEASE_NOTES.md`](RELEASE_NOTES.md)
- **Course submission**: [`docs/submission/`](docs/submission/CHECKLIST.md)
