const crypto = require("node:crypto");

const COOKIE_NAME = "cafe_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") {
    return req.body;
  }
  if (typeof req.body === "string") {
    return req.body ? JSON.parse(req.body) : {};
  }

  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error("Request body too large"));
      }
    });
    req.on("end", () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function getRequiredConfig() {
  const adminPassword = process.env.ADMIN_PASSWORD || "";
  const appsScriptUrl = process.env.APPS_SCRIPT_URL || "";
  const appsScriptSecret = process.env.APPS_SCRIPT_SECRET || "";
  const cafeId = (process.env.CAFE_ID || "cafe001").trim();

  const sessionSecret =
    process.env.SESSION_SECRET ||
    (adminPassword && appsScriptSecret
      ? crypto
          .createHash("sha256")
          .update(`${adminPassword}:${appsScriptSecret}:cafe-admin-session`)
          .digest("hex")
      : "");

  return {
    adminPassword,
    appsScriptUrl,
    appsScriptSecret,
    cafeId,
    sessionSecret,
  };
}

function timingSafeEqualStrings(a, b) {
  const hashA = crypto.createHash("sha256").update(String(a)).digest();
  const hashB = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function signToken(payloadObj, secret) {
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");
  return `${payloadB64}.${sig}`;
}

function verifyToken(token, secret) {
  if (!token || typeof token !== "string" || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(payloadB64)
    .digest("base64url");

  if (!timingSafeEqualStrings(sigB64, expectedSig)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (!payload || typeof payload.exp !== "number" || Date.now() >= payload.exp) {
      return null;
    }
    if (payload.sub !== "admin" || !payload.cafeId) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return result;

  for (const part of cookieHeader.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function isSecureRequest(req) {
  const proto = String(req.headers?.["x-forwarded-proto"] || "").toLowerCase();
  return proto === "https" || process.env.VERCEL === "1" || process.env.NODE_ENV === "production";
}

function buildSessionCookie(token, req, maxAgeSeconds = SESSION_TTL_SECONDS) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isSecureRequest(req)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

function buildClearSessionCookie(req) {
  return buildSessionCookie("", req, 0);
}

function createSessionToken(cafeId, secret, passwordVersion = "env") {
  const now = Date.now();
  return signToken(
    {
      sub: "admin",
      cafeId,
      pwv: String(passwordVersion || "env"),
      iat: now,
      exp: now + SESSION_TTL_SECONDS * 1000,
    },
    secret
  );
}

function scryptAsync(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = await scryptAsync(String(password), salt);
  return `scrypt$${salt}$${derivedKey.toString("hex")}`;
}

async function verifyPasswordHash(password, storedHash) {
  if (!storedHash || typeof storedHash !== "string") return false;
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;

  const [, salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  try {
    const expectedBuf = Buffer.from(keyHex, "hex");
    const derivedBuf = await scryptAsync(String(password), salt);
    if (expectedBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, derivedBuf);
  } catch {
    return false;
  }
}

function validateNewPassword(password) {
  if (typeof password !== "string" || password.length < 8) {
    return { valid: false, error: "New password must be at least 8 characters long." };
  }
  if (password.length > 128) {
    return { valid: false, error: "New password must be 128 characters or fewer." };
  }
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    return { valid: false, error: "New password must include at least one letter and one number." };
  }
  return { valid: true };
}

function getAuthenticatedSession(req) {
  const config = getRequiredConfig();
  if (!config.sessionSecret) return null;

  const cookies = parseCookies(req.headers?.cookie || "");
  const token = cookies[COOKIE_NAME];
  return verifyToken(token, config.sessionSecret);
}

function requireAdminSession(req, res) {
  const session = getAuthenticatedSession(req);
  if (!session) {
    sendJson(res, 401, { success: false, error: "Unauthorized. Please sign in." });
    return null;
  }
  return session;
}

function parseAvailability(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const norm = value.trim().toLowerCase();
    if (!norm) return true;
    return !["false", "no", "0", "sold out", "unavailable"].includes(norm);
  }
  return true;
}

function validateItemInput(body, { partial = false } = {}) {
  const errors = [];
  const item = {};

  if (!partial || body.name !== undefined) {
    const name = String(body.name ?? "").trim();
    if (!name) errors.push("Item name is required.");
    else if (name.length > 100) errors.push("Item name must be 100 characters or fewer.");
    else item.name = name;
  }

  if (!partial || body.category !== undefined) {
    const category = String(body.category ?? "").trim();
    if (!category) errors.push("Category is required.");
    else if (category.length > 60) errors.push("Category must be 60 characters or fewer.");
    else item.category = category;
  }

  if (!partial || body.price !== undefined) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price < 0 || price > 1000000) {
      errors.push("Price must be a valid non-negative number.");
    } else {
      item.price = Math.round(price * 100) / 100;
    }
  }

  if (!partial || body.image !== undefined) {
    const image = String(body.image ?? "").trim();
    if (image.length > 500) {
      errors.push("Image URL must be 500 characters or fewer.");
    } else if (
      image &&
      !/^(https?:\/\/|images\/|\/images\/)/i.test(image)
    ) {
      errors.push("Image URL must start with https://, http://, or images/.");
    } else {
      item.image = image;
    }
  }

  if (!partial || body.available !== undefined) {
    item.available = parseAvailability(body.available);
  }

  return { valid: errors.length === 0, errors, item };
}

async function fetchAppsScriptMenu(appsScriptUrl) {
  const url = new URL(appsScriptUrl);
  url.searchParams.set("_t", String(Date.now()));

  const response = await fetch(url.toString(), {
    method: "GET",
    redirect: "follow",
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Apps Script returned HTTP ${response.status}`);
  }

  const payload = await response.json();
  if (payload && payload.success === false) {
    throw new Error(payload.error || "Apps Script returned an error");
  }

  const rows = Array.isArray(payload) ? payload : payload?.data;
  if (!Array.isArray(rows)) {
    throw new Error("Unexpected menu payload from Apps Script");
  }

  return rows;
}

async function postToAppsScript(appsScriptUrl, payload, { timeoutMs = 12000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetch(appsScriptUrl, {
      method: "POST",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    if (err?.name === "AbortError") {
      const timeoutErr = new Error("Google Apps Script request timed out. Please try again.");
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    const netErr = new Error("Unable to reach Google Apps Script backend.");
    netErr.statusCode = 502;
    throw netErr;
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const httpErr = new Error(`Apps Script write failed with HTTP ${response.status}`);
    httpErr.statusCode = 502;
    throw httpErr;
  }

  const text = await response.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    const parseErr = new Error("Apps Script did not return valid JSON. Ensure doPost() is deployed.");
    parseErr.statusCode = 502;
    throw parseErr;
  }

  if (!parsed || parsed.success === false) {
    const err = new Error(parsed?.error || "Apps Script rejected the operation");
    err.statusCode = parsed?.statusCode || 400;
    throw err;
  }

  return parsed;
}

async function fetchStoredPasswordState(config) {
  if (!config.appsScriptUrl || !config.appsScriptSecret) {
    const err = new Error("Server authentication backend is not configured.");
    err.statusCode = 500;
    throw err;
  }

  const result = await postToAppsScript(config.appsScriptUrl, {
    action: "getAdminPasswordHash",
    apiSecret: config.appsScriptSecret,
    cafe_id: config.cafeId,
  });

  const data = result?.data;
  if (!data || typeof data.hasPasswordHash !== "boolean") {
    const err = new Error("Invalid password state response from Apps Script.");
    err.statusCode = 502;
    throw err;
  }

  if (data.hasPasswordHash) {
    if (!data.passwordHash || typeof data.passwordHash !== "string") {
      const err = new Error("Stored password hash is missing or corrupted.");
      err.statusCode = 502;
      throw err;
    }
    return {
      hasPasswordHash: true,
      passwordHash: data.passwordHash,
      passwordVersion: String(data.passwordVersion || "custom"),
    };
  }

  return {
    hasPasswordHash: false,
    passwordHash: null,
    passwordVersion: "env",
  };
}

async function verifyAdminPassword(password, config) {
  // Fail securely if Apps Script cannot be reached; never fall back to ADMIN_PASSWORD on error
  const storedState = await fetchStoredPasswordState(config);

  if (storedState.hasPasswordHash) {
    const valid = await verifyPasswordHash(password, storedState.passwordHash);
    return {
      valid,
      hasCustomHash: true,
      passwordVersion: storedState.passwordVersion,
    };
  }

  // Only use ADMIN_PASSWORD when Apps Script explicitly confirms no custom hash exists
  if (!config.adminPassword) {
    const err = new Error("ADMIN_PASSWORD is not configured on the server.");
    err.statusCode = 500;
    throw err;
  }

  const valid = Boolean(password) && timingSafeEqualStrings(password, config.adminPassword);
  return {
    valid,
    hasCustomHash: false,
    passwordVersion: "env",
  };
}

module.exports = {
  buildClearSessionCookie,
  buildSessionCookie,
  createSessionToken,
  fetchAppsScriptMenu,
  fetchStoredPasswordState,
  getAuthenticatedSession,
  getRequiredConfig,
  hashPassword,
  parseAvailability,
  postToAppsScript,
  readJsonBody,
  requireAdminSession,
  sendJson,
  timingSafeEqualStrings,
  validateItemInput,
  validateNewPassword,
  verifyAdminPassword,
  verifyPasswordHash,
};
