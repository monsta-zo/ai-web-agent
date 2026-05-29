require('dotenv').config();
const puppeteer = require('puppeteer');
const Anthropic = require('@anthropic-ai/sdk');
const fs = require('fs');

const claude = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

let totalInputTokens = 0;
let totalOutputTokens = 0;
let apiCallCount = 0;

async function askClaude(screenshotPath, question) {
  const imageData = fs.readFileSync(screenshotPath).toString('base64');
  const response = await claude.messages.create({
    model: 'claude-opus-4-7',
    max_tokens: 1024,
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
  console.log(`  [API #${apiCallCount}] input: ${response.usage.input_tokens}, output: ${response.usage.output_tokens}`);
  return response.content[0].text;
}

async function main() {
  const startTime = Date.now();
  const browser = await puppeteer.launch({ headless: true, defaultViewport: { width: 1280, height: 900 } });
  const page = await browser.newPage();

  await page.goto('https://www.instagram.com/accounts/login/', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 2000));
  await page.screenshot({ path: 'vision-1-login.png' });

  console.log('Requesting Claude to analyze login form...');
  const loginAnalysis = await askClaude('vision-1-login.png',
    `Analyze this Instagram login page screenshot.
     Return the center coordinates (x, y) of these elements as JSON:
     - username_input: username/email input field
     - password_input: password input field
     - login_button: login button

     Format: {"username_input": {"x": number, "y": number}, "password_input": {"x": number, "y": number}, "login_button": {"x": number, "y": number}}`
  );

  console.log('Claude response:', loginAnalysis);
  const coords = JSON.parse(loginAnalysis.match(/\{[\s\S]*\}/)[0]);
  console.log('Parsed coordinates:', coords);

  await page.mouse.click(coords.username_input.x, coords.username_input.y);
  await page.keyboard.type(process.env.IG_USERNAME, { delay: 50 });
  await page.mouse.click(coords.password_input.x, coords.password_input.y);
  await page.keyboard.type(process.env.IG_PASSWORD, { delay: 50 });

  await page.screenshot({ path: 'vision-2-filled.png' });
  console.log('Fields filled, clicking login button...');

  await page.mouse.click(coords.login_button.x, coords.login_button.y);
  await new Promise(r => setTimeout(r, 5000));
  await page.screenshot({ path: 'vision-3-after-login.png' });
  console.log('Post-login state saved: vision-3-after-login.png');

  await page.goto('https://www.instagram.com/direct/inbox/', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 3000));
  await page.screenshot({ path: 'vision-4-dm.png' });

  console.log('Checking for popup...');
  const popupCheck = await askClaude('vision-4-dm.png',
    `Is there a popup in this screenshot? If yes, return the coordinates of the close/Not Now button.
     Format: {"popup": true, "close_button": {"x": number, "y": number}} or {"popup": false, "close_button": null}`
  );
  const popupResult = JSON.parse(popupCheck.match(/\{[\s\S]*\}/)[0]);
  if (popupResult.popup && popupResult.close_button) {
    console.log('Closing popup...');
    await page.mouse.click(popupResult.close_button.x, popupResult.close_button.y);
    await new Promise(r => setTimeout(r, 1000));
  }

  const allChats = [];
  for (let scroll = 0; scroll < 3; scroll++) {
    await page.screenshot({ path: `vision-5-dm-scroll${scroll}.png` });
    const dmAnalysis = await askClaude(`vision-5-dm-scroll${scroll}.png`,
      `List the chat contact names from the Messages section of this Instagram DM page as a JSON array.
       Ignore popups and other UI elements, focus only on the chat list.
       Format: {"chats": ["name1", "name2"]}`
    );
    const result = JSON.parse(dmAnalysis.match(/\{[\s\S]*\}/)[0]);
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
