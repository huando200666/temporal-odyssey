// Dependency-free loopback preview of the project Pages build, including byte-range video.
const http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path');
const { execFileSync } = require('node:child_process');
const dir = path.resolve(__dirname, '../dist/preview');
execFileSync(process.execPath, [path.join(__dirname, 'build-pages.cjs'), 'dist/preview'], {
  stdio: 'inherit',
});
const mime = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.html': 'text/html; charset=utf-8',
};
const server = http.createServer((req, res) => {
  let url;
  try {
    url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400);
    res.end();
    return;
  }
  const file = path.resolve(dir, '.' + (url === '/' ? '/index.html' : url));
  if (!file.startsWith(dir + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
    res.writeHead(404);
    res.end();
    return;
  }
  const length = fs.statSync(file).size;
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  const start = range ? Number(range[1]) : 0,
    end = range?.[2] ? Math.min(length - 1, Number(range[2])) : length - 1;
  if (start > end) {
    res.writeHead(416, { 'Content-Range': 'bytes */' + length });
    res.end();
    return;
  }
  if (range) res.setHeader('Content-Range', `bytes ${start}-${end}/${length}`);
  res.writeHead(range ? 206 : 200, {
    'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
    'Content-Length': end - start + 1,
    'Accept-Ranges': 'bytes',
  });
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(file, { start, end });
  res.on('close', () => stream.destroy());
  stream.pipe(res);
});
server.listen(8093, '127.0.0.1', () =>
  console.log('Mở http://127.0.0.1:8093/#/adventure/laclong và chọn Chơi ngay. Nhấn Ctrl+C để dừng.'),
);
