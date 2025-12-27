# Intent | A Browser-Only AI Expense Tracker

<p align="center">
  <img src="public/intent.png" alt="Intent – Browser AI Expense Tracker" width="680" />
</p>

> **What really happens when AI has no backend to depend on?**

[![Browser AI](https://img.shields.io/badge/AI-Runs%20in%20Browser-green)](https://github.com/codermoderSD/intent)
[![No Backend](https://img.shields.io/badge/Backend-None-blue)](https://github.com/codermoderSD/intent)
[![Privacy First](https://img.shields.io/badge/Data-Local%20Only-orange)](https://github.com/codermoderSD/intent)
[![GitHub Stars](https://img.shields.io/github/stars/codermoderSD/intent?style=social)](https://github.com/codermoderSD/intent)

**Intent** is a small and honest experiment.
An expense tracker powered by AI that runs **entirely inside your browser**.

No server.
No cloud.
No API keys.
No data leaving your device.

If this project feels useful or thought-provoking, consider giving it a star ⭐. It genuinely helps.

---

## Why This Exists

This did not start as “let’s build an expense tracker.”

It started with a question that kept bothering me:

> **If you remove the backend completely, what actually breaks? And what becomes clearer?**

Most AI systems hide a lot behind servers.
Retries.
Post-processing.
Silent fixes.
Guardrails you never see.

I wanted to see what happens when none of that exists.

So I built an expense tracker where:

- The model loads locally (around 80 MB, one-time)
- All inference happens in the browser
- Failures are visible
- Parsing is explicit
- The UI is the system

You type:

```
Spent 1k on charger
```

And everything that follows is exposed. The good parts, the slow parts, and the messy parts.

---

## What I Learned Along the Way

Building this changed how I think about local AI.

### 1. Visibility builds trust

When users can see the model loading, hesitating, failing, and recovering, trust goes up.

Even when it is slow.
Especially when it fails honestly.

Invisible magic looks impressive.
Visible reasoning feels reliable.

---

### 2. Small models force better engineering

This project uses **FLAN-T5-small**.
It is capable, but limited.

That limitation forced real decisions:

- Tight and constrained prompts
- Deterministic outputs
- Regex fallbacks when the model misses
- Intent detection before execution
- Careful handling of amounts like `1k` or `1.5k`

The AI does not carry the system.
The architecture does.

---

### 3. Without a backend, the frontend stops being decorative

There is no server to clean things up later.

State, parsing, validation, execution, and feedback all live in the UI.
It is not simpler. It is just more honest.

This project is not trying to replace production AI systems.
It exists to understand what becomes possible when you remove abstraction layers.

---

## Features

### Natural Language Expense Input

```
"Paid 1.2k for uber using upi"
```

Becomes:

```
{
  action: "add_expense",
  amount: 1200,
  category: "Transport",
  payment: "upi"
}
```

Loose phrasing works. Shortcuts work. Partial inputs work.

---

### Spending Analysis Queries

Ask questions directly:

- How much did I spend on food this week?
- Total UPI spending in the last 5 days
- Show all cash payments

No filters.
No dashboards to configure.

---

### Fully Visible Execution Pipeline

Every input shows its full lifecycle:

1. User input
2. Model initialization
3. Prompt construction
4. LLM inference
5. JSON extraction
6. Fallback parsing if needed
7. Function execution
8. Final result

Nothing is hidden.

---

### Resilient Parsing by Design

The system does not blindly trust the model.

Parsing happens in layers:

- Primary: LLM-generated structured JSON
- Fallback: regex-based extraction
- Heuristics: category and payment inference
- Guards: validation before execution

Failure is expected. The system is built around it.

---

### Thoughtful and Minimal UI

- Split layout with input and execution timeline
- Real-time status indicators
- KPI summary cards
- Dark mode
- Mobile-friendly
- Keyboard shortcuts (`Cmd / Ctrl + Enter`)

The UI exists to explain the system, not to decorate it.

---

## How It Works (High Level)

### 1. Intent Classification

Each input is first classified as one of two things:

- An expense command
- An analysis query

This avoids unnecessary prompting and reduces errors.

---

### 2. Constrained Prompting

For expense inputs, the model receives a strict instruction:

```ts
Parse the expense into JSON with:
action, amount, category, payment, note

Allowed categories:
Food, Transport, Rent, Shopping,
Entertainment, Health, Utilities,
Education, Other
```

The goal is consistency, not creativity.

---

### 3. Fallback Parsing

If the model output is incomplete or invalid:

- Numeric extraction handles multipliers like `k`
- Keyword mapping infers categories
- Payment methods are resolved heuristically

The system degrades gracefully.

---

### 4. Local Execution

Actions are routed to local functions:

- Expenses are stored in `localStorage`
- Analysis runs on in-memory data
- No network calls after the initial model download

---

## Tech Stack

| Layer     | Choice                         |
| --------- | ------------------------------ |
| Framework | Next.js 15 (App Router)        |
| UI        | React 19 + TypeScript          |
| Styling   | Tailwind CSS v4                |
| Model     | FLAN-T5-small                  |
| Inference | Transformers.js (ONNX Runtime) |
| Storage   | localStorage                   |
| Runtime   | Browser only                   |

---

## Getting Started

```bash
git clone https://github.com/codermoderSD/intent.git
cd intent

npm install
npm run dev
```

Open `http://localhost:3000`

First load downloads the model (around 80 MB).
After that, the app works offline.

---

## What This Project Is and Isn’t

**This is:**

- An educational experiment
- A reference for browser-only AI
- A study in transparent AI UX

**This is not:**

- A production finance app
- Optimized for large datasets
- A replacement for backend AI systems

---

## Ideas Worth Exploring

- Better prompts or fine-tuned models
- WebGPU acceleration
- Budgeting and recurring expenses
- Data export and import
- PWA support
- Multi-language input

Contributions are welcome. Curiosity matters more than polish.

---

## Acknowledgments

- Transformers.js for making browser inference practical
- FLAN-T5 for a compact and usable model
- Next.js for a solid foundation
- Tailwind CSS for fast and expressive styling

---

**Built to make AI visible.**
Because systems are easier to trust when you can see them work and fail.
