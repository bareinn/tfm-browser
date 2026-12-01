const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const PORT = 3000;
// Usage: node server.js [address]   (default: only this PC)
const HOST = process.argv[2] || '127.0.0.1';
const ROUTES_FILE = path.join(__dirname, 'proxypaths');
const GAME_PORTS = [11801, 12801, 13801, 14801];
const MAX_ROUTES = 600;

// proxypaths ("token: ip:port") is the only server list, shared with websockify
function readRoutes() {
    return fs.readFileSync(ROUTES_FILE, 'utf8').split(/\r?\n/)
        .map((line) => line.trim().match(/^([\w-]+):\s+(\d+\.\d+\.\d+\.\d+):(\d+)$/))
        .filter(Boolean)
        .map((m) => ({ token: m[1], host: m[2], port: Number(m[3]) }));
}

function parseIp(ip) {
    if (typeof ip !== 'string' || !/^(\d{1,3}\.){3}\d{1,3}$/.test(ip)) return null;
    const parts = ip.split('.').map(Number);
    return parts.every((n, i) => n <= 255 && String(n) === ip.split('.')[i]) ? parts : null;
}

function isPrivate([a, b]) {
    return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

// Never let a learned route point at this PC, the local network or reserved ranges
function isPublic(parts) {
    const [a, b] = parts;
    return !(isPrivate(parts) || a === 0 || a === 127 || a >= 224 ||
        (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
        (a === 198 && (b === 18 || b === 19)));
}

// Only accept pages served by this server through localhost or a private IP.
// Blocks other websites (Origin) and DNS rebinding (Host).
function isOwnPage(req) {
    const host = req.headers.host || '';
    const name = host.replace(/:\d+$/, '');
    const parts = parseIp(name);
    const localName = name === 'localhost' || name === '127.0.0.1' || (parts !== null && isPrivate(parts));
    return localName && req.headers.origin === `http://${host}`;
}

function learn(req, res) {
    const reply = (status, text) => {
        res.writeHead(status, { 'Content-Type': 'text/plain' });
        res.end(text);
    };
    if (!isOwnPage(req) || req.headers['content-type'] !== 'application/json') {
        return reply(403, 'Forbidden');
    }

    let body = '';
    req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 200) req.destroy();
    });
    req.on('end', () => {
        try {
            const { host, port } = JSON.parse(body);
            const parts = parseIp(host);
            if (!parts || !isPublic(parts) || !GAME_PORTS.includes(port)) {
                return reply(400, 'Invalid server');
            }
            const routes = readRoutes();
            const missing = GAME_PORTS.filter((p) => !routes.some((r) => r.host === host && r.port === p));
            if (routes.length + missing.length > MAX_ROUTES) return reply(429, 'Too many routes');
            if (missing.length) {
                const lines = missing.map((p) => `auto-${host.replace(/\./g, '-')}-${p}: ${host}:${p}`);
                const separator = fs.readFileSync(ROUTES_FILE, 'utf8').endsWith('\n') ? '' : '\n';
                fs.appendFileSync(ROUTES_FILE, separator + lines.join('\n') + '\n');
                console.log(`New game server saved: ${host}`);
            }
            reply(200, 'Saved');
        } catch (err) {
            console.error(`Could not save server: ${err.message}`);
            reply(500, 'Could not save server');
        }
    });
}

const mimeTypes = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.wav': 'audio/wav',
    '.mp4': 'video/mp4',
    '.woff': 'application/font-woff',
    '.ttf': 'application/font-ttf',
    '.eot': 'application/vnd.ms-fontobject',
    '.otf': 'application/font-otf',
    '.wasm': 'application/wasm',
    '.swf': 'application/x-shockwave-flash'
};

function getMimeType(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    return mimeTypes[ext] || 'application/octet-stream';
}

const server = http.createServer((req, res) => {
    let reqUrl = req.url;

    if (req.method === 'OPTIONS') {
        res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Transformice-Url'
        });
        res.end();
        return;
    }

    if (reqUrl === '/routes.json') {
        try {
            const routes = JSON.stringify(readRoutes());
            res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
            res.end(routes);
        } catch (err) {
            res.writeHead(500, { 'Content-Type': 'text/plain' });
            res.end('Could not read proxypaths');
        }
        return;
    }

    if (reqUrl === '/learn' && req.method === 'POST') {
        learn(req, res);
        return;
    }

    if (reqUrl === '/api/proxy') {
        reqUrl = req.headers['transformice-url'];
        if (!reqUrl || !reqUrl.startsWith('/')) {
            res.writeHead(400, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' });
            res.end('Transformice-Url header missing or invalid');
            return;
        }
    }

    if (reqUrl === '/' || reqUrl === '/index.html') {
        const filePath = path.join(__dirname, 'index.html');

        fs.access(filePath, fs.constants.F_OK, (err) => {
            if (!err) {
                fs.readFile(filePath, (readErr, data) => {
                    if (readErr) {
                        res.writeHead(500, { 'Content-Type': 'text/plain' });
                        res.end('Internal Server Error');
                        return;
                    }

                    res.writeHead(200, {
                        'Content-Type': 'text/html',
                        'Cache-Control': 'no-store',
                        'Access-Control-Allow-Origin': '*'
                    });
                    res.end(data);
                });
            } else {
                res.writeHead(404, { 'Content-Type': 'text/plain' });
                res.end('index.html not found');
            }
        });
    } else {
        const targetUrl = `https://www.transformice.com${reqUrl}`;
        console.log(`Proxying request to: ${targetUrl}`);

        https.get(targetUrl, (proxyRes) => {
            const mimeType = getMimeType(reqUrl.split('?')[0]);
            res.writeHead(proxyRes.statusCode, {
                'Content-Type': mimeType,
                'Access-Control-Allow-Origin': '*'
            });
            proxyRes.pipe(res);
        }).on('error', (proxyErr) => {
            console.error(`Proxy error: ${proxyErr.message}`);
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('File not found on remote server');
        });
    }
});

server.listen(PORT, HOST, () => {
    console.log(`Server running at http://${HOST}:${PORT}/`);
});
