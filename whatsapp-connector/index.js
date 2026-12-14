
// AV StitchFlow - WhatsApp Web Connector
// Baileys v7 (ES Modules)
// Django owns all business logic and data.


import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({
  path: path.resolve(__dirname, '../.env')
});

import fs from 'node:fs';
import express from 'express';
import pino from 'pino';

import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason
} from '@whiskeysockets/baileys';

const AUTH_DIR = process.env.AUTH_DIR || './auth';
const API_KEY = process.env.CONNECTOR_API_KEY;

const INCOMING_URL =
  process.env.DJANGO_INCOMING_URL ||
  'http://localhost:8000/api/whatsapp/incoming/';

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '127.0.0.1';

if (!API_KEY) {
  console.error('CONNECTOR_API_KEY is required');
  process.exit(1);
}

let sock = null;
let stopping = false;
let starting = false;

let state = {
  status: 'disconnected',
  qr: null,
  phone: null
};

const sentIds = new Set();

function normalizePhone(value) {
  return String(value || '').replace(/\D/g, '');
}

async function start() {
  if (starting || (sock && state.status !== 'disconnected')) {
    return state;
  }

  starting = true;

  try {
    const { state: auth, saveCreds } =
      await useMultiFileAuthState(AUTH_DIR);

    sock = makeWASocket({
      auth,
      logger: pino({ level: 'silent' }),
      printQRInTerminal: false,
      browser: ['AV StitchFlow', 'Chrome', '1.0']
    });

    state = {
      status: 'connecting',
      qr: null,
      phone: null
    };

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', ({
      connection,
      lastDisconnect,
      qr
    }) => {
      if (qr) {
        state = {
          status: 'qr',
          qr,
          phone: null
        };

        console.log('WhatsApp QR generated');
      }

      if (connection === 'open') {
        const userId = sock?.user?.id || '';

        const phone = userId
          .split(':')[0]
          .split('@')[0];

        state = {
          status: 'connected',
          qr: null,
          phone
        };

        console.log('WhatsApp connected:', phone);
      }

      if (connection === 'close') {
        const code =
          lastDisconnect?.error?.output?.statusCode;

        state = {
          status: 'disconnected',
          qr: null,
          phone: null
        };

        sock = null;

        console.log('WhatsApp connection closed. Code:', code);

        if (code === DisconnectReason.loggedOut) {
          console.error(
            'WhatsApp session logged out. Existing auth files have been preserved.'
          );
        } else if (code === DisconnectReason.badSession) {
          state = {
            status: 'disconnected',
            qr: null,
            phone: null,
            error: 'badSession'
          };
          console.error(
            'WhatsApp badSession (500). Stopped auto-reconnect; existing auth files have been preserved.'
          );
        } else if (!stopping) {
          state.status = 'connecting';

          setTimeout(() => {
            start().catch(error => {
              console.error('Reconnect error:', error.message);
            });
          }, 3000);
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;

      for (const m of messages) {
        try {
          const jid = m.key.remoteJid || '';

          if (
            !jid.endsWith('@s.whatsapp.net') &&
            !jid.endsWith('@lid')
          ) {
            continue;
          }

          if (m.key.fromMe && sentIds.has(m.key.id)) {
            continue;
          }

          const messageText =
            m.message?.conversation ||
            m.message?.extendedTextMessage?.text;

          if (!messageText) continue;

          const pn = jid.endsWith('@lid')
            ? (m.key.remoteJidAlt || m.key.senderPn)
            : jid;

          if (!pn) {
            console.warn('Could not resolve phone number for LID');
            continue;
          }

          const response = await fetch(INCOMING_URL, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': API_KEY
            },
            body: JSON.stringify({
              from: pn.split('@')[0].split(':')[0],
              text: messageText,
              id: m.key.id,
              from_me: !!m.key.fromMe
            })
          });

          if (!response.ok) {
            console.error(
              'Django incoming webhook failed:',
              response.status,
              await response.text()
            );
          }
        } catch (error) {
          console.error('Incoming message error:', error.message);
        }
      }
    });

    return state;

  } catch (error) {
    sock = null;
    state.status = 'disconnected';

    console.error('WhatsApp startup error:', error);
    throw error;

  } finally {
    starting = false;
  }
}

const app = express();

app.use(express.json({ limit: '1mb' }));

// API key authentication
app.use((req, res, next) => {
  if (req.headers['x-api-key'] !== API_KEY) {
    return res.status(403).json({
      error: 'Forbidden'
    });
  }

  next();
});

// Connector status
app.get('/status', (req, res) => {
  res.json(state);
});

// Connect WhatsApp
app.post('/connect', async (req, res) => {
  try {
    stopping = false;

    if (req.body?.force && sock) {
      stopping = true;

      try {
        sock.end(undefined);
      } catch (error) {
        console.error('Socket close error:', error.message);
      }

      sock = null;
      stopping = false;

      state = {
        status: 'disconnected',
        qr: null,
        phone: null
      };
    }

    await start();

    res.json(state);

  } catch (error) {
    console.error('Connect endpoint error:', error);

    res.status(500).json({
      error: error.message
    });
  }
});

// Disconnect WhatsApp
app.post('/disconnect', async (req, res) => {
  stopping = true;

  try {
    await sock?.logout();
  } catch (error) {
    console.error('Logout error:', error.message);
  }

  // Explicit disconnect removes the saved session.
  fs.rmSync(AUTH_DIR, {
    recursive: true,
    force: true
  });

  sock = null;

  state = {
    status: 'disconnected',
    qr: null,
    phone: null
  };

  res.json(state);
});

// Send WhatsApp message
app.post('/send', async (req, res) => {
  if (state.status !== 'connected' || !sock) {
    return res.status(503).json({
      error: 'WhatsApp is not connected'
    });
  }

  try {
    const number = normalizePhone(req.body?.to);
    const message = String(req.body?.text || '');

    console.log('WhatsApp send request:', {
      number,
      messageLength: message.length
    });

    if (!number || number.length < 10 || number.length > 15) {
      return res.status(400).json({
        error: 'Invalid recipient phone number'
      });
    }

    if (!message.trim()) {
      return res.status(400).json({
        error: 'Message text is empty'
      });
    }

    const jid = `${number}@s.whatsapp.net`;

    console.log('Sending WhatsApp message to:', jid);

    const result = await sock.sendMessage(jid, {
      text: message
    });

    if (!result?.key?.id) {
      throw new Error('WhatsApp did not return a message ID');
    }

    sentIds.add(result.key.id);

    if (sentIds.size > 500) {
      sentIds.delete(sentIds.values().next().value);
    }

    console.log('WhatsApp message accepted:', result.key.id);

    return res.json({
      success: true,
      id: result.key.id
    });

  } catch (error) {
    console.error('WhatsApp SEND ERROR:', {
      message: error.message,
      name: error.name,
      stack: error.stack,
      data: error.data,
      output: error.output
    });

    return res.status(502).json({
      error: 'Send failed: ' + error.message
    });
  }
});

// Start HTTP server
app.listen(PORT, HOST, () => {
  console.log(`AV StitchFlow connector running on ${HOST}:${PORT}`);
});

// Restore saved WhatsApp session
if (fs.existsSync(`${AUTH_DIR}/creds.json`)) {
  start().catch(error => {
    console.error('Session restore failed:', error);
  });
}
