'use strict';

const http = require('http');
const zlib = require('zlib');
const { formidable } = require('formidable');
const fs = require('fs');

const compressionMethods = {
  gzip: { method: zlib.createGzip, extension: '.gz' },
  deflate: { method: zlib.createDeflate, extension: '.dfl' },
  br: { method: zlib.createBrotliCompress, extension: '.br' },
};

function sendError(response, statusCode) {
  response.statusCode = statusCode;
  response.end(`Error ${statusCode}`);
}

function createServer() {
  return http.createServer((req, res) => {
    if (req.url === '/') {
      if (req.method !== 'GET') {
        sendError(res, 404);

        return;
      }

      res.writeHead(200, { 'Content-Type': 'text/html' });

      res.end(`
        <!DOCTYPE html>
        <html>
          <body>
            <form action="/compress" method="POST" enctype="multipart/form-data">
              <input type="file" name="file" required>
              <select name="compressionType" required>
                <option value="gzip">gzip</option>
                <option value="deflate">deflate</option>
                <option value="br">br</option>
              </select>
              <button type="submit">Compress</button>
            </form>
          </body>
        </html>
        `);

      return;
    }

    if (req.url !== '/compress') {
      sendError(res, 404);

      return;
    }

    if (req.method !== 'POST') {
      sendError(res, 400);

      return;
    }

    const form = formidable({ multiples: false });

    form.parse(req, (err, fields, files) => {
      if (err) {
        sendError(res, 400);

        return;
      }

      const compressionType = fields.compressionType?.[0];
      const uploadedFile = files.file?.[0];

      if (!compressionType || !uploadedFile) {
        sendError(res, 400);

        return;
      }

      const compressionMethod = compressionMethods[compressionType];

      if (!compressionMethod) {
        sendError(res, 400);

        return;
      }

      const outputFilePath = `${uploadedFile.originalFilename}${compressionMethod.extension}`;

      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename=${outputFilePath}`,
      });

      fs.createReadStream(uploadedFile.filepath)
        .on('error', () => {
          sendError(res, 400);
        })
        .pipe(compressionMethod.method())
        .pipe(res);
    });
  });
}

module.exports = {
  createServer,
};
