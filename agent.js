require('dotenv').config();
const puppeteer = require('puppeteer');
const Anthropic = require('@anthropic-ai/sdk');

const claude = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

let totalInputTokens = 0;
let totalOutputTokens = 0;
let step = 0;

async function think(context, goal) {
  step++;
  const response = await claude.messages.create({
    model: 'claude-sonnet-4-6',
    max_tokens: 512,
    messages: [{
      role: 'user',
      content: `
Goal: ${goal}

Current state:
${JSON.stringify(context, null, 2)}

Return the next action as JSON. Available actions:
- { "action": "navigate", "url": "..." }
- { "action": "extract_links" }
- { "action": "extract_data", "target": "..." }
- { "action": "done", "result": [...] }

Return JSON only.`
    }]
  });
  totalInputTokens += response.usage.input_tokens;
  totalOutputTokens += response.usage.output_tokens;
  console.log(`\n[Step ${step}] AI decision: ${response.content[0].text.trim()}`);
  return JSON.parse(response.content[0].text.match(/\{[\s\S]*\}/)[0]);
}

async function main() {
  const goal = "Get the Top 5 repositories from GitHub Trending today, any language";
  const startTime = Date.now();

  console.log(`Goal: ${goal}\n`);

  const browser = await puppeteer.launch({ headless: true, defaultViewport: { width: 1280, height: 900 } });
  const page = await browser.newPage();

  let context = { current_url: null, links: null, data: null };
  const MAX_STEPS = 6;

  for (let i = 0; i < MAX_STEPS; i++) {
    const action = await think(context, goal);

    if (action.action === 'navigate') {
      console.log(`  → Navigating to: ${action.url}`);
      await page.goto(action.url, { waitUntil: 'networkidle2' });
      context.current_url = page.url();

    } else if (action.action === 'extract_links') {
      console.log(`  → Extracting link structure...`);
      const links = await page.evaluate(() =>
        Array.from(document.querySelectorAll('a[href]'))
          .map(a => ({ text: a.innerText.trim().slice(0, 40), href: a.href }))
          .filter(l => l.text && l.href.startsWith('http'))
          .slice(0, 50)
      );
      context.links = links;

    } else if (action.action === 'extract_data') {
      console.log(`  → Extracting data: ${action.target}`);
      const dom = await page.evaluate(() =>
        Array.from(document.querySelectorAll('article.Box-row, [data-hpc] article')).slice(0, 5).map(el => ({
          title: el.querySelector('h2, h1')?.innerText?.trim(),
          description: el.querySelector('p')?.innerText?.trim(),
          stars: el.querySelector('[href$="stargazers"]')?.innerText?.trim(),
          language: el.querySelector('[itemprop="programmingLanguage"]')?.innerText?.trim(),
        }))
      );
      context.data = dom;

    } else if (action.action === 'done') {
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      console.log('\n=== Top 5 GitHub Trending ===');
      action.result.forEach((r, i) => console.log(`${i + 1}.`, typeof r === 'object' ? JSON.stringify(r) : r));
      console.log(`\nTotal time: ${elapsed}s`);
      console.log(`Total steps: ${step}`);
      console.log(`Total tokens: input ${totalInputTokens} / output ${totalOutputTokens}`);
      await browser.close();
      return;
    }
  }

  console.log('Max steps exceeded — failed');
  await browser.close();
}

main().catch(console.error);
