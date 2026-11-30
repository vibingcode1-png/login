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

app.post('/api/trigger-login', async (req, res) => {
  const user = HARDCODED_USER;
  const pass = HARDCODED_PASS;
  const timestamp = new Date().toISOString();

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

    return res.status(loginRes.status).json({
      ok: true,
      timestamp,
      status: loginRes.status,
      statusText: loginRes.statusText,
      headers: loginRes.headers,
      cookies: loginRes.headers?.['set-cookie'] || [],
      data: loginRes.data,
    });
  } catch (err) {
    const status = err.response?.status || 500;

    return res.status(status).json({
      ok: false,
      timestamp,
      status,
      statusText: err.response?.statusText || null,
      headers: err.response?.headers || null,
      cookies: err.response?.headers?.['set-cookie'] || [],
      data: err.response?.data || null,
      error: err.message || 'Login request failed',
    });
  }
});

app.listen(PORT, () => {
  console.log('Server running on port ' + PORT);
});
