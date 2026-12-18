const {
  buildSessionCookie,
  createSessionToken,
  getRequiredConfig,
  readJsonBody,
  sendJson,
  timingSafeEqualStrings,
} = require("../_lib/auth");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return sendJson(res, 405, { success: false, error: "Method not allowed" }, { Allow: "POST" });
  }

  const config = getRequiredConfig();
  if (!config.adminPassword || !config.sessionSecret) {
    return sendJson(res, 500, {
      success: false,
      error: "Server authentication is not configured. Set ADMIN_PASSWORD and APPS_SCRIPT_SECRET in Vercel.",
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { success: false, error: err.message });
  }

  const password = typeof body?.password === "string" ? body.password : "";
  if (!password || !timingSafeEqualStrings(password, config.adminPassword)) {
    return sendJson(res, 401, { success: false, error: "Invalid password." });
  }

  const token = createSessionToken(config.cafeId, config.sessionSecret);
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
