const puppeteer = require('puppeteer');
const fs = require('fs');

async function getGithubTrending() {
  const browser = await puppeteer.launch({ headless: false });
  const page = await browser.newPage();

  await page.goto('https://github.com/trending', { waitUntil: 'networkidle2' });

  const repos = await page.evaluate(() => {
    const items = document.querySelectorAll('article.Box-row');
    return Array.from(items).slice(0, 5).map(item => {
      const title = item.querySelector('h2 a').textContent.trim().replace(/\s+/g, ' ');
      const desc = item.querySelector('p') ? item.querySelector('p').textContent.trim() : 'No description';
      const stars = item.querySelector('[href$="/stargazers"]') ? item.querySelector('[href$="/stargazers"]').textContent.trim() : '?';
      return { title, desc, stars };
    });
  });

  const today = new Date().toISOString().split('T')[0];
  const md = `# GitHub Trending - ${today}\n\n` +
    repos.map((r, i) =>
      `## ${i + 1}. ${r.title}\n- ⭐ ${r.stars}\n- ${r.desc}\n`
    ).join('\n');

  fs.writeFileSync('trending.md', md);
  console.log(md);

  await browser.close();
}

getGithubTrending().catch(console.error);
