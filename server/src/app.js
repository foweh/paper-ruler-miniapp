'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const { parseDocx, fixDocx, DocxError } = require('./lib/docx');
const { buildReport } = require('./lib/rules');
const { listSchools, getSchool, loadCatalog } = require('./catalog');

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const REPORT_TTL_MS = 30 * 60 * 1000;

function createApp(options = {}) {
  const app = express();
  const tmpDir = options.tmpDir || path.join(__dirname, '..', '.tmp');
  fs.mkdirSync(tmpDir, { recursive: true });
  const files = new Map();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: false }));
  app.use(cors({ origin: true }));
  app.use(express.json({ limit: '256kb' }));

  const checkLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { ok: false, error: { code: 'RATE_LIMITED', message: '操作太频繁，请 10 分钟后再试' } },
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_BYTES, files: 1 },
    fileFilter(req, file, cb) {
      const name = String(file.originalname || '');
      if (!/\.docx$/i.test(name)) {
        cb(Object.assign(new Error('只支持 .docx 文件'), { code: 'BAD_EXTENSION' }));
        return;
      }
      cb(null, true);
    },
  });

  app.get('/api/health', (req, res) => {
    const catalog = loadCatalog();
    res.json({ ok: true, service: 'paper-ruler', version: '0.1.0', schools: catalog.schools.length });
  });

  app.get('/api/schools', (req, res) => {
    res.json({ ok: true, ...listSchools(req.query) });
  });

  app.get('/api/schools/:name', (req, res) => {
    const school = getSchool(req.params.name);
    if (!school) {
      res.status(404).json({ ok: false, error: { code: 'SCHOOL_NOT_FOUND', message: '规则库没有这所学校' } });
      return;
    }
    res.json({ ok: true, school });
  });

  app.post('/api/check', checkLimiter, upload.single('file'), (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ ok: false, error: { code: 'FILE_REQUIRED', message: '请选择要体检的 .docx 文件' } });
        return;
      }
      const schoolName = String(req.body.school || '').trim();
      const school = getSchool(schoolName);
      if (!school) {
        res.status(400).json({ ok: false, error: { code: 'SCHOOL_REQUIRED', message: '请先选择学校' } });
        return;
      }
      let parsed;
      try {
        parsed = parseDocx(req.file.buffer);
      } catch (error) {
        if (error instanceof DocxError) {
          res.status(422).json({ ok: false, error: { code: error.code, message: error.message } });
          return;
        }
        throw error;
      }
      const reportId = crypto.randomUUID();
      const report = buildReport(parsed, school, {
        reportId,
        file: {
          name: sanitizeName(req.file.originalname),
          bytes: req.file.size,
        },
      });

      let downloadUrl = null;
      let fixSummary = null;
      if (String(req.body.action || '') === 'fix') {
        const fixed = fixDocx(req.file.buffer, school);
        const filename = `${reportId}.docx`;
        fs.writeFileSync(path.join(tmpDir, filename), fixed.buffer);
        files.set(reportId, {
          path: path.join(tmpDir, filename),
          expiresAt: Date.now() + REPORT_TTL_MS,
          downloadName: `论文尺-${school.name}-修复版.docx`,
        });
        downloadUrl = `${req.protocol}://${req.get('host')}/api/download/${reportId}`;
        fixSummary = { changed: fixed.changed, note: '已修复页面边距与正文样式；标题字体、页眉页码等需按报告手动确认。' };
      }

      res.json({ ok: true, report: { ...report, downloadUrl, fixSummary } });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/download/:id', (req, res) => {
    const id = String(req.params.id || '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) {
      res.status(400).json({ ok: false, error: { code: 'BAD_ID', message: '下载链接无效' } });
      return;
    }
    const item = files.get(id);
    if (!item || item.expiresAt < Date.now()) {
      if (item) files.delete(id);
      res.status(404).json({ ok: false, error: { code: 'EXPIRED', message: '修复文件已过期，请重新体检' } });
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(item.downloadName)}`);
    res.sendFile(item.path, (error) => {
      if (error) files.delete(id);
    });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    if (error && error.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ ok: false, error: { code: 'FILE_TOO_LARGE', message: '文件超过 15MB，请精简后再试' } });
      return;
    }
    if (error && (error.code === 'BAD_EXTENSION' || error.code === 'LIMIT_UNEXPECTED_FILE')) {
      res.status(400).json({ ok: false, error: { code: error.code, message: error.message } });
      return;
    }
    if (options.logErrors !== false) console.error('[paper-ruler]', error);
    res.status(500).json({ ok: false, error: { code: 'INTERNAL', message: '服务暂时不可用，请稍后再试' } });
  });

  const timer = setInterval(() => {
    const now = Date.now();
    for (const [id, item] of files.entries()) {
      if (item.expiresAt < now) {
        try {
          fs.unlinkSync(item.path);
        } catch (_) {
          /* ignore */
        }
        files.delete(id);
      }
    }
  }, 5 * 60 * 1000);
  timer.unref();

  app.locals.files = files;
  app.locals.tmpDir = tmpDir;
  return app;
}

function decodeFilename(name) {
  const raw = String(name || 'document.docx');
  if (!/[\u0080-\u00ff]/.test(raw)) return raw;
  const decoded = Buffer.from(raw, 'latin1').toString('utf8');
  return decoded.includes('\uFFFD') ? raw : decoded;
}

function sanitizeName(name) {
  return decodeFilename(name)
    .replace(/[\\/:*?"<>|\r\n\t]/g, '_')
    .slice(0, 120);
}

module.exports = { createApp, MAX_FILE_BYTES, sanitizeName };