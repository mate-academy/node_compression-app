'use strict';

const http = require('http');
const fs = require('fs');
const zlib = require('zlib');
const { formidable } = require('formidable');

const HTML_FORM = `
<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8">
    <title>Compression App</title>
  </head>
  <body>
    <form method="POST" action="/compress" enctype="multipart/form-data">
      <input type="file" name="file" required>

      <select name="compressionType">
        <option value="gzip">gzip</option>
        <option value="deflate">deflate</option>
        <option value="br">br</option>
      </select>

      <button type="submit">Compress</button>
    </form>
  </body>
</html>`;

const COMPRESSION_TYPES = {
  gzip: {
    extension: 'gz',
    createStream: () => zlib.createGzip(),
  },
  deflate: {
    extension: 'dfl',
    createStream: () => zlib.createDeflate(),
  },
  br: {
    extension: 'br',
    createStream: () => zlib.createBrotliCompress(),
  },
};

function createServer() {
  const server = http.createServer((req, res) => {
    const pathname = req.url.split('?')[0];

    if (pathname === '/') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html');
      res.end(HTML_FORM);

      return;
    }

    if (pathname === '/compress') {
      if (req.method !== 'POST') {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'text/plain');
        res.end('Use POST method');

        return;
      }

      const form = formidable({});

      form.parse(req, (error, fields, files) => {
        if (error) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'text/plain');
          res.end('Invalid form');

          return;
        }

        const compressionType = fields.compressionType?.[0];
        const file = files.file?.[0];

        if (
          !file ||
          !compressionType ||
          !Object.hasOwn(COMPRESSION_TYPES, compressionType)
        ) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'text/plain');
          res.end('Invalid form');

          return;
        }

        const { extension, createStream } = COMPRESSION_TYPES[compressionType];

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/octet-stream');

        res.setHeader(
          'Content-Disposition',
          `attachment; filename=${file.originalFilename}.${extension}`,
        );

        const fileStream = fs.createReadStream(file.filepath);
        const compressStream = createStream();

        fileStream.pipe(compressStream).pipe(res);
      });

      return;
    }

    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain');
    res.end('Not found');
  });

  return server;
}

module.exports = {
  createServer,
};
