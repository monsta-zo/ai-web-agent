require('dotenv').config();
const puppeteer = require('puppeteer');
const Anthropic = require('@anthropic-ai/sdk');
const fs = require('fs');

const claude = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const CACHE_FILE = 'cache.json';

let totalInputTokens = 0;
let totalOutputTokens = 0;
let apiCallCount = 0;
let cacheHits = 0;

function loadCache() {
  if (fs.existsSync(CACHE_FILE)) return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8'));
  return {};
}
function saveCache(cache) {
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));
}

// Vision — for POST actions (clicks, form fills)
async function askClaudeVision(cacheKey, screenshotPath, question, cache) {
  if (cache[cacheKey]) {
    cacheHits++;
    console.log(`  [CACHE HIT] ${cacheKey}`);
    return cache[cacheKey];
  }
  const imageData = fs.readFileSync(screenshotPath).toString('base64');
  const response = await claude.messages.create({
    model: 'claude-opus-4-7',
    max_tokens: 512,
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/png', data: imageData } },
        { type: 'text', text: question }
      ]
    }]
  });
  totalInputTokens += response.usage.input_tokens;
  totalOutputTokens += response.usage.output_tokens;
  apiCallCount++;
  console.log(`  [API Vision #${apiCallCount}] input: ${response.usage.input_tokens}, output: ${response.usage.output_tokens}`);
  const result = JSON.parse(response.content[0].text.match(/\{[\s\S]*\}/)[0]);
  cache[cacheKey] = result;
  saveCache(cache);
  return result;
}

// DOM — for GET actions (data extraction)
async function askClaudeDOM(cacheKey, domData, question, cache) {
  if (cache[cacheKey]) {
    cacheHits++;
    console.log(`  [CACHE HIT] ${cacheKey}`);
    return cache[cacheKey];
  }
  const response = await claude.messages.create({
    model: 'claude-opus-4-7',
    max_tokens: 512,
    messages: [{
      role: 'user',
      content: `Here is the DOM structure of the webpage:\n\n${JSON.stringify(domData, null, 2)}\n\n${question}`
    }]
  });
  totalInputTokens += response.usage.input_tokens;
  totalOutputTokens += response.usage.output_tokens;
  apiCallCount++;
  console.log(`  [API DOM #${apiCallCount}] input: ${response.usage.input_tokens}, output: ${response.usage.output_tokens}`);
  const result = JSON.parse(response.content[0].text.match(/\{[\s\S]*\}/)[0]);
  cache[cacheKey] = result;
  saveCache(cache);
  return result;
}

function extractInteractiveDOM() {
  const elements = document.querySelectorAll('input, button, [role="button"], [role="listitem"]');
  return Array.from(elements).slice(0, 80).map(el => ({
    tag: el.tagName,
    type: el.type || null,
    name: el.name || null,
    role: el.getAttribute('role'),
    ariaLabel: el.getAttribute('aria-label'),
    text: el.innerText?.trim().slice(0, 60) || null,
  }));
}

async function main() {
  const startTime = Date.now();
  const cache = loadCache();
  const isCached = Object.keys(cache).length > 0;
  console.log(isCached ? '\n[ Run #2 — Using Cache ]\n' : '\n[ Run #1 — No Cache ]\n');

  const browser = await puppeteer.launch({ headless: true, defaultViewport: { width: 1280, height: 900 } });
  const page = await browser.newPage();

  // LOGIN (POST: Vision)
  await page.goto('https://www.instagram.com/accounts/login/', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 2000));
  await page.screenshot({ path: 'v3-login.png' });

  console.log('[POST] Analyzing login form coordinates (Vision)...');
  const loginCoords = await askClaudeVision(
    'ig_login_form',
    'v3-login.png',
    `Return the center coordinates of each element in this Instagram login form as JSON.
     {"username": {"x": number, "y": number}, "password": {"x": number, "y": number}, "submit": {"x": number, "y": number}}`,
    cache
  );

  await page.mouse.click(loginCoords.username.x, loginCoords.username.y);
  await page.keyboard.type(process.env.IG_USERNAME, { delay: 40 });
  await page.mouse.click(loginCoords.password.x, loginCoords.password.y);
  await page.keyboard.type(process.env.IG_PASSWORD, { delay: 40 });
  await page.mouse.click(loginCoords.submit.x, loginCoords.submit.y);
  console.log('  Login submitted');
  await new Promise(r => setTimeout(r, 5000));

  // DM PAGE
  await page.goto('https://www.instagram.com/direct/inbox/', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 3000));
  await page.screenshot({ path: 'v3-dm.png' });

  // Dismiss popup (POST: Vision)
  console.log('[POST] Checking for popup (Vision)...');
  const popupCoords = await askClaudeVision(
    'ig_dm_popup',
    'v3-dm.png',
    `Is there a popup in this screenshot? Return the close/Not Now button coordinates.
     {"popup": true/false, "close": {"x": number, "y": number} or null}`,
    cache
  );
  if (popupCoords.popup && popupCoords.close) {
    await page.mouse.click(popupCoords.close.x, popupCoords.close.y);
    await new Promise(r => setTimeout(r, 1000));
  }

  // Collect chat list (GET: DOM)
  console.log('[GET] Extracting chat list from DOM...');
  const allChats = [];
  for (let scroll = 0; scroll < 3; scroll++) {
    const domData = await page.evaluate(extractInteractiveDOM);
    const response = await claude.messages.create({
      model: 'claude-opus-4-7',
      max_tokens: 512,
      messages: [{
        role: 'user',
        content: `DOM:\n${JSON.stringify(domData, null, 2)}\n\nReturn the DM contact names as JSON: {"chats": ["name1", "name2"]}`
      }]
    });
    totalInputTokens += response.usage.input_tokens;
    totalOutputTokens += response.usage.output_tokens;
    apiCallCount++;
    console.log(`  [API DOM] input: ${response.usage.input_tokens}, output: ${response.usage.output_tokens}`);
    const result = JSON.parse(response.content[0].text.match(/\{[\s\S]*\}/)[0]);
    allChats.push(...result.chats);
    await page.evaluate(() => document.querySelector('[role="list"]')?.scrollBy(0, 400) || window.scrollBy(0, 400));
    await new Promise(r => setTimeout(r, 800));
  }

  const uniqueChats = [...new Set(allChats)];
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

  console.log('\n=== Recent Chat List ===');
  uniqueChats.forEach((name, i) => console.log(`${i + 1}. ${name}`));
  console.log('\n=== Performance Summary ===');
  console.log(`Total time: ${elapsed}s`);
  console.log(`API calls: ${apiCallCount}`);
  console.log(`Cache hits: ${cacheHits}`);
  console.log(`Total tokens: input ${totalInputTokens} / output ${totalOutputTokens}`);

  await browser.close();
}

main().catch(console.error);
