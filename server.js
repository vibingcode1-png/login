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

const CANDIDATE_PATHS = [
  '/api/domain/hmws/employees/hanz',
  '/api/employees/hanz',
  '/api/employee/hanz',
  '/api/user',
  '/api/me',
  '/api/session',
  '/api/domain/hmws',
  '/api/domains',
  '/api/collections',
  '/api/events',
  '/api/shifts',
  '/api/timekeeping',
];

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

function isJsonContentType(headers, data) {
  const ct = String(headers?.['content-type'] || '').toLowerCase();
  if (ct.includes('application/json') || ct.includes('+json')) return true;
  if (typeof data === 'object' && data !== null) return true;
  return false;
}

app.post('/api/trigger-login', async (req, res) => {
  const user = HARDCODED_USER;
  const pass = HARDCODED_PASS;
  const previousUuid = req.body?.previousUuid || null;
  const now = () => new Date().toISOString();

  const receivedLogs = [];
  const pushReceived = (label, payload) => {
    receivedLogs.push({
      time: now(),
      label,
      payload,
    });
  };

  try {
    // 1. Login request para sa fresh UUID at cookies (JSESSIONID + cauth)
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

    const cookieHeader = extractCookieHeader(loginRes.headers);

    pushReceived('LOGIN_RESPONSE', {
      status: loginRes.status,
      statusText: loginRes.statusText,
      extractedCookie: cookieHeader || null,
      data: loginRes.data,
    });

    const loginInfo = loginRes.data?.Login;
    const isSuccess = loginInfo?.result === 'Success';
    const updatedUuid = loginInfo?.uuid || null;

    if (!isSuccess || !updatedUuid) {
      return res.status(401).json({
        loggedIn: false,
        timestamp: now(),
        user,
        previousUuid,
        uuid: updatedUuid,
        jsonEndpoints: [],
        receivedLogs,
      });
    }

    // 2. I-scan ang mga candidate endpoints gamit ang session cookies at UUID
    const jsonEndpoints = [];

    for (const candidatePath of CANDIDATE_PATHS) {
      try {
        const probeRes = await api.get(candidatePath, {
          params: {
            uuid: updatedUuid,
            user,
            _t: Date.now(),
          },
          headers: {
            Accept: 'application/json',
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
            'X-UUID': updatedUuid,
          },
        });

        const contentType = probeRes.headers?.['content-type'] || 'unknown';
        const isJson = isJsonContentType(probeRes.headers, probeRes.data);

        if (isJson) {
          jsonEndpoints.push({
            path: candidatePath,
            status: probeRes.status,
            contentType,
            data: probeRes.data,
          });

          pushReceived('JSON_API_FOUND', {
            path: candidatePath,
            status: probeRes.status,
            contentType,
            data: probeRes.data,
          });
        } else {
          pushReceived('PROBE_NON_JSON', {
            path: candidatePath,
            status: probeRes.status,
            contentType,
            preview: String(probeRes.data || '').slice(0, 140),
          });
        }
      } catch (probeErr) {
        pushReceived('PROBE_ERROR', {
          path: candidatePath,
          status: probeErr.response?.status || null,
          contentType: probeErr.response?.headers?.['content-type'] || null,
          data: probeErr.response?.data || probeErr.message || 'Probe failed',
        });
      }
    }

    return res.json({
      loggedIn: true,
      timestamp: now(),
      user,
      previousUuid,
      uuid: updatedUuid,
      uuidChanged: previousUuid ? previousUuid !== updatedUuid : true,
      cookieUsed: cookieHeader || null,
      jsonEndpoints,
      receivedLogs,
    });
  } catch (err) {
    const errPayload = {
      status: err.response?.status || null,
      statusText: err.response?.statusText || null,
      headers: err.response?.headers || null,
      data: err.response?.data || err.message || 'Request failed',
    };
    pushReceived('LOGIN_ERROR_RESPONSE', errPayload);

    return res.status(500).json({
      loggedIn: false,
      timestamp: now(),
      user,
      previousUuid,
      jsonEndpoints: [],
      receivedLogs,
    });
  }
});

app.listen(PORT, () => {
  console.log('Server running on port ' + PORT);
});
