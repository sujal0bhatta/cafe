const { buildClearSessionCookie, sendJson } = require("../_lib/auth");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return sendJson(res, 405, { success: false, error: "Method not allowed" }, { Allow: "POST" });
  }

  return sendJson(
    res,
    200,
    { success: true },
    { "Set-Cookie": buildClearSessionCookie(req) }
  );
};
