const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const PORT = 3000;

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

server.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}/`);
});
