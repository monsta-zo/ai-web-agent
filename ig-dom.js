require('dotenv').config();
const puppeteer = require('puppeteer');
const Anthropic = require('@anthropic-ai/sdk');

const claude = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

let totalInputTokens = 0;
let totalOutputTokens = 0;
let apiCallCount = 0;

async function askClaude(domText, question) {
  const response = await claude.messages.create({
    model: 'claude-opus-4-7',
    max_tokens: 1024,
    messages: [{
      role: 'user',
      content: `Here is the DOM structure of the webpage:\n\n${domText}\n\n${question}`
    }]
  });
  totalInputTokens += response.usage.input_tokens;
  totalOutputTokens += response.usage.output_tokens;
  apiCallCount++;
  console.log(`  [API #${apiCallCount}] input: ${response.usage.input_tokens}, output: ${response.usage.output_tokens}`);
  return response.content[0].text;
}

const extractInteractiveDOM = () => {
  const elements = document.querySelectorAll('input, button, a, [role="button"], [role="listitem"]');
  return Array.from(elements).slice(0, 100).map(el => ({
    tag: el.tagName,
    type: el.type || null,
    name: el.name || null,
    role: el.getAttribute('role'),
    ariaLabel: el.getAttribute('aria-label'),
    text: el.innerText?.trim().slice(0, 80) || null,
    placeholder: el.placeholder || null,
  }));
};

async function main() {
  const startTime = Date.now();
  const browser = await puppeteer.launch({ headless: true, defaultViewport: { width: 1280, height: 900 } });
  const page = await browser.newPage();

  await page.goto('https://www.instagram.com/accounts/login/', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 2000));

  console.log('Analyzing login DOM...');
  const loginDOM = await page.evaluate(extractInteractiveDOM);
  const loginAnalysis = await askClaude(
    JSON.stringify(loginDOM, null, 2),
    `Find the CSS selectors for the Instagram login form fields.
     Return JSON only:
     {"username_selector": "CSS selector", "password_selector": "CSS selector", "submit_selector": "CSS selector"}`
  );

  const selectors = JSON.parse(loginAnalysis.match(/\{[\s\S]*\}/)[0]);
  console.log('Selectors found:', selectors);

  await page.waitForSelector(selectors.username_selector, { timeout: 5000 });
  await page.type(selectors.username_selector, process.env.IG_USERNAME, { delay: 50 });
  await page.type(selectors.password_selector, process.env.IG_PASSWORD, { delay: 50 });
  await page.click(selectors.submit_selector);
  console.log('Login attempted');
  await new Promise(r => setTimeout(r, 5000));

  await page.goto('https://www.instagram.com/direct/inbox/', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 3000));

  console.log('Checking for popup...');
  const dmDOM = await page.evaluate(extractInteractiveDOM);
  const popupCheck = await askClaude(
    JSON.stringify(dmDOM, null, 2),
    `Is there a popup close button (Not Now, Dismiss, etc.) in this DOM? If yes, return its CSS selector.
     Format: {"popup": true, "close_selector": "CSS selector"} or {"popup": false, "close_selector": null}`
  );
  const popupResult = JSON.parse(popupCheck.match(/\{[\s\S]*\}/)[0]);
  if (popupResult.popup && popupResult.close_selector) {
    console.log('Closing popup...');
    await page.click(popupResult.close_selector).catch(() => console.log('Popup click failed, continuing'));
    await new Promise(r => setTimeout(r, 1000));
  }

  const allChats = [];
  for (let scroll = 0; scroll < 3; scroll++) {
    const chatDOM = await page.evaluate(extractInteractiveDOM);
    const chatAnalysis = await askClaude(
      JSON.stringify(chatDOM, null, 2),
      `Find the Instagram DM chat contact names from this DOM.
       Format: {"chats": ["name1", "name2"]}`
    );
    const result = JSON.parse(chatAnalysis.match(/\{[\s\S]*\}/)[0]);
    allChats.push(...result.chats);
    await page.evaluate(() => document.querySelector('[role="list"]')?.scrollBy(0, 400) || window.scrollBy(0, 400));
    await new Promise(r => setTimeout(r, 1000));
  }

  const uniqueChats = [...new Set(allChats)];
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log('\n=== Recent Chat List ===');
  uniqueChats.forEach((name, i) => console.log(`${i + 1}. ${name}`));
  console.log(`\nTotal time: ${elapsed}s`);
  console.log(`API calls: ${apiCallCount}`);
  console.log(`Total tokens: input ${totalInputTokens} / output ${totalOutputTokens}`);

  await browser.close();
}

main().catch(console.error);
