# Browser Automation — Day 1

> Built in a 5-hour deep work session. Exploring browser automation from raw Puppeteer to AI-powered agents.

---

## What this is

A progression of browser automation experiments — starting from hardcoded selectors, moving through AI-assisted DOM analysis, and ending with a mini AI agent that autonomously navigates the web and generates market intelligence reports.

## Experiments

### 1. `index.js` — Baseline
Basic Puppeteer setup. Launch browser, navigate, screenshot. The "hello world" of browser automation.

### 2. `github-trending.js` — Static Scraping
Scrape GitHub Trending Top 5 with hardcoded selectors. Fast and simple, but breaks when GitHub changes its DOM.

### 3. `instagram-dms.js` → `ig-vision.js` → `ig-dom.js` — The Selector Problem
Trying to automate Instagram DM list extraction. Hit the core bottleneck: **selectors break**. Evolved through three approaches:

| Approach | Method | Accuracy | Tokens |
|---|---|---|---|
| Vision only | Screenshot → Claude coordinates | Lower (OCR errors) | 8,282 |
| DOM only | DOM tree → Claude selectors | Higher | 11,861 |

### 4. `ig-v3.js` — Hybrid + Caching
Combined Vision and DOM based on action type:
- **POST actions** (clicks, form fills) → Vision
- **GET actions** (data extraction) → DOM

Added selector caching. Result: **43% token reduction** on second run.

| Run | API Calls | Cache Hits | Tokens (input) | Time |
|---|---|---|---|---|
| Run 1 | 5 | 0 | 7,471 | 38.0s |
| Run 2 | 3 | 2 | 4,221 | 27.7s |

### 5. `agent.js` — Mini AI Agent
Natural language goal → AI decides the action loop → Puppeteer executes.

```
Goal: "Get Top 5 repos from GitHub Trending"
  ↓
Step 1: AI → navigate to github.com/trending
Step 2: AI → extract_data
Step 3: AI → done
```

Completed in **3 steps, 11.2s, 1,032 input tokens.**

### 6. `agent-deep.js` — Deep Analysis Agent ⭐
The main result. An AI agent that:
1. Autonomously navigates to GitHub Trending
2. Extracts Top 5 repos
3. Visits each repo page, reads README
4. Generates structured market analysis using Claude Tool Use (Structured Output)

Output: [`trending-analysis-2026-05-29.md`](./trending-analysis-2026-05-29.md)

Each repo analyzed across 8 dimensions including a **Market Signal Score**:
- Repeatability
- Workflow impact
- Money flow connection
- Experimentability

---

## Key Learnings

**The selector problem is real.** Hardcoded CSS selectors break whenever a site updates. AI-assisted DOM analysis solves this but adds cost.

**Vision vs DOM tradeoff:**
- Vision: lower token cost, but OCR errors on non-Latin text/emojis
- DOM: higher accuracy, higher token cost on verbose sites

**Caching matters.** Structural selectors (login form, popup buttons) don't change often. Caching them cuts AI calls significantly.

**Agent loops work — with limits.** The ReAct-style loop (observe → think → act) is powerful but accumulates context tokens and can loop if not bounded.

**Structured Output (Tool Use) > prompt-based JSON.** Eliminated all parsing errors once switched from `"return JSON only"` prompts to actual tool schemas.

---

## Stack

- **Puppeteer** — browser control
- **Claude API** (`claude-sonnet-4-6`) — reasoning + structured output
- **Node.js** — runtime

## Setup

```bash
npm install
cp .env.example .env
# Add your ANTHROPIC_API_KEY to .env
```

```bash
node agent-deep.js     # Run the full analysis agent
node agent.js          # Run the mini agent
node github-trending.js # Basic scraping
```

---

*Part of a daily deep work series — exploring one technology per session, from zero to something real.*
