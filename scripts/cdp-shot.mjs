// Precise screenshots via Chrome DevTools Protocol: real device metrics + emulated color scheme.
// Usage: node scripts/cdp-shot.mjs <url> <out.png> <width> <height> <light|dark> [mobile]
import { writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [url, out, w = '1280', h = '900', scheme = 'light', mobile = 'false'] = process.argv.slice(2);
const PORT = 9331;

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`,
  '--hide-scrollbars', '--no-first-run', '--user-data-dir=/tmp/cdp-shot-profile',
]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  // wait for devtools endpoint
  let ws;
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://localhost:${PORT}/json`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) { ws = page.webSocketDebuggerUrl; break; }
    } catch {}
    await sleep(150);
  }
  if (!ws) throw new Error('no devtools ws');

  const sock = new WebSocket(ws);
  let id = 0;
  const pending = new Map();
  const send = (method, params = {}) =>
    new Promise((res) => { const m = ++id; pending.set(m, res); sock.send(JSON.stringify({ id: m, method, params })); });

  await new Promise((r) => (sock.onopen = r));
  sock.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id); }
  };

  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: +w, height: +h, deviceScaleFactor: mobile === 'true' ? 2 : 1, mobile: mobile === 'true',
  });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  await send('Page.navigate', { url });
  await sleep(1200);
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  writeFileSync(out, Buffer.from(data, 'base64'));
  sock.close();
  console.log('✓', out);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => chrome.kill());
