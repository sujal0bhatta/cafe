// =============================================================
// MENU DATA LOADER (Google Sheets via Apps Script Web App)
// =============================================================
// Fetches live menu data from the configured Apps Script URL
// so edits in Google Sheets appear on refresh with no redeploy.
// =============================================================

import { CAFE_CONFIG } from "./config.js";

function parseAvailability(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (!normalized) return true;
    return !["false", "no", "0", "sold out", "unavailable"].includes(normalized);
  }
  return true;
}

export function normalizeMenuItem(raw, index = 0) {
  if (!raw || typeof raw !== "object") return null;

  const name = String(raw.name ?? "").trim();
  if (!name) return null;

  const numericId = Number(raw.id);
  const id =
    raw.id !== undefined && raw.id !== "" && Number.isFinite(numericId)
      ? numericId
      : String(raw.id ?? raw.cafe_id ?? index + 1);

  const parsedPrice = Number(raw.price);
  const price = Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : 0;

  return {
    id,
    cafe_id: raw.cafe_id ? String(raw.cafe_id).trim() : "",
    name,
    category: String(raw.category ?? "Menu").trim() || "Menu",
    price,
    image: String(raw.image ?? "").trim(),
    available: parseAvailability(raw.available),
  };
}

export async function fetchMenu(apiUrl = CAFE_CONFIG.menuApiUrl) {
  if (!apiUrl) {
    throw new Error("Missing menuApiUrl in config.js");
  }

  // Append a timestamp query param (and omit custom headers) so browser
  // fetch follows the Apps Script 302 redirect cleanly without CORS preflight.
  const requestUrl = new URL(apiUrl);
  requestUrl.searchParams.set("_t", String(Date.now()));

  const response = await fetch(requestUrl.toString(), {
    method: "GET",
    redirect: "follow",
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Menu API returned HTTP ${response.status}`);
  }

  const payload = await response.json();
  if (payload && payload.success === false) {
    throw new Error(payload.error || "Menu API reported an error");
  }

  const rows = Array.isArray(payload) ? payload : payload?.data;
  if (!Array.isArray(rows)) {
    throw new Error("Unexpected menu JSON format from Apps Script");
  }

  return rows
    .map((row, index) => normalizeMenuItem(row, index))
    .filter(Boolean);
}
