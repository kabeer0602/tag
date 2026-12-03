const express = require("express");
const path = require("path");
const fs = require("fs");
const cors = require("cors");
const helmet = require("helmet");

const env = require("./config/env");
const routes = require("./routes");
const errorHandler = require("./middlewares/errorHandler");
const notFoundHandler = require("./middlewares/notFoundHandler");

const app = express();

/* ==========================================
   Security & Middlewares
========================================== */

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: {
      policy: "cross-origin",
    },
    xContentTypeOptions: true,
    xDnsPrefetchControl: true,
    xDownloadOptions: true,
    xFrameOptions: { action: "sameorigin" },
    xPermittedCrossDomainPolicies: true,
    xXssProtection: true,
  })
);

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept'],
  exposedHeaders: ['Content-Disposition', 'Content-Length'],
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request Logging Middleware (if DEBUG is enabled)
if (env.debug) {
  app.use((req, res, next) => {
    const start = Date.now();
    const { method, url, body, query } = req;
    
    // Mask sensitive fields
    const safeBody = { ...body };
    const mask = (obj) => {
      for (const key in obj) {
        const lowerKey = key.toLowerCase();
        if (lowerKey.includes('password') || lowerKey.includes('token') || lowerKey.includes('secret')) {
          obj[key] = '********';
        } else if (typeof obj[key] === 'object' && obj[key] !== null) {
          mask(obj[key]);
        }
      }
    };
    mask(safeBody);

    res.on('finish', () => {
      const duration = Date.now() - start;
      const statusColor = res.statusCode >= 400 ? '\x1b[31m' : '\x1b[32m';
      console.log(
        `\x1b[35m[API]\x1b[0m \x1b[36m${method}\x1b[0m ${url} - ${statusColor}${res.statusCode}\x1b[0m (${duration}ms)`
      );
      if (Object.keys(safeBody).length > 0) {
        console.log(`  \x1b[90mBody:\x1b[0m`, JSON.stringify(safeBody));
      }
      if (Object.keys(query).length > 0) {
        console.log(`  \x1b[90mQuery:\x1b[0m`, JSON.stringify(query));
      }
    });
    next();
  });
}

// Smart uploads fallback handler & on-demand receipt generator with path traversal protection
app.use('/uploads', async (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length');

  const uploadsRoot = path.resolve(__dirname, '../public/uploads');
  const safeReqPath = path.normalize(req.path).replace(/^(\.\.[\/\\])+/, '');
  const requestedPath = path.resolve(uploadsRoot, '.' + safeReqPath);

  // Prevent path traversal outside the uploads directory
  if (!requestedPath.startsWith(uploadsRoot)) {
    return res.status(403).json({ success: false, message: 'Access denied' });
  }

  if (fs.existsSync(requestedPath) && !fs.statSync(requestedPath).isDirectory()) {
    if (req.query.download === 'true' || req.query.dl === '1') {
      return res.download(requestedPath, path.basename(requestedPath));
    }
    return res.sendFile(requestedPath);
  }

  // If receipt is requested and not on disk, generate on-the-fly safely
  if (req.path.startsWith('/receipts/')) {
    const rawFilename = path.basename(req.path);
    // Sanitize filename to prevent injection
    if (/^[a-zA-Z0-9._-]+$/.test(rawFilename)) {
      try {
        const ReceiptGeneratorService = require('./services/receiptGenerator.service');
        const generatedPath = await ReceiptGeneratorService.generateReceiptPdf(rawFilename);
        if (fs.existsSync(generatedPath)) {
          return res.sendFile(generatedPath);
        }
      } catch (receiptErr) {
        console.error('[RECEIPT_GEN_ERR]:', receiptErr.message);
      }
    }
  }

  // Fallback: Check inside other subdirectories if not found in requested folder
  const filename = path.basename(requestedPath);
  if (/^[a-zA-Z0-9._-]+$/.test(filename)) {
    const folders = ['forms', 'general', 'handbooks', 'assignments', 'profiles', 'submissions', 'chat', 'receipts'];
    for (const folder of folders) {
      const candidate = path.resolve(uploadsRoot, folder, filename);
      if (candidate.startsWith(uploadsRoot) && fs.existsSync(candidate) && !fs.statSync(candidate).isDirectory()) {
        if (req.query.download === 'true' || req.query.dl === '1') {
          return res.download(candidate, filename);
        }
        return res.sendFile(candidate);
      }
    }
  }

  next();
});

app.use(express.static(path.join(__dirname, "../public")));

/* ==========================================
   Root Endpoint
========================================== */

app.get("/", (req, res) => {
   res.status(200).json({
      success: true,
      application: "TIA Global API",
      version: "1.0.0",
      status: "Running",
      environment: process.env.NODE_ENV || "development",
      timestamp: new Date().toISOString(),
      message: "Welcome to the TIA Global Backend API.",
      endpoints: {
         health: "/health",
         api: "/api"
      }
   });
});

/* ==========================================
   Health Check
========================================== */

app.get("/health", (req, res) => {
   res.status(200).json({
      success: true,
      application: "TIA Global API",
      status: "Healthy",
      uptime: `${Math.floor(process.uptime())} seconds`,
      timestamp: new Date().toISOString()
   });
});

/* ==========================================
   Reset Password Page
========================================== */

app.get("/reset-password", (req, res) => {
   res.sendFile(path.join(__dirname, "../public/reset-password.html"));
});

/* ==========================================
   API Routes
========================================== */

app.use("/api", routes);

/* ==========================================
   404 Handler
========================================== */

app.use(notFoundHandler);

/* ==========================================
   Global Error Handler
========================================== */

app.use(errorHandler);

module.exports = app;