const {
  buildClearSessionCookie,
  getRequiredConfig,
  hashPassword,
  postToAppsScript,
  readJsonBody,
  requireAdminSession,
  sendJson,
  validateNewPassword,
  verifyAdminPassword,
} = require("../_lib/auth");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return sendJson(res, 405, { success: false, error: "Method not allowed" }, { Allow: "POST" });
  }

  const session = requireAdminSession(req, res);
  if (!session) return;

  const config = getRequiredConfig();
  if (!config.appsScriptUrl || !config.appsScriptSecret) {
    return sendJson(res, 500, {
      success: false,
      error: "Server authentication backend is not configured.",
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { success: false, error: err.message });
  }

  const currentPassword = typeof body?.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body?.newPassword === "string" ? body.newPassword : "";
  const confirmPassword = typeof body?.confirmPassword === "string" ? body.confirmPassword : "";

  if (!currentPassword) {
    return sendJson(res, 400, { success: false, error: "Current password is required." });
  }

  const strengthCheck = validateNewPassword(newPassword);
  if (!strengthCheck.valid) {
    return sendJson(res, 400, { success: false, error: strengthCheck.error });
  }

  if (newPassword !== confirmPassword) {
    return sendJson(res, 400, {
      success: false,
      error: "New password and confirmation do not match.",
    });
  }

  if (newPassword === currentPassword) {
    return sendJson(res, 400, {
      success: false,
      error: "New password must be different from your current password.",
    });
  }

  // Verify current password (fails securely if Apps Script is unreachable)
  let currentCheck;
  try {
    currentCheck = await verifyAdminPassword(currentPassword, {
      ...config,
      cafeId: session.cafeId,
    });
  } catch (err) {
    return sendJson(res, err.statusCode || 502, {
      success: false,
      error: err.message || "Unable to verify current password.",
    });
  }

  if (!currentCheck.valid) {
    return sendJson(res, 401, { success: false, error: "Current password is incorrect." });
  }

  // Hash new password server-side with salted scrypt
  const passwordHash = await hashPassword(newPassword);
  const passwordVersion = String(Date.now());

  try {
    await postToAppsScript(config.appsScriptUrl, {
      action: "setAdminPasswordHash",
      apiSecret: config.appsScriptSecret,
      cafe_id: session.cafeId,
      passwordHash,
      passwordVersion,
    });
  } catch (err) {
    return sendJson(res, err.statusCode || 502, {
      success: false,
      error: err.message || "Failed to save new password.",
    });
  }

  // Clear current session cookie so admin must re-authenticate with the new password
  return sendJson(
    res,
    200,
    {
      success: true,
      message: "Password updated. Please sign in again with your new password.",
    },
    { "Set-Cookie": buildClearSessionCookie(req) }
  );
};
