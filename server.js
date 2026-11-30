import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import axios from 'axios';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

const BASE_URL = 'https://vision.hmwsinc.com:4200';

// Hardcoded credentials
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

app.post('/api/trigger-login', async (req, res) => {
  const user = HARDCODED_USER;
  const pass = HARDCODED_PASS;

  try {
    const loginRes = await api.get('/api/login', {
      params: { user, pass },
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    });

    const loginInfo = loginRes.data?.Login;
    const isSuccess = loginInfo?.result === 'Success';

    if (!isSuccess) {
      return res.status(401).json({
        loggedIn: false,
        timestamp: new Date().toISOString(),
        user,
        loginResponse: loginRes.data,
        employee: null,
      });
    }

    let employeeData = null;
    try {
      const empRes = await api.get(
        `/api/domain/hmws/employees/${encodeURIComponent(user)}`
      );
      employeeData = empRes.data;
    } catch (empErr) {
      employeeData = { error: empErr.message };
    }

    return res.json({
      loggedIn: true,
      timestamp: new Date().toISOString(),
      user,
      uuid: loginInfo.uuid,
      temporaryPassword: loginInfo.temporaryPassword,
      loginResponse: loginRes.data,
      employee: employeeData,
    });
  } catch (err) {
    return res.status(500).json({
      loggedIn: false,
      timestamp: new Date().toISOString(),
      user,
      error: err.response?.data || err.message || 'Request failed',
    });
  }
});

app.listen(PORT, () => {
  console.log('Server running on port ' + PORT);
});
