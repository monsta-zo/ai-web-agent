# browser-agent-lab

A small experiment exploring browser automation, AI agent loops, and reliable web data extraction using Puppeteer and Claude.

This is not a production-ready agent.
It is a learning project to understand what breaks when an AI agent tries to use a real browser.

---

## What I built

I tested a few browser automation patterns:

* Capturing webpages with Puppeteer
* Scraping GitHub Trending repositories
* Comparing Vision-based and DOM-based extraction
* Testing a hybrid Vision + DOM approach with caching
* Building a small agent loop where Claude decides the next browser action

Example:

```bash
node agent-deep.js
# → visits GitHub Trending
# → reads top repositories
# → generates a structured analysis report
```

Sample output: [`trending-analysis-2026-05-29.md`](./trending-analysis-2026-05-29.md)

---

## How the agent loop works

```txt
Goal (natural language)
  ↓
Claude decides the next action
  ↓
Puppeteer executes the action
  ↓
The result is sent back to Claude
  ↓
Repeat until done
```

Current supported actions are limited and experimental.

---

## Scripts

| File                   | Description                                                                         |
| ---------------------- | ----------------------------------------------------------------------------------- |
| `agent-deep.js`        | GitHub Trending analysis agent — extracts top repos and generates a markdown report |
| `agent.js`             | Minimal agent loop — natural language goal → action → browser execution             |
| `github-trending.js`   | Basic Puppeteer scraper for GitHub Trending                                         |
| `vision-demo.js`       | Vision-based experiment — screenshot → Claude analyzes visible UI                   |
| `dom-demo.js`          | DOM-based experiment — page structure → Claude analyzes elements                    |
| `hybrid-cache-demo.js` | Hybrid Vision + DOM experiment with simple caching                                  |

> Note: I also tested these ideas on a logged-in dynamic web app locally, but that code and data are not included for privacy reasons.

---

## Vision vs DOM

I compared two approaches for AI-assisted browser automation:

|          | Vision                                             | DOM                                        |
| -------- | -------------------------------------------------- | ------------------------------------------ |
| Input    | Screenshot                                         | HTML / DOM structure                       |
| Output   | Coordinates or visual interpretation               | Selectors or structured data               |
| Strength | Flexible for visual interaction                    | Better for structured extraction           |
| Weakness | Viewport-dependent, OCR errors, higher uncertainty | Large context, noisy HTML, token cost      |
| Best for | Clicking, visual navigation, form interaction      | Extracting lists, tables, links, page data |

My current hypothesis:

* Use Vision for navigation and visual interaction
* Use DOM for structured data extraction
* Use caching to reduce repeated AI calls and token usage

---

## Key learnings

Browser automation is not just about controlling a browser.

The hard parts are:

* Reliable element detection
* Dynamic DOM changes
* Selector fragility
* Output parsing
* Context growth
* Token cost
* Caching
* Failure recovery
* State management

The main takeaway:

> The real challenge is not clicking.
> The real challenge is reliable execution.

---

## Setup

```bash
npm install
cp .env.example .env
# Add your ANTHROPIC_API_KEY
```

```bash
node agent-deep.js
```

---

## Stack

* Puppeteer — browser control
* Claude API — reasoning and structured output
* Node.js — runtime

---

## Next steps

* Add a clearer action schema
* Add max step limits
* Add retry and failure handling
* Save step-by-step logs
* Test on more public websites
* Reduce token usage with better caching
