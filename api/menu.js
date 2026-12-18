const {
  fetchAppsScriptMenu,
  getRequiredConfig,
  parseAvailability,
  postToAppsScript,
  readJsonBody,
  requireAdminSession,
  sendJson,
  validateItemInput,
} = require("./_lib/auth");

module.exports = async function handler(req, res) {
  const session = requireAdminSession(req, res);
  if (!session) return;

  const config = getRequiredConfig();
  if (!config.appsScriptUrl) {
    return sendJson(res, 500, {
      success: false,
      error: "APPS_SCRIPT_URL is not configured on the server.",
    });
  }

  // Strictly use the authorized cafeId from the verified server session
  const cafeId = session.cafeId;

  if (req.method === "GET") {
    try {
      const allRows = await fetchAppsScriptMenu(config.appsScriptUrl);
      const ownedItems = allRows
        .filter((row) => String(row.cafe_id || "").trim() === cafeId)
        .map((row) => ({
          id: Number.isFinite(Number(row.id)) ? Number(row.id) : String(row.id),
          cafe_id: String(row.cafe_id || "").trim(),
          name: String(row.name || "").trim(),
          category: String(row.category || "Menu").trim(),
          price: Number(row.price) || 0,
          image: String(row.image || "").trim(),
          available: parseAvailability(row.available),
        }));

      const otherCafeCount = allRows.length - ownedItems.length;

      return sendJson(res, 200, {
        success: true,
        cafeId,
        data: ownedItems,
        otherCafeCount,
      });
    } catch (err) {
      return sendJson(res, 502, {
        success: false,
        error: err.message || "Failed to fetch menu from Google Sheets.",
      });
    }
  }

  if (!config.appsScriptSecret) {
    return sendJson(res, 500, {
      success: false,
      error: "APPS_SCRIPT_SECRET is not configured on the server.",
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { success: false, error: err.message });
  }

  if (req.method === "POST") {
    const check = validateItemInput(body, { partial: false });
    if (!check.valid) {
      return sendJson(res, 400, { success: false, error: check.errors[0], errors: check.errors });
    }

    try {
      const result = await postToAppsScript(config.appsScriptUrl, {
        action: "create",
        apiSecret: config.appsScriptSecret,
        cafe_id: cafeId,
        item: check.item,
      });
      return sendJson(res, 201, result);
    } catch (err) {
      return sendJson(res, err.statusCode || 502, { success: false, error: err.message });
    }
  }

  if (req.method === "PUT" || req.method === "PATCH") {
    const id = Number(body.id);
    if (!Number.isFinite(id) || id <= 0) {
      return sendJson(res, 400, { success: false, error: "A valid numeric item id is required." });
    }

    const isToggleOnly =
      req.method === "PATCH" &&
      body.available !== undefined &&
      body.name === undefined &&
      body.category === undefined &&
      body.price === undefined &&
      body.image === undefined;

    if (isToggleOnly) {
      try {
        const result = await postToAppsScript(config.appsScriptUrl, {
          action: "toggle",
          apiSecret: config.appsScriptSecret,
          cafe_id: cafeId,
          id,
          available: parseAvailability(body.available),
        });
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, err.statusCode || 502, { success: false, error: err.message });
      }
    }

    const check = validateItemInput(body, { partial: false });
    if (!check.valid) {
      return sendJson(res, 400, { success: false, error: check.errors[0], errors: check.errors });
    }

    try {
      const result = await postToAppsScript(config.appsScriptUrl, {
        action: "update",
        apiSecret: config.appsScriptSecret,
        cafe_id: cafeId,
        id,
        item: check.item,
      });
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, err.statusCode || 502, { success: false, error: err.message });
    }
  }

  if (req.method === "DELETE") {
    const urlObj = new URL(req.url || "/api/menu", "http://localhost");
    const rawId = body?.id ?? urlObj.searchParams.get("id");
    const id = Number(rawId);
    if (!Number.isFinite(id) || id <= 0) {
      return sendJson(res, 400, { success: false, error: "A valid numeric item id is required." });
    }

    try {
      const result = await postToAppsScript(config.appsScriptUrl, {
        action: "delete",
        apiSecret: config.appsScriptSecret,
        cafe_id: cafeId,
        id,
      });
      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, err.statusCode || 502, { success: false, error: err.message });
    }
  }

  return sendJson(
    res,
    405,
    { success: false, error: "Method not allowed" },
    { Allow: "GET, POST, PUT, PATCH, DELETE" }
  );
};
