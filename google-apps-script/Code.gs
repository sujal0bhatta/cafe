/**
 * Google Apps Script Web App Backend for Cafe QR Menu
 * Sheet name: "Menu"
 * Columns: id | cafe_id | name | category | price | image | available
 *
 * REQUIRED SCRIPT PROPERTIES (Project Settings -> Script Properties):
 *   APPS_SCRIPT_SECRET : Long random secret matching Vercel env APPS_SCRIPT_SECRET
 *   ALLOWED_CAFE_ID    : Optional (e.g. "cafe001") to lock writes to one cafe
 */

var SHEET_NAME = "Menu";
var REQUIRED_COLUMNS = ["id", "cafe_id", "name", "category", "price", "image", "available"];

/**
 * Public read-only endpoint preserved for the customer QR menu.
 * Returns: { success: true, data: [...] }
 */
function doGet(e) {
  try {
    var sheet = getMenuSheet_();
    var rows = readAllMenuRows_(sheet);
    var filterCafeId = e && e.parameter && e.parameter.cafe_id ? String(e.parameter.cafe_id).trim() : "";

    var items = rows
      .filter(function (entry) {
        if (!entry.item.name) return false;
        if (filterCafeId && entry.item.cafe_id !== filterCafeId) return false;
        return true;
      })
      .map(function (entry) {
        return entry.item;
      });

    return jsonResponse_({ success: true, data: items });
  } catch (err) {
    return jsonResponse_({ success: false, error: err.message || "Failed to read menu" });
  }
}

/**
 * Protected write endpoint for server-to-server calls from Vercel API functions.
 * Expects JSON body: { action, apiSecret, cafe_id, id?, item?, available? }
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (lockErr) {
    return jsonResponse_({
      success: false,
      statusCode: 503,
      error: "Server is busy. Please try again.",
    });
  }

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ success: false, statusCode: 400, error: "Empty request body" });
    }

    var payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return jsonResponse_({ success: false, statusCode: 400, error: "Invalid JSON payload" });
    }

    // 1. Server-to-server secret verification (Script Properties)
    var props = PropertiesService.getScriptProperties();
    var expectedSecret = props.getProperty("APPS_SCRIPT_SECRET");
    if (!expectedSecret) {
      return jsonResponse_({
        success: false,
        statusCode: 500,
        error: "APPS_SCRIPT_SECRET is not configured in Script Properties",
      });
    }

    if (!payload.apiSecret || !constantTimeEquals_(String(payload.apiSecret), String(expectedSecret))) {
      return jsonResponse_({
        success: false,
        statusCode: 401,
        error: "Unauthorized: invalid API secret",
      });
    }

    // 2. Verify cafe_id authorization
    var cafeId = String(payload.cafe_id || "").trim();
    if (!cafeId) {
      return jsonResponse_({ success: false, statusCode: 400, error: "Missing cafe_id" });
    }

    var allowedCafeId = String(props.getProperty("ALLOWED_CAFE_ID") || "").trim();
    if (allowedCafeId && cafeId !== allowedCafeId) {
      return jsonResponse_({
        success: false,
        statusCode: 403,
        error: "Forbidden: unauthorized cafe_id",
      });
    }

    var action = String(payload.action || "").trim().toLowerCase();

    if (action === "getadminpasswordhash") {
      return handleGetAdminPasswordHash_(props, cafeId);
    }
    if (action === "setadminpasswordhash") {
      return handleSetAdminPasswordHash_(props, cafeId, payload);
    }

    var sheet = getMenuSheet_();
    var headerMap = getHeaderMap_(sheet);

    if (action === "create") {
      return handleCreate_(sheet, headerMap, cafeId, payload.item);
    }
    if (action === "update") {
      return handleUpdate_(sheet, headerMap, cafeId, payload.id, payload.item);
    }
    if (action === "toggle") {
      return handleToggle_(sheet, headerMap, cafeId, payload.id, payload.available);
    }
    if (action === "delete") {
      return handleDelete_(sheet, headerMap, cafeId, payload.id);
    }

    return jsonResponse_({ success: false, statusCode: 400, error: "Unsupported action" });
  } catch (err) {
    return jsonResponse_({
      success: false,
      statusCode: 500,
      error: err.message || "Internal script error",
    });
  } finally {
    lock.releaseLock();
  }
}

function handleGetAdminPasswordHash_(props, cafeId) {
  if (!/^[a-zA-Z0-9_-]{1,50}$/.test(cafeId)) {
    return jsonResponse_({ success: false, statusCode: 400, error: "Invalid cafe_id format" });
  }

  var hash = props.getProperty("ADMIN_PASSWORD_HASH_" + cafeId);
  var version = props.getProperty("ADMIN_PASSWORD_VERSION_" + cafeId);

  if (hash) {
    return jsonResponse_({
      success: true,
      data: {
        hasPasswordHash: true,
        passwordHash: String(hash),
        passwordVersion: String(version || "custom"),
      },
    });
  }

  return jsonResponse_({
    success: true,
    data: {
      hasPasswordHash: false,
      passwordHash: null,
      passwordVersion: "env",
    },
  });
}

function handleSetAdminPasswordHash_(props, cafeId, payload) {
  if (!/^[a-zA-Z0-9_-]{1,50}$/.test(cafeId)) {
    return jsonResponse_({ success: false, statusCode: 400, error: "Invalid cafe_id format" });
  }

  var passwordHash = String(payload.passwordHash || "").trim();
  var parts = passwordHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt" || !parts[1] || !parts[2]) {
    return jsonResponse_({ success: false, statusCode: 400, error: "Invalid password hash format" });
  }

  var passwordVersion = String(payload.passwordVersion || new Date().getTime()).trim();
  props.setProperty("ADMIN_PASSWORD_HASH_" + cafeId, passwordHash);
  props.setProperty("ADMIN_PASSWORD_VERSION_" + cafeId, passwordVersion);

  return jsonResponse_({
    success: true,
    data: {
      updated: true,
      cafe_id: cafeId,
      passwordVersion: passwordVersion,
    },
  });
}

function handleCreate_(sheet, headerMap, cafeId, rawItem) {
  var validated = validateItemPayload_(rawItem);
  if (!validated.valid) {
    return jsonResponse_({ success: false, statusCode: 400, error: validated.error });
  }

  var existingRows = readAllMenuRows_(sheet);
  var maxId = 0;
  for (var i = 0; i < existingRows.length; i++) {
    var rowId = Number(existingRows[i].item.id);
    if (!isNaN(rowId) && rowId > maxId) {
      maxId = rowId;
    }
  }

  var newItem = {
    id: maxId + 1,
    cafe_id: cafeId,
    name: validated.item.name,
    category: validated.item.category,
    price: validated.item.price,
    image: validated.item.image,
    available: validated.item.available,
  };

  var width = sheet.getLastColumn();
  var rowValues = new Array(width);
  for (var c = 0; c < width; c++) {
    rowValues[c] = "";
  }
  rowValues[headerMap.id] = newItem.id;
  rowValues[headerMap.cafe_id] = newItem.cafe_id;
  rowValues[headerMap.name] = newItem.name;
  rowValues[headerMap.category] = newItem.category;
  rowValues[headerMap.price] = newItem.price;
  rowValues[headerMap.image] = newItem.image;
  rowValues[headerMap.available] = newItem.available;

  sheet.appendRow(rowValues);
  return jsonResponse_({ success: true, data: newItem });
}

function handleUpdate_(sheet, headerMap, cafeId, rawId, rawItem) {
  var id = Number(rawId);
  if (!isFinite(id) || id <= 0) {
    return jsonResponse_({ success: false, statusCode: 400, error: "Invalid item id" });
  }

  var validated = validateItemPayload_(rawItem);
  if (!validated.valid) {
    return jsonResponse_({ success: false, statusCode: 400, error: validated.error });
  }

  var match = findRowById_(sheet, id);
  if (!match) {
    return jsonResponse_({ success: false, statusCode: 404, error: "Item not found" });
  }
  if (match.item.cafe_id !== cafeId) {
    return jsonResponse_({
      success: false,
      statusCode: 403,
      error: "Forbidden: item does not belong to this cafe",
    });
  }

  var rowNum = match.rowNumber;
  sheet.getRange(rowNum, headerMap.name + 1).setValue(validated.item.name);
  sheet.getRange(rowNum, headerMap.category + 1).setValue(validated.item.category);
  sheet.getRange(rowNum, headerMap.price + 1).setValue(validated.item.price);
  sheet.getRange(rowNum, headerMap.image + 1).setValue(validated.item.image);
  sheet.getRange(rowNum, headerMap.available + 1).setValue(validated.item.available);

  return jsonResponse_({
    success: true,
    data: {
      id: id,
      cafe_id: cafeId,
      name: validated.item.name,
      category: validated.item.category,
      price: validated.item.price,
      image: validated.item.image,
      available: validated.item.available,
    },
  });
}

function handleToggle_(sheet, headerMap, cafeId, rawId, rawAvailable) {
  var id = Number(rawId);
  if (!isFinite(id) || id <= 0) {
    return jsonResponse_({ success: false, statusCode: 400, error: "Invalid item id" });
  }

  var match = findRowById_(sheet, id);
  if (!match) {
    return jsonResponse_({ success: false, statusCode: 404, error: "Item not found" });
  }
  if (match.item.cafe_id !== cafeId) {
    return jsonResponse_({
      success: false,
      statusCode: 403,
      error: "Forbidden: item does not belong to this cafe",
    });
  }

  var nextAvailable = parseBoolean_(rawAvailable);
  sheet.getRange(match.rowNumber, headerMap.available + 1).setValue(nextAvailable);

  match.item.available = nextAvailable;
  return jsonResponse_({ success: true, data: match.item });
}

function handleDelete_(sheet, headerMap, cafeId, rawId) {
  var id = Number(rawId);
  if (!isFinite(id) || id <= 0) {
    return jsonResponse_({ success: false, statusCode: 400, error: "Invalid item id" });
  }

  var match = findRowById_(sheet, id);
  if (!match) {
    return jsonResponse_({ success: false, statusCode: 404, error: "Item not found" });
  }
  if (match.item.cafe_id !== cafeId) {
    return jsonResponse_({
      success: false,
      statusCode: 403,
      error: "Forbidden: item does not belong to this cafe",
    });
  }

  sheet.deleteRow(match.rowNumber);
  return jsonResponse_({ success: true, data: { id: id, deleted: true } });
}

function validateItemPayload_(rawItem) {
  if (!rawItem || typeof rawItem !== "object") {
    return { valid: false, error: "Missing item object" };
  }

  var name = String(rawItem.name || "").trim();
  if (!name || name.length > 100) {
    return { valid: false, error: "Item name must be 1-100 characters" };
  }

  var category = String(rawItem.category || "").trim();
  if (!category || category.length > 60) {
    return { valid: false, error: "Category must be 1-60 characters" };
  }

  var price = Number(rawItem.price);
  if (!isFinite(price) || price < 0 || price > 1000000) {
    return { valid: false, error: "Price must be a non-negative number" };
  }
  price = Math.round(price * 100) / 100;

  var image = String(rawItem.image || "").trim();
  if (image.length > 500) {
    return { valid: false, error: "Image URL is too long" };
  }
  if (image && !/^(https?:\/\/|images\/|\/images\/)/i.test(image)) {
    return { valid: false, error: "Image URL must start with https://, http://, or images/" };
  }

  return {
    valid: true,
    item: {
      name: name,
      category: category,
      price: price,
      image: image,
      available: parseBoolean_(rawItem.available),
    },
  };
}

function getMenuSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    throw new Error('Sheet "' + SHEET_NAME + '" was not found');
  }
  return sheet;
}

function getHeaderMap_(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) {
    throw new Error("Menu sheet has no header row");
  }
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    var key = String(headers[i] || "").trim();
    if (key) map[key] = i;
  }
  for (var j = 0; j < REQUIRED_COLUMNS.length; j++) {
    if (map[REQUIRED_COLUMNS[j]] === undefined) {
      throw new Error("Missing required column: " + REQUIRED_COLUMNS[j]);
    }
  }
  return map;
}

function readAllMenuRows_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  var headerMap = getHeaderMap_(sheet);
  var values = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  var rows = [];

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var idVal = row[headerMap.id];
    var idNum = Number(idVal);
    var item = {
      id: idVal !== "" && !isNaN(idNum) ? idNum : String(idVal || ""),
      cafe_id: String(row[headerMap.cafe_id] || "").trim(),
      name: String(row[headerMap.name] || "").trim(),
      category: String(row[headerMap.category] || "").trim(),
      price: Number(row[headerMap.price]) || 0,
      image: String(row[headerMap.image] || "").trim(),
      available: parseBoolean_(row[headerMap.available]),
    };

    if (!item.name && !item.id) continue;
    rows.push({ rowNumber: i + 2, item: item });
  }
  return rows;
}

function findRowById_(sheet, targetId) {
  var rows = readAllMenuRows_(sheet);
  for (var i = 0; i < rows.length; i++) {
    if (Number(rows[i].item.id) === Number(targetId)) {
      return rows[i];
    }
  }
  return null;
}

function parseBoolean_(val) {
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  var s = String(val || "").trim().toLowerCase();
  if (!s) return true;
  return s !== "false" && s !== "0" && s !== "no" && s !== "sold out" && s !== "unavailable";
}

function constantTimeEquals_(a, b) {
  var maxLen = Math.max(a.length, b.length);
  var diff = a.length ^ b.length;
  for (var i = 0; i < maxLen; i++) {
    var ca = i < a.length ? a.charCodeAt(i) : 0;
    var cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
