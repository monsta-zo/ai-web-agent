const puppeteer = require('puppeteer');

async function basicAutomation() {
  const browser = await puppeteer.launch();
  const page = await browser.newPage();
  await page.goto('https://example.com');
  await page.screenshot({ path: 'screenshot.png' });
  await browser.close();
  console.log('Done! screenshot.png created');
}

basicAutomation().catch(error => console.error('Error:', error));
