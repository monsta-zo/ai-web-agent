require('dotenv').config();
const puppeteer = require('puppeteer');

async function getInstagramDMs() {
  const browser = await puppeteer.launch({ headless: true, defaultViewport: null });
  const page = await browser.newPage();

  await page.goto('https://www.instagram.com/accounts/login/', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 2000));

  // Inspect interactive elements to find stable selectors
  const elements = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('input, button')).map(el => ({
      tag: el.tagName,
      name: el.name,
      type: el.type,
      role: el.getAttribute('role'),
      ariaLabel: el.getAttribute('aria-label'),
      placeholder: el.placeholder,
      text: el.innerText?.trim().slice(0, 30),
    }));
  });
  console.log('Interactive elements:', JSON.stringify(elements, null, 2));

  await new Promise(r => setTimeout(r, 5000));
  console.log('Post-login state');

  await page.goto('https://www.instagram.com/direct/inbox/', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 3000));
  console.log('DM page loaded');

  // Inspect DM page structure
  const dmStructure = await page.evaluate(() => {
    const roles = ['list', 'listitem', 'link', 'button'];
    return roles.map(role => ({
      role,
      count: document.querySelectorAll(`[role="${role}"]`).length,
      sample: document.querySelector(`[role="${role}"]`)?.innerText?.trim().slice(0, 50),
    }));
  });
  console.log('DM page structure:', JSON.stringify(dmStructure, null, 2));

  await browser.close();
}

getInstagramDMs().catch(console.error);
