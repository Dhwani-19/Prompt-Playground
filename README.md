# LLM Prompt Evaluation Playground

A small web tool to test multiple prompt variations against the same inputs and evaluate results automatically.

Tech stack:
- React (Vite) frontend
- Node.js (Express) backend calling OpenAI
- Supabase database for logging
- Python FastAPI eval service with basic metrics and room for TruLens + LangChain integration

## Setup

### Prerequisites
- Node.js 18+
- Python 3.9+
- Supabase project (URL + service role key)
- OpenAI API key

### Env variables
Create `backend/.env` from the example:

```
PORT=4000
OPENAI_API_KEY=sk-...
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
EVAL_SERVICE_URL=http://127.0.0.1:8000
```

Apply Supabase schema:

```
psql "$SUPABASE_DB_URL" -f supabase/schema.sql
```

Or run in the Supabase SQL editor using the contents of `supabase/schema.sql`.

## Install & Run

### Eval service (Python)
```
cd eval_service
python3 -m venv .venv
source .venv/bin/activate or source ../.venv-eval/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

### Backend (Node)
```
cd backend
npm i
cp .env.example .env  # then fill values
npm run dev
```

### Frontend (Vite React)
```
cd frontend
npm i
npm run dev
```

Open the frontend URL printed by Vite (usually http://localhost:5173) and run an evaluation.

## Features
- Side-by-side comparison of prompt outputs
- Automated metrics: response length, pairwise cosine consistency, BLEU/cosine-to-truth (if ground truth provided)
- Export results as CSV/JSON

## TruLens + LangChain (Next)
- The Python eval service is ready to integrate TruLens feedback and LangChain instrumentation. Add TruLens evaluations in `eval_service/main.py` (e.g., `Feedback` functions) or migrate evaluation to a LangChain/TruLens pipeline.

## Notes
- Prompt templates use `{{input}}` placeholder.
- Adjust the backend model/temperature as needed in the frontend or backend.

### Sample API Usage

#### Evaluate prompts over inputs

Request (backend at `http://localhost:4000`):

```bash
curl -X POST http://localhost:4000/api/eval \
  -H 'Content-Type: application/json' \
  -d '{
    "inputs": [
      "The quick brown fox jumps over the lazy dog.",
      "Hello world!"
    ],
    "prompts": [
      { "name": "Concise", "template": "Summarize in one sentence: {{input}}" },
      { "name": "Bullets", "template": "Summarize as 3 concise bullets: {{input}}" }
    ],
    "model": "gpt-4o-mini",
    "temperature": 0.2,
    "maxTokens": 200,
    "groundTruths": [null, "Hola mundo!"]
  }'
```

Example response (shape shown; values will vary):

```json
{
  "runId": "b9f7c5a4-2b5a-4a9d-9f49-4b3f4a8d2f0c",
  "model": "gpt-4o-mini",
  "temperature": 0.2,
  "inputs": [
    "The quick brown fox jumps over the lazy dog.",
    "Hello world!"
  ],
  "prompts": [
    { "name": "Concise", "template": "Summarize in one sentence: {{input}}" },
    { "name": "Bullets", "template": "Summarize as 3 concise bullets: {{input}}" }
  ],
  "outputs": [
    [
      "A brief summary of a quick fox jumping over a lazy dog.",
      "- A quick fox jumps a lazy dog.\n- Classic pangram sentence.\n- Short action scene."
    ],
    [
      "A short Spanish greeting translation of 'Hello world!'.",
      "- Hola mundo.\n- Saludo básico.\n- Frase común."
    ]
  ],
  "metrics": [
    [
      {
        "response_length": 58,
        "pairwise_cosine_consistency": 0.72,
        "bleu_to_truth": null,
        "cosine_to_truth": null
      },
      {
        "response_length": 86,
        "pairwise_cosine_consistency": 0.72,
        "bleu_to_truth": null,
        "cosine_to_truth": null
      }
    ],
    [
      {
        "response_length": 60,
        "pairwise_cosine_consistency": 0.69,
        "bleu_to_truth": 10.2,
        "cosine_to_truth": 0.80
      },
      {
        "response_length": 50,
        "pairwise_cosine_consistency": 0.69,
        "bleu_to_truth": 25.4,
        "cosine_to_truth": 0.87
      }
    ]
  ]
}
```

#### Export results

Use the `runId` from the response above:

```bash
curl "http://localhost:4000/api/export/json?runId=RUN_ID_HERE"
```

```bash
curl -L "http://localhost:4000/api/export/csv?runId=RUN_ID_HERE" -o run.csv
```

```bash
curl -X POST http://localhost:4000/api/eval \
  -H 'Content-Type: application/json' \
  -d '{
    "inputs": [
      "My package arrived damaged. Order #12345. Need replacement before Friday.",
      "I was charged twice for my subscription this month. Please fix.",
      "The app keeps logging me out on iOS 17.4. Happens after 2-3 minutes."
    ],
    "prompts": [
      {
        "name": "Empathetic Steps",
        "template": "Write a concise, empathetic reply with apology, next steps, and timeline. Ask clarifying questions only if necessary. Keep under 120 words.\n\nTicket: {{input}}"
      },
      {
        "name": "Bullet Macro",
        "template": "Reply as 3-5 bullets: apology, action, timeline, next steps. Add order/account placeholders if missing. Keep it professional.\n\nTicket: {{input}}"
      },
      {
        "name": "Policy-aware",
        "template": "Reply in 4 sentences. Follow refund/replacement policy: replacements within 30 days, refunds processed in 5-7 business days, subscription credits within 24 hours. Include specific steps and reassurance.\n\nTicket: {{input}}"
      }
    ],
    "model": "gpt-4o",
    "temperature": 0.2,
    "maxTokens": 220,
    "groundTruths": [
      "Hi there—sorry your order arrived damaged. I’ve arranged a replacement to ship today with expedited delivery so it arrives before Friday. Please reply with a photo of the damage and confirm the shipping address on file. We’ll email tracking within a few hours; if delivery timing slips, we’ll issue a refund.",
      "Sorry about the duplicate charge. I’ve reversed the second transaction and issued a credit to your original payment method; you’ll see it within 5–7 business days. Your subscription remains active. If you don’t see the credit by next week, reply here and we’ll escalate.",
      "Sorry for the trouble on iOS 17.4. Please try logging out/in and reinstalling; if the issue persists, we can add your device to a test build. We’re tracking a known session timeout bug and will roll out a fix within 48 hours. Meanwhile, enable Background App Refresh to reduce auto-logouts."
    ]
  }'
```

```bash
curl -X POST http://localhost:4000/api/eval \
  -H 'Content-Type: application/json' \
  -d '{
    "inputs": [
      "Show top 5 products by total sales in 2024. Tables: orders(order_id, created_at, product_id, amount numeric), products(product_id, name).",
      "Monthly active users per month in 2023. Tables: events(user_id, event_name, occurred_at timestamptz). MAU = distinct users with any event in month."
    ],
    "prompts": [
      {
        "name": "Postgres SQL only",
        "template": "Produce valid Postgres SQL only, no explanations, no comments. {{input}}"
      },
      {
        "name": "Reason then SQL (final only)",
        "template": "Think step-by-step internally, then output ONLY the final Postgres SQL, no comments or prose. {{input}}"
      },
      {
        "name": "CTE + readable",
        "template": "Return clean Postgres SQL using CTEs where helpful. No comments or prose. {{input}}"
      }
    ],
    "model": "gpt-4o",
    "temperature": 0.2,
    "maxTokens": 300,
    "groundTruths": [
      "SELECT p.name, SUM(o.amount) AS total_sales\nFROM orders o\nJOIN products p ON p.product_id = o.product_id\nWHERE o.created_at >= \'2024-01-01\' AND o.created_at < \'2025-01-01\'\nGROUP BY p.name\nORDER BY total_sales DESC\nLIMIT 5;",
      "WITH months AS (\n  SELECT generate_series(date \'2023-01-01\', date \'2023-12-01\', interval \'1 month\') AS month_start\n),\nactivity AS (\n  SELECT date_trunc(\'month\', occurred_at) AS month_start, COUNT(DISTINCT user_id) AS mau\n  FROM events\n  WHERE occurred_at >= \'2023-01-01\' AND occurred_at < \'2024-01-01\'\n  GROUP BY 1\n)\nSELECT m.month_start::date, COALESCE(a.mau, 0) AS mau\nFROM months m\nLEFT JOIN activity a USING (month_start)\nORDER BY m.month_start;"
    ]
  }'
```