import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { chromium } from 'playwright';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

const LOGIN_URL = 'https://vision.hmwsinc.com:4200/#/login';
const HARDCODED_USER = 'hanz';
const HARDCODED_PASS = '123456789';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

let browser = null;
let page = null;

async function ensurePage() {
  if (!browser) {
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors'],
    });
  }
  if (!page || page.isClosed()) {
    const context = await browser.newContext({
      ignoreHTTPSErrors: true,
      viewport: { width: 1280, height: 720 },
    });
    page = await context.newPage();
  }
  return page;
}

// 1. Buksan ang login page at kunin ang unang live preview (nasa login page pa)
app.post('/api/open-login-page', async (req, res) => {
  try {
    const p = await ensurePage();
    await p.goto(LOGIN_URL, { waitUntil: 'networkidle', timeout: 30000 });
    await p.waitForTimeout(1000);

    const shotBase64 = (await p.screenshot({ type: 'jpeg', quality: 75 })).toString('base64');

    return res.json({
      ok: true,
      stage: 'login_page',
      url: p.url(),
      image: `data:image/jpeg;base64,${shotBase64}`,
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err.message || 'Failed to load login page',
    });
  }
});

// 2. I-fill ang hanz + 123456789 at i-click ang Log In sa loob ng webpage
app.post('/api/perform-login', async (req, res) => {
  try {
    const p = await ensurePage();

    if (!p.url().includes('/login')) {
      await p.goto(LOGIN_URL, { waitUntil: 'networkidle', timeout: 30000 });
    }

    // Hanapin ang username at password inputs (karaniwang text/email at password)
    const userInput = p
      .locator('input[type="text"], input[name*="user" i], input[formcontrolname*="user" i]')
      .first();
    const passInput = p.locator('input[type="password"]').first();

    await userInput.waitFor({ state: 'visible', timeout: 10000 });
    await passInput.waitFor({ state: 'visible', timeout: 10000 });

    await userInput.fill(HARDCODED_USER);
    await passInput.fill(HARDCODED_PASS);

    // Screenshot bago/habang mag-submit
    const beforeClickBase64 = (await p.screenshot({ type: 'jpeg', quality: 75 })).toString('base64');

    const submitBtn = p
      .locator('button[type="submit"], button:has-text("Log"), button:has-text("Sign")')
      .first();
    await submitBtn.click();

    // Hintayin ang response / navigation / UI update
    await p.waitForTimeout(2500);

    const afterClickBase64 = (await p.screenshot({ type: 'jpeg', quality: 75 })).toString('base64');

    return res.json({
      ok: true,
      stage: 'after_login',
      url: p.url(),
      beforeImage: `data:image/jpeg;base64,${beforeClickBase64}`,
      image: `data:image/jpeg;base64,${afterClickBase64}`,
    });
  } catch (err) {
    let errorShot = null;
    try {
      if (page && !page.isClosed()) {
        const b64 = (await page.screenshot({ type: 'jpeg', quality: 70 })).toString('base64');
        errorShot = `data:image/jpeg;base64,${b64}`;
      }
    } catch (_) {}

    return res.status(500).json({
      ok: false,
      error: err.message || 'Login automation failed',
      image: errorShot,
    });
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log('Server running on port ' + PORT);
});
