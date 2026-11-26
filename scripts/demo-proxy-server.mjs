/**
 * Couple Assistant — Dedicated Local Demo Reverse Proxy Server.
 *
 * Architecture:
 * - Binds strictly to 127.0.0.1:8088.
 * - Serves frontend/dist production static files.
 * - Proxies /api/* and /uploads/* to Spring Boot (127.0.0.1:8080).
 * - Blocks internal endpoints (/swagger-ui, /v3/api-docs, /actuator).
 * - Blocks source maps (*.map), dotfiles, and secrets.
 * - Handles SPA routing fallback (index.html).
 * - Transmits X-Forwarded-* headers for HTTPS Cloudflare Tunnel compatibility.
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.resolve(PROJECT_ROOT, 'frontend', 'dist');

const HOST = process.env.DEMO_PROXY_HOST || '127.0.0.1';
const PORT = parseInt(process.env.DEMO_PROXY_PORT || '8088', 10);
const BACKEND_TARGET = process.env.BACKEND_TARGET || 'http://127.0.0.1:8080';

const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4'
};

// Danh sách đường dẫn nội bộ bị chặn triệt để
const BLOCKED_PREFIXES = [
  '/swagger-ui',
  '/v3/api-docs',
  '/actuator'
];

function isBlockedPath(urlPath) {
  const lower = urlPath.toLowerCase();
  for (const prefix of BLOCKED_PREFIXES) {
    if (lower.startsWith(prefix)) {
      return true;
    }
  }
  // Chặn source maps, file ẩn và file cấu hình
  if (lower.endsWith('.map') || lower.includes('/.') || lower.endsWith('.env') || lower.endsWith('.yml') || lower.endsWith('.yaml')) {
    return true;
  }
  return false;
}

function proxyToBackend(req, res, targetUrl) {
  const parsedTarget = new URL(targetUrl);
  const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
  const proto = req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http');
  const host = req.headers['x-forwarded-host'] || req.headers.host || `${HOST}:${PORT}`;

  const headers = { ...req.headers };
  headers['host'] = parsedTarget.host;
  headers['x-forwarded-for'] = clientIp;
  headers['x-forwarded-proto'] = proto;
  headers['x-forwarded-host'] = host;

  const options = {
    hostname: parsedTarget.hostname,
    port: parsedTarget.port,
    path: req.url,
    method: req.method,
    headers: headers
  };

  const proxyReq = http.request(options, (proxyRes) => {
    // Thêm security headers vào response
    const resHeaders = { ...proxyRes.headers };
    resHeaders['x-content-type-options'] = 'nosniff';
    resHeaders['x-frame-options'] = 'DENY';
    resHeaders['referrer-policy'] = 'strict-origin-when-cross-origin';

    res.writeHead(proxyRes.statusCode, resHeaders);
    proxyRes.pipe(res);
  });

  proxyReq.on('error', (err) => {
    console.error(`[DEMO PROXY ERROR] Failed to proxy ${req.method} ${req.url}:`, err.message);
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=UTF-8' });
      res.end(JSON.stringify({
        status: 'error',
        message: 'Không thể kết nối tới máy chủ Couple Assistant Backend. Vui lòng kiểm tra lại dịch vụ.'
      }));
    }
  });

  req.pipe(proxyReq);
}

function serveStatic(req, res, urlPath) {
  let cleanPath = urlPath.split('?')[0];
  if (cleanPath === '/' || cleanPath === '') {
    cleanPath = '/index.html';
  }

  const filePath = path.normalize(path.join(DIST_DIR, cleanPath));

  // Chống Directory Traversal
  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=UTF-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (!err && stats.isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': stats.size,
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        // Cache static assets hashable trong 1 năm; index.html no-cache
        'Cache-Control': ext === '.html' ? 'no-cache, no-store, must-revalidate' : 'public, max-age=31536000, immutable'
      });

      fs.createReadStream(filePath).pipe(res);
    } else {
      // SPA Fallback cho các routes client-side của React
      const indexHtml = path.join(DIST_DIR, 'index.html');
      fs.readFile(indexHtml, (indexErr, content) => {
        if (indexErr) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
          res.end('Production build not found. Please run "npm run build" in frontend directory.');
        } else {
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=UTF-8',
            'X-Content-Type-Options': 'nosniff',
            'X-Frame-Options': 'DENY',
            'Referrer-Policy': 'strict-origin-when-cross-origin',
            'Cache-Control': 'no-cache, no-store, must-revalidate'
          });
          res.end(content);
        }
      });
    }
  });
}

const server = http.createServer((req, res) => {
  const urlPath = req.url || '/';

  // 1. Chặn các endpoint nhạy cảm nội bộ
  if (isBlockedPath(urlPath)) {
    console.warn(`[DEMO PROXY BLOCKED] Blocked forbidden resource: ${req.method} ${urlPath} from ${req.socket.remoteAddress}`);
    res.writeHead(403, { 'Content-Type': 'application/json; charset=UTF-8' });
    res.end(JSON.stringify({
      status: 'error',
      message: 'Truy cập bị từ chối: Tài nguyên nội bộ hoặc không được phép.'
    }));
    return;
  }

  // 2. Chuyển tiếp các tuyến API và Uploads tới Spring Boot
  if (urlPath.startsWith('/api/') || urlPath.startsWith('/uploads/')) {
    proxyToBackend(req, res, BACKEND_TARGET);
    return;
  }

  // 3. Phục vụ static production build của React Frontend
  if (req.method === 'GET' || req.method === 'HEAD') {
    serveStatic(req, res, urlPath);
  } else {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=UTF-8' });
    res.end('Method Not Allowed');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`============================================================`);
  console.log(` Couple Assistant — Demo Reverse Proxy Server Running`);
  console.log(` Bound Address   : http://${HOST}:${PORT}`);
  console.log(` Static Root     : ${DIST_DIR}`);
  console.log(` Backend Target  : ${BACKEND_TARGET}`);
  console.log(` Security Policy : Swagger/Actuator/SourceMaps Blocked (403)`);
  console.log(`============================================================`);
});

