import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import axios from 'axios';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

const BASE_URL = 'https://vision.hmwsinc.com:4200';
const HARDCODED_USER = 'hanz';
const HARDCODED_PASS = '123456789';

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: {
    Accept: 'application/json, text/plain, */*',
    'X-Requested-With': 'XMLHttpRequest',
  },
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

function extractCookieHeader(headers) {
  const rawCookies = headers?.['set-cookie'];
  if (!Array.isArray(rawCookies) || rawCookies.length === 0) {
    return '';
  }
  return rawCookies
    .map((cookie) => cookie.split(';')[0]?.trim())
    .filter(Boolean)
    .join('; ');
}

app.post('/api/trigger-login', async (req, res) => {
  const user = HARDCODED_USER;
  const pass = HARDCODED_PASS;
  const timestamp = new Date().toISOString();

  let apiLog = null;
  let htmlLog = null;
  let cookieHeader = '';

  // 1. Login API request
  try {
    const loginRes = await api.get('/api/login', {
      params: {
        user,
        pass,
        _t: Date.now(),
      },
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
      },
    });

    cookieHeader = extractCookieHeader(loginRes.headers);

    apiLog = {
      ok: true,
      timestamp: new Date().toISOString(),
      status: loginRes.status,
      statusText: loginRes.statusText,
      headers: loginRes.headers,
      cookies: loginRes.headers?.['set-cookie'] || [],
      data: loginRes.data,
    };
  } catch (err) {
    cookieHeader = extractCookieHeader(err.response?.headers);

    apiLog = {
      ok: false,
      timestamp: new Date().toISOString(),
      status: err.response?.status || 500,
      statusText: err.response?.statusText || null,
      headers: err.response?.headers || null,
      cookies: err.response?.headers?.['set-cookie'] || [],
      data: err.response?.data || null,
      error: err.message || 'Login API request failed',
    };
  }

  // 2. Kunin ang full HTML mula sa '/'
  try {
    const htmlRes = await api.get('/', {
      params: {
        _t: Date.now(),
      },
      responseType: 'text',
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      },
    });

    const fullHtml = typeof htmlRes.data === 'string'
      ? htmlRes.data
      : JSON.stringify(htmlRes.data, null, 2);

    htmlLog = {
      ok: true,
      timestamp: new Date().toISOString(),
      status: htmlRes.status,
      statusText: htmlRes.statusText,
      headers: htmlRes.headers,
      length: fullHtml.length,
      html: fullHtml,
    };
  } catch (err) {
    const errHtml = typeof err.response?.data === 'string'
      ? err.response.data
      : err.response?.data
        ? JSON.stringify(err.response.data, null, 2)
        : '';

    htmlLog = {
      ok: false,
      timestamp: new Date().toISOString(),
      status: err.response?.status || 500,
      statusText: err.response?.statusText || null,
      headers: err.response?.headers || null,
      length: errHtml.length,
      html: errHtml,
      error: err.message || 'HTML request failed',
    };
  }

  return res.json({
    timestamp,
    apiLog,
    htmlLog,
  });
});

app.listen(PORT, () => {
  console.log('Server running on port ' + PORT);
});
