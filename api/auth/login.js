const {
  buildSessionCookie,
  createSessionToken,
  getRequiredConfig,
  readJsonBody,
  sendJson,
  verifyAdminPassword,
} = require("../_lib/auth");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return sendJson(res, 405, { success: false, error: "Method not allowed" }, { Allow: "POST" });
  }

  const config = getRequiredConfig();
  if (!config.sessionSecret || !config.appsScriptUrl || !config.appsScriptSecret) {
    return sendJson(res, 500, {
      success: false,
      error: "Server authentication is not configured. Check Vercel environment variables.",
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { success: false, error: err.message });
  }

  const password = typeof body?.password === "string" ? body.password : "";
  if (!password) {
    return sendJson(res, 401, { success: false, error: "Invalid password." });
  }

  let authResult;
  try {
    authResult = await verifyAdminPassword(password, config);
  } catch (err) {
    return sendJson(res, err.statusCode || 502, {
      success: false,
      error: err.message || "Authentication service unavailable. Please try again.",
    });
  }

  if (!authResult.valid) {
    return sendJson(res, 401, { success: false, error: "Invalid password." });
  }

  const token = createSessionToken(
    config.cafeId,
    config.sessionSecret,
    authResult.passwordVersion
  );
  const cookie = buildSessionCookie(token, req);

  return sendJson(
    res,
    200,
    {
      success: true,
      cafeId: config.cafeId,
    },
    { "Set-Cookie": cookie }
  );
};
