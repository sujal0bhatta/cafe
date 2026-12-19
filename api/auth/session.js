const {
  buildClearSessionCookie,
  fetchStoredPasswordState,
  getAuthenticatedSession,
  getRequiredConfig,
  sendJson,
} = require("../_lib/auth");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return sendJson(res, 405, { success: false, error: "Method not allowed" }, { Allow: "GET" });
  }

  const session = getAuthenticatedSession(req);
  if (!session) {
    return sendJson(res, 401, { authenticated: false });
  }

  // Verify session password version so sessions issued before a password change are invalidated
  const config = getRequiredConfig();
  if (config.appsScriptUrl && config.appsScriptSecret) {
    try {
      const storedState = await fetchStoredPasswordState(config);
      const tokenVersion = String(session.pwv || "env");
      if (tokenVersion !== storedState.passwordVersion) {
        return sendJson(
          res,
          401,
          { authenticated: false, error: "Session invalidated after password change." },
          { "Set-Cookie": buildClearSessionCookie(req) }
        );
      }
    } catch {
      return sendJson(res, 502, {
        authenticated: false,
        error: "Unable to verify session with backend.",
      });
    }
  }

  return sendJson(res, 200, {
    authenticated: true,
    cafeId: session.cafeId,
  });
};
