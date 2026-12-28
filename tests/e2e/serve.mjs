// Serves a web export like the real host: files, and index.html for every other address.   node serve.mjs <folder> <port> [<tls folder>]
// A release build only talks to https. With a folder holding a self-made k.pem and c.pem, https on 8443 leads to the
// stand-in database (54400) and on 8444 to the API (8100); the test browser is told to go there (CHROME_ARGS).
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { createServer as secure } from 'node:tls';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const [root, port, tls] = process.argv.slice(2), types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.otf': 'font/otf' };
createServer(async (q, s) => {
  const path = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^[\\/.]+/, '');
  const send = async file => { const body = await readFile(join(root, file)); s.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }); s.end(body); };
  await send(path || 'index.html').catch(() => send('index.html')).catch(() => { s.writeHead(404); s.end(); });
}).listen(+port, '127.0.0.1');
if (tls) for (const [from, to] of [[8443, 54400], [8444, 8100]]) secure({ key: readFileSync(join(tls, 'k.pem')), cert: readFileSync(join(tls, 'c.pem')) }, socket => {
  const back = connect(to, '127.0.0.1'); socket.pipe(back).pipe(socket);
  for (const end of [socket, back]) end.on('error', () => { socket.destroy(); back.destroy(); });
}).listen(from, '127.0.0.1');
