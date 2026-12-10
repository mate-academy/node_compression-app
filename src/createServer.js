'use strict';

const http = require('node:http');
const fs = require('node:fs');
const zlib = require('node:zlib');
const { pipeline } = require('node:stream/promises');
const { formidable } = require('formidable');

const COMPRESSION_TYPES = {
  gzip: {
    fn: zlib.createGzip,
    extension: '.gz',
  },
  deflate: {
    fn: zlib.createDeflate,
    extension: '.dfl',
  },
  br: {
    fn: zlib.createBrotliCompress,
    extension: '.br',
  },
};

function createServer() {
  const server = http.createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/compress') {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('Bad Request');

      return;
    }

    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
      });

      res.end(`
        <!DOCTYPE html>
        <html lang="en">
          <head>
            <meta charset="UTF-8">
            <title>Compression App</title>
          </head>
          <body style="margin: 0 auto; max-width: 600px; padding: 1rem; font-family: Arial, sans-serif;">
            <h1>Compression App</h1>

            <form action="/compress" method="POST" enctype="multipart/form-data">
              <div style="margin-bottom: 1rem;">
                <label for="file">Select a file</label><br>
                <input type="file" id="file" name="file" required>
              </div>

              <div style="margin-bottom: 1rem;">
                <label for="compressionType">Compression type</label><br>
                <select id="compressionType" name="compressionType" required>
                  <option value="gzip">Gzip (.gz)</option>
                  <option value="deflate">Deflate (.dfl)</option>
                  <option value="br">Brotli (.br)</option>
                </select>
              </div>

              <button type="submit">Compress file</button>
            </form>
          </body>
        </html>
  `);

      return;
    }

    if (req.method === 'POST' && req.url === '/compress') {
      const form = formidable();

      let fields;
      let files;

      try {
        [fields, files] = await form.parse(req);

        const compressionType = fields.compressionType?.[0];
        const file = files.file?.[0];

        if (!Object.hasOwn(COMPRESSION_TYPES, compressionType)) {
          throw new Error(`Invalid compression type: ${compressionType}`);
        }

        if (!file) {
          throw new Error('No file uploaded');
        }

        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': `attachment; filename=${file.originalFilename}${COMPRESSION_TYPES[compressionType].extension}`,
        });

        await pipeline(
          fs.createReadStream(file.filepath),
          COMPRESSION_TYPES[compressionType].fn(),
          res,
        );

        return;
      } catch (err) {
        if (!res.headersSent && !res.destroyed) {
          res.writeHead(err.httpCode || 400, {
            'Content-Type': 'text/plain',
          });

          res.end(String(err));
        }

        return;
      } finally {
        const filePath = files?.file?.[0]?.filepath;

        if (filePath) {
          try {
            await fs.promises.unlink(filePath);
          } catch (err) {
            // Ignore temporary file cleanup errors.
          }
        }
      }
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
  });

  return server;
}

module.exports = {
  createServer,
};
