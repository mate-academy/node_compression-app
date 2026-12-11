'use strict';

const http = require('http');
const zlib = require('zlib');
const { Readable, pipeline } = require('stream');

const COMPRESSORS = {
  gzip: { create: () => zlib.createGzip(), extension: '.gz' },
  deflate: { create: () => zlib.createDeflate(), extension: '.dfl' },
  br: { create: () => zlib.createBrotliCompress(), extension: '.br' },
};

const HTML = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Compression App</title>
    </head>
    <body>
      <h1> Compress a file </h1>
      <form action="/compress" method="post" enctype="multipart/form-data">
        <input type="file" name="file"  required/>
        <select name="compressionType">
          <option value="gzip">gzip</option>
          <option value="deflate">deflate</option>
          <option value="br">brotli</option>
        </select>
        <button type="submit">Compress</button>
      </form>
    </body>
</html>`;

function contentDisposition(fileName) {
  const asciiName = fileName.replace(/[^\x20-\x7e]/g, '_');
  const quotedName = asciiName.replace(/["\\]/g, '\\$&');
  const isToken = /^[\w!#$%&'*+.^`|~-]+$/.test(asciiName);
  let header = isToken
    ? `attachment; filename=${asciiName}`
    : `attachment; filename="${quotedName}"`;

  if (asciiName !== fileName) {
    header += `; filename*=UTF-8''${encodeURIComponent(fileName)}`;
  }

  return header;
}

function sendText(res, statusCode, message) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'text/plain; charset=UTF-8');
  res.end(message);
}

function getBoundary(contentType = '') {
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);

  return match ? match[1] || match[2] : null;
}

function parseMultipart(body, boundary) {
  const fields = {};
  const files = {};
  const delimiter = Buffer.from(`--${boundary}`);
  let start = body.indexOf(delimiter);

  while (start !== -1) {
    const partStart = start + delimiter.length;
    const end = body.indexOf(delimiter, partStart);

    if (end === -1) {
      break;
    }

    const part = body.subarray(partStart + 2, end - 2);
    const headerEnd = part.indexOf('\r\n\r\n');

    if (headerEnd !== -1) {
      const headers = part.subarray(0, headerEnd).toString('utf-8');
      const content = part.subarray(headerEnd + 4);
      const nameMatch = headers.match(/name="([^"]*)"/i);
      const fileMatch = headers.match(/filename="([^"]*)"/i);

      if (nameMatch && fileMatch) {
        files[nameMatch[1]] = { filename: fileMatch[1], data: content };
      } else if (nameMatch) {
        fields[nameMatch[1]] = content.toString('utf-8');
      }
    }

    start = end;
  }

  return { fields, files };
}

function handleCompress(req, res) {
  if (req.method !== 'POST') {
    sendText(res, 400, 'Use POST to send the form');

    return;
  }

  const boundary = getBoundary(req.headers['content-type']);

  if (!boundary) {
    sendText(res, 400, 'Form must be sent as multipart/form-data');

    return;
  }

  const chunks = [];

  req.on('data', (chunk) => chunks.push(chunk));

  req.on('error', () => sendText(res, 400, 'Failed to read the request'));

  req.on('end', () => {
    const { fields, files } = parseMultipart(Buffer.concat(chunks), boundary);
    const file = files.file;
    const compressionType = fields.compressionType;

    if (!file || !file.filename || !compressionType) {
      sendText(res, 400, 'Form is invalid');

      return;
    }

    const compressor = COMPRESSORS[compressionType];

    if (!compressor) {
      sendText(res, 400, 'Unsupported compression type');

      return;
    }

    const fileName = `${file.filename}${compressor.extension}`;

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/octet-stream');

    res.setHeader('Content-Disposition', contentDisposition(fileName));

    pipeline(Readable.from([file.data]), compressor.create(), res, (err) => {
      if (err) {
        res.destroy(err);
      }
    });
  });
}

function createServer() {
  return http.createServer((req, res) => {
    const { pathname } = new URL(req.url, `http://${req.headers.host}`);

    if (pathname === '/' && req.method === 'GET') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=UTF-8');
      res.end(HTML);

      return;
    }

    if (pathname === '/compress') {
      handleCompress(req, res);

      return;
    }

    sendText(res, 404, 'Not Found');
  });
}

module.exports = {
  createServer,
};
