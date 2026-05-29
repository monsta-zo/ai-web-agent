require('dotenv').config();
const puppeteer = require('puppeteer');
const Anthropic = require('@anthropic-ai/sdk');

const claude = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

let totalInputTokens = 0;
let totalOutputTokens = 0;
let apiCallCount = 0;
let step = 0;

async function think(context, goal) {
  step++;
  const response = await claude.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 1024,
    messages: [{
      role: 'user',
      content: `
Goal: ${goal}

Current state:
${JSON.stringify(context, null, 2)}

Return the next action as JSON. Available actions:
- { "action": "navigate", "url": "..." }
- { "action": "extract_trending", "target": "top 5 repo urls and titles" }
- { "action": "extract_readme" }
- { "action": "done", "result": [...] }

Return JSON only.`
    }]
  });
  totalInputTokens += response.usage.input_tokens;
  totalOutputTokens += response.usage.output_tokens;
  console.log(`\n[Step ${step}] AI decision: ${response.content[0].text.trim().slice(0, 100)}...`);
  return JSON.parse(response.content[0].text.match(/\{[\s\S]*\}/)[0]);
}

async function summarizeRepo(repoData) {
  const response = await claude.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 2048,
    tools: [{
      name: 'analyze_repo',
      description: 'Analyze a GitHub repository from a market analyst perspective',
      input_schema: {
        type: 'object',
        required: ['repo_name', 'what_it_does', 'why_trending', 'pain_solved', 'who_uses_it', 'business_implication', 'category', 'market_insight', 'score_total', 'score_repeatability', 'score_workflow_impact', 'score_money_flow', 'score_experimentability', 'score_reason'],
        properties: {
          repo_name: { type: 'string' },
          what_it_does: { type: 'string', description: 'Max 2 sentences' },
          why_trending: { type: 'string', description: 'Max 2 sentences' },
          pain_solved: { type: 'string', description: 'Max 2 sentences' },
          who_uses_it: { type: 'string', description: '1 sentence' },
          business_implication: { type: 'string', description: 'Max 2 sentences' },
          category: { type: 'string', enum: ['AI coding', 'browser automation', 'agent workflow', 'data collection', 'design/taste', 'open-source alternative', 'infra/tooling'] },
          market_insight: { type: 'string', description: '1 sharp sentence' },
          score_total: { type: 'number', description: 'Average of 4 scores, 1-10' },
          score_repeatability: { type: 'number', description: 'How observable/repeatable the signal is, 1-10' },
          score_workflow_impact: { type: 'number', description: 'Potential to change existing workflows, 1-10' },
          score_money_flow: { type: 'number', description: 'Connection to money/business, 1-10' },
          score_experimentability: { type: 'number', description: 'How easily you can experiment with this, 1-10' },
          score_reason: { type: 'string', description: '1 sentence explaining the score' }
        }
      }
    }],
    tool_choice: { type: 'tool', name: 'analyze_repo' },
    messages: [{
      role: 'user',
      content: `You are a sharp market analyst. Analyze this GitHub repository in English.\n\n${JSON.stringify(repoData, null, 2)}`
    }]
  });
  totalInputTokens += response.usage.input_tokens;
  totalOutputTokens += response.usage.output_tokens;
  apiCallCount++;
  return response.content[0].input;
}

async function main() {
  const startTime = Date.now();
  console.log('Starting GitHub Trending Top 5 Analysis\n');

  const browser = await puppeteer.launch({ headless: true, defaultViewport: { width: 1280, height: 900 } });
  const page = await browser.newPage();

  // Phase 1: Get Top 5 list
  let context = { current_url: null, repos: null };
  const MAX_STEPS = 15;

  for (let i = 0; i < MAX_STEPS; i++) {
    const action = await think(context, 'Get the top 5 repository titles and URLs from GitHub Trending');

    if (action.action === 'navigate') {
      await page.goto(action.url, { waitUntil: 'networkidle2' });
      context.current_url = page.url();

    } else if (action.action === 'extract_trending') {
      const repos = await page.evaluate(() =>
        Array.from(document.querySelectorAll('article.Box-row')).slice(0, 5).map(el => ({
          title: el.querySelector('h2 a')?.innerText?.trim().replace(/\s+/g, ' '),
          url: 'https://github.com' + el.querySelector('h2 a')?.getAttribute('href'),
          description: el.querySelector('p')?.innerText?.trim(),
          stars: el.querySelector('[href$="stargazers"]')?.innerText?.trim(),
        }))
      );
      context.repos = repos;
      console.log(`  → Extracted ${repos.length} repos`);

    } else if (action.action === 'done') {
      break;
    }

    if (context.repos) break;
  }

  if (!context.repos) {
    console.log('Failed to extract repo list');
    await browser.close();
    return;
  }

  // Phase 2: Analyze each repo
  const results = [];
  for (const repo of context.repos) {
    console.log(`\nAnalyzing: ${repo.title}`);
    await page.goto(repo.url, { waitUntil: 'networkidle2' });
    await new Promise(r => setTimeout(r, 1000));

    const repoData = await page.evaluate(() => ({
      description: document.querySelector('[data-pjax="#repo-content-pjax-container"] .f4')?.innerText?.trim()
        || document.querySelector('.BorderGrid-cell .f4')?.innerText?.trim(),
      readme: document.querySelector('#readme article')?.innerText?.trim().slice(0, 1500),
      topics: Array.from(document.querySelectorAll('[data-octo-click="topic_click"]')).map(t => t.innerText.trim()),
    }));

    const summary = await summarizeRepo({ ...repo, ...repoData });
    results.push({ title: repo.title, summary });
    console.log(`  → Analysis complete`);
  }

  // Generate MD report
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  const today = new Date().toISOString().split('T')[0];

  const md = `# GitHub Trending Analysis — ${today}

> Generated by AI Agent | ${elapsed}s | ${apiCallCount} API calls | input ${totalInputTokens} / output ${totalOutputTokens} tokens

---

${results.map((r, i) => {
  const s = r.summary;
  return `## ${i + 1}. ${s.repo_name}

**Category:** \`${s.category}\`

### What it does
${s.what_it_does}

### Why it's trending
${s.why_trending}

### Pain / Problem solved
${s.pain_solved}

### Who uses it
${s.who_uses_it}

### Business & workflow implication
${s.business_implication}

### Market insight
> ${s.market_insight}

### Market Signal Score: ${s.score_total} / 10

| Criteria | Score |
|---|---|
| Repeatability | ${s.score_repeatability} / 10 |
| Workflow impact | ${s.score_workflow_impact} / 10 |
| Money flow | ${s.score_money_flow} / 10 |
| Experimentability | ${s.score_experimentability} / 10 |

> ${s.score_reason}

---`;
}).join('\n\n')}
`;

  const filename = `trending-analysis-${today}.md`;
  require('fs').writeFileSync(filename, md);
  console.log(`\nDone: ${filename}`);
  console.log(`Time: ${elapsed}s | Tokens: input ${totalInputTokens} / output ${totalOutputTokens}`);

  await browser.close();
}

main().catch(console.error);
