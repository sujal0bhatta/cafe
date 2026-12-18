const { getAuthenticatedSession, sendJson } = require("../_lib/auth");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return sendJson(res, 405, { success: false, error: "Method not allowed" }, { Allow: "GET" });
  }

  const session = getAuthenticatedSession(req);
  if (!session) {
    return sendJson(res, 401, { authenticated: false });
  }

  return sendJson(res, 200, {
    authenticated: true,
    cafeId: session.cafeId,
  });
};
