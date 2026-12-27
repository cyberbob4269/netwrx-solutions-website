#!/usr/bin/env node
/** Local mock for tender signup/unsubscribe fetch tests (no live Gmail). */

const http = require('http');

const port = 8765;

const server = http.createServer((req, res) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { ...cors, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' });
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    res.writeHead(405, cors);
    res.end(JSON.stringify({ ok: false }));
    return;
  }
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    let data = {};
    try {
      data = JSON.parse(body);
    } catch (e) {
      res.writeHead(400, cors);
      res.end(JSON.stringify({ ok: false, message: 'bad json' }));
      return;
    }
    if (data.company_url) {
      res.writeHead(200, cors);
      res.end(JSON.stringify({ ok: true, message: 'Thank you.' }));
      return;
    }
    if (data.action === 'unsubscribe') {
      if (!data.token || data.token.length < 20) {
        res.writeHead(200, cors);
        res.end(JSON.stringify({ ok: false, message: 'This unsubscribe link is not valid.' }));
        return;
      }
      res.writeHead(200, cors);
      res.end(
        JSON.stringify({
          ok: true,
          message: 'You are unsubscribed from tender tips and updates from Netwrx Solutions.'
        })
      );
      return;
    }
    if (!data.email || data.email.indexOf('@') === -1) {
      res.writeHead(200, cors);
      res.end(JSON.stringify({ ok: false, message: 'Enter a valid email address.' }));
      return;
    }
    res.writeHead(200, cors);
    res.end(JSON.stringify({ ok: true, message: 'mock pack sent' }));
  });
});

server.listen(port, '127.0.0.1', () => {
  console.log('mock tender API on http://127.0.0.1:' + port);
});