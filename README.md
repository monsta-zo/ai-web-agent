# ai-web-agent

A lightweight AI agent that autonomously navigates the web, extracts data, and generates structured reports — built on Puppeteer and Claude.

---

## What it does

Give it a natural language goal. It figures out where to go, what to click, and what to extract.

```bash
node agent-deep.js
# → visits GitHub Trending
# → reads each repo's README
# → outputs a structured market analysis report
```

Sample output: [`trending-analysis-2026-05-29.md`](./trending-analysis-2026-05-29.md)

---

## How it works

```
Goal (natural language)
  ↓
AI decides next action (navigate / extract / done)
  ↓
Puppeteer executes
  ↓
State updates → repeat
```

No hardcoded selectors. The agent reads the DOM and decides what to do at each step.

---

## Scripts

| File | Description |
|---|---|
| `agent-deep.js` | Full analysis agent — GitHub Trending → per-repo deep analysis → MD report |
| `agent.js` | Minimal agent loop — natural language goal → autonomous execution |
| `ig-v3.js` | Hybrid Vision+DOM automation with caching (43% token reduction on repeat runs) |
| `ig-vision.js` | Vision-only approach — screenshot → Claude coordinates → click |
| `ig-dom.js` | DOM-only approach — extract interactive elements → Claude selectors |
| `github-trending.js` | Basic Puppeteer scraping |

---

## Vision vs DOM

Tested two approaches for AI-assisted automation:

| | Vision | DOM |
|---|---|---|
| Method | Screenshot → coordinates | DOM tree → selectors |
| Accuracy | Lower (OCR errors on emojis/non-Latin) | Higher |
| Token cost | Lower | Higher |
| Best for | Clicks, form fills (POST) | Data extraction (GET) |

`ig-v3.js` combines both — Vision for actions, DOM for extraction — with caching for repeated runs.

---

## Setup

```bash
npm install
cp .env.example .env
# Add ANTHROPIC_API_KEY
```

```bash
node agent-deep.js
```

---

## Stack

- [Puppeteer](https://pptr.dev/) — browser control
- [Claude API](https://anthropic.com) (`claude-sonnet-4-6`) — reasoning + structured output via Tool Use
