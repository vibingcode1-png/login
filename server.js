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
    // 1. Login request para makuha ang fresh UUID at session cookie (JSESSIONID)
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
      headers: loginRes.headers,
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
        receivedLogs,
      });
    }

    // 2. Kunin ang employee data gamit ang JSESSIONID cookie at updatedUuid
    let employeeData = null;
    try {
      const empRes = await api.get(
        `/api/domain/hmws/employees/${encodeURIComponent(user)}`,
        {
          params: {
            uuid: updatedUuid,
            _t: Date.now(),
          },
          headers: {
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
            'X-UUID': updatedUuid,
          },
        }
      );

      employeeData = empRes.data;

      pushReceived('EMPLOYEE_RESPONSE', {
        status: empRes.status,
        statusText: empRes.statusText,
        headers: empRes.headers,
        data: empRes.data,
      });
    } catch (empErr) {
      const errPayload = {
        status: empErr.response?.status || null,
        statusText: empErr.response?.statusText || null,
        headers: empErr.response?.headers || null,
        data: empErr.response?.data || empErr.message || 'Employee fetch failed',
      };
      employeeData = { error: errPayload };
      pushReceived('EMPLOYEE_ERROR_RESPONSE', errPayload);
    }

    return res.json({
      loggedIn: true,
      timestamp: now(),
      user,
      previousUuid,
      uuid: updatedUuid,
      uuidChanged: previousUuid ? previousUuid !== updatedUuid : true,
      cookieUsed: cookieHeader || null,
      employee: employeeData,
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
      receivedLogs,
    });
  }
});

app.listen(PORT, () => {
  console.log('Server running on port ' + PORT);
});
