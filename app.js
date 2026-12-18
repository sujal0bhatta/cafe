import { CAFE_CONFIG } from "./config.js";
import { fetchMenu } from "./menu.js";

const STORAGE_KEY = "cafe_qr_menu_cart_v1";

// DOM references
const cafeNameEl = document.getElementById("cafe-name");
const tableBadgeEl = document.getElementById("table-badge");
const searchInputEl = document.getElementById("search-input");
const clearSearchBtn = document.getElementById("clear-search-btn");
const categoryTabsEl = document.getElementById("category-tabs");
const resultsCountEl = document.getElementById("results-count");
const menuListEl = document.getElementById("menu-list");
const menuLoadingEl = document.getElementById("menu-loading");
const menuErrorEl = document.getElementById("menu-error");
const menuErrorDetailEl = document.getElementById("menu-error-detail");
const retryMenuBtn = document.getElementById("retry-menu-btn");
const emptyStateEl = document.getElementById("empty-state");
const resetFiltersBtn = document.getElementById("reset-filters-btn");

const cartBarWrapEl = document.getElementById("cart-bar-wrap");
const openCartBtn = document.getElementById("open-cart-btn");
const cartBarCountEl = document.getElementById("cart-bar-count");
const cartBarTotalEl = document.getElementById("cart-bar-total");

const cartBackdropEl = document.getElementById("cart-backdrop");
const cartDrawerEl = document.getElementById("cart-drawer");
const cartTableLabelEl = document.getElementById("cart-table-label");
const closeCartBtn = document.getElementById("close-cart-btn");
const clearCartBtn = document.getElementById("clear-cart-btn");
const cartItemsListEl = document.getElementById("cart-items-list");
const cartEmptyMsgEl = document.getElementById("cart-empty-msg");
const browseMenuBtn = document.getElementById("browse-menu-btn");
const cartNoteGroupEl = document.getElementById("cart-note-group");
const orderNoteEl = document.getElementById("order-note");
const cartDrawerFooterEl = document.getElementById("cart-drawer-footer");
const cartDrawerTotalEl = document.getElementById("cart-drawer-total");
const whatsappOrderBtn = document.getElementById("whatsapp-order-btn");

// Live menu data populated from Google Sheets via menu.js
let menuItems = [];
let menuById = new Map();

const state = {
  tableNumber: readTableFromUrl(),
  activeCategory: "All",
  searchQuery: "",
  quantities: {},
  note: "",
  isLoading: false,
  loadError: null,
};

// -------------------------------------------------------------
// Initialization & Live Data Loading
// -------------------------------------------------------------
async function init() {
  applyConfig();
  renderTableBadge();
  bindEvents();
  await loadMenu();
}

async function loadMenu() {
  state.isLoading = true;
  state.loadError = null;
  menuLoadingEl.hidden = false;
  menuErrorEl.hidden = true;
  emptyStateEl.hidden = true;
  menuListEl.replaceChildren();
  resultsCountEl.textContent = "Loading menu...";

  try {
    const items = await fetchMenu();
    menuItems = items;
    menuById = new Map(menuItems.map((item) => [String(item.id), item]));

    state.isLoading = false;
    menuLoadingEl.hidden = true;

    // Validate stored cart against live Google Sheets availability/items
    loadCartFromStorage();

    // Reset active category if it no longer exists in the live sheet
    const categories = getCategories();
    if (!categories.includes(state.activeCategory)) {
      state.activeCategory = "All";
    }

    renderCategoryTabs();
    renderMenu();
    updateCartUI();
  } catch (err) {
    state.isLoading = false;
    state.loadError = err;
    menuLoadingEl.hidden = true;
    menuErrorEl.hidden = false;
    resultsCountEl.textContent = "";
    menuErrorDetailEl.textContent =
      "Unable to reach the live menu right now. Please tap below to retry.";
  }
}

function applyConfig() {
  const name = CAFE_CONFIG.cafeName || "Cafe Menu";
  cafeNameEl.textContent = name;
  document.title = state.tableNumber
    ? `${name} — Table ${state.tableNumber}`
    : name;
}

function readTableFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("table");
  return raw ? raw.trim() : "";
}

function renderTableBadge() {
  if (state.tableNumber) {
    tableBadgeEl.textContent = `Table ${state.tableNumber}`;
    cartTableLabelEl.textContent = `Table ${state.tableNumber}`;
  } else {
    tableBadgeEl.textContent = "Counter Order";
    cartTableLabelEl.textContent = "Counter / Takeaway";
  }
}

// -------------------------------------------------------------
// LocalStorage Persistence
// -------------------------------------------------------------
function loadCartFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;

    const parsed = JSON.parse(raw);
    const savedQty = parsed?.quantities || {};
    const validQuantities = {};

    for (const [idKey, qty] of Object.entries(savedQty)) {
      const item = menuById.get(String(idKey));
      if (item && item.available !== false && Number.isInteger(qty) && qty > 0) {
        validQuantities[String(item.id)] = qty;
      }
    }

    state.quantities = validQuantities;
    state.note = typeof parsed?.note === "string" ? parsed.note : "";
    orderNoteEl.value = state.note;
  } catch {
    state.quantities = {};
    state.note = "";
  }
}

function saveCartToStorage() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        quantities: state.quantities,
        note: state.note,
      })
    );
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}

// -------------------------------------------------------------
// Formatting Helpers
// -------------------------------------------------------------
function formatNumber(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function formatPrice(value) {
  const currency = CAFE_CONFIG.currency || "";
  return `${currency}${formatNumber(value)}`;
}

// -------------------------------------------------------------
// Categories & Filtering
// -------------------------------------------------------------
function getCategories() {
  const unique = new Set();
  for (const item of menuItems) {
    if (item.category) unique.add(item.category);
  }
  return ["All", ...unique];
}

function renderCategoryTabs() {
  const categories = getCategories();
  categoryTabsEl.replaceChildren();

  for (const category of categories) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "category-tab";
    if (category === state.activeCategory) {
      btn.classList.add("active");
    }
    btn.textContent = category;
    btn.setAttribute("aria-pressed", String(category === state.activeCategory));

    btn.addEventListener("click", () => {
      state.activeCategory = category;
      renderCategoryTabs();
      renderMenu();
    });

    categoryTabsEl.appendChild(btn);
  }
}

function getFilteredItems() {
  const query = state.searchQuery.trim().toLowerCase();

  return menuItems.filter((item) => {
    const matchesCategory =
      state.activeCategory === "All" || item.category === state.activeCategory;
    if (!matchesCategory) return false;

    if (!query) return true;
    const nameMatch = item.name.toLowerCase().includes(query);
    const catMatch = (item.category || "").toLowerCase().includes(query);
    return nameMatch || catMatch;
  });
}

// -------------------------------------------------------------
// Menu Rendering
// -------------------------------------------------------------
function createPlaceholderElement() {
  const placeholder = document.createElement("div");
  placeholder.className = "menu-thumb-placeholder";
  placeholder.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
      <path d="M4 10h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-5Z"></path>
      <path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16"></path>
      <path d="M8 4c0 1.2-1 1.8-1 3"></path>
      <path d="M12 4c0 1.2-1 1.8-1 3"></path>
    </svg>
    <span>No photo</span>
  `;
  return placeholder;
}

function createThumbElement(item) {
  const thumb = document.createElement("div");
  thumb.className = "menu-thumb";

  if (item.image) {
    const img = document.createElement("img");
    img.src = item.image;
    img.alt = item.name;
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("error", () => {
      img.remove();
      thumb.prepend(createPlaceholderElement());
    });
    thumb.appendChild(img);
  } else {
    thumb.appendChild(createPlaceholderElement());
  }

  if (item.available === false) {
    const soldBadge = document.createElement("span");
    soldBadge.className = "sold-out-pill";
    soldBadge.textContent = "Sold out";
    thumb.appendChild(soldBadge);
  }

  return thumb;
}

function buildCardActionControl(item) {
  if (item.available === false) {
    const disabledBtn = document.createElement("button");
    disabledBtn.type = "button";
    disabledBtn.className = "sold-out-btn";
    disabledBtn.disabled = true;
    disabledBtn.textContent = "Sold out";
    return disabledBtn;
  }

  const key = String(item.id);
  const qty = state.quantities[key] || 0;

  if (qty === 0) {
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "add-btn";
    addBtn.textContent = "+ Add";
    addBtn.setAttribute("aria-label", `Add ${item.name} to cart`);
    addBtn.addEventListener("click", () => setItemQuantity(key, 1));
    return addBtn;
  }

  const stepper = document.createElement("div");
  stepper.className = "qty-stepper";

  const minusBtn = document.createElement("button");
  minusBtn.type = "button";
  minusBtn.className = "qty-btn";
  minusBtn.textContent = "−";
  minusBtn.setAttribute("aria-label", `Decrease quantity of ${item.name}`);
  minusBtn.addEventListener("click", () => setItemQuantity(key, qty - 1));

  const qtySpan = document.createElement("span");
  qtySpan.className = "qty-value";
  qtySpan.textContent = String(qty);

  const plusBtn = document.createElement("button");
  plusBtn.type = "button";
  plusBtn.className = "qty-btn";
  plusBtn.textContent = "+";
  plusBtn.setAttribute("aria-label", `Increase quantity of ${item.name}`);
  plusBtn.addEventListener("click", () => setItemQuantity(key, qty + 1));

  stepper.append(minusBtn, qtySpan, plusBtn);
  return stepper;
}

function updateCardControlInPlace(itemId) {
  const key = String(itemId);
  const slot = menuListEl.querySelector(`[data-action-for="${key}"]`);
  const item = menuById.get(key);
  if (!slot || !item) return;
  slot.replaceChildren(buildCardActionControl(item));
}

function renderMenu() {
  if (state.isLoading || state.loadError) return;

  const filtered = getFilteredItems();
  menuListEl.replaceChildren();

  resultsCountEl.textContent =
    filtered.length === 1 ? "1 item" : `${filtered.length} items`;

  if (filtered.length === 0) {
    emptyStateEl.hidden = false;
    return;
  }

  emptyStateEl.hidden = true;
  const fragment = document.createDocumentFragment();

  for (const item of filtered) {
    const card = document.createElement("article");
    card.className = "menu-card";
    if (item.available === false) {
      card.classList.add("sold-out");
    }

    const thumb = createThumbElement(item);

    const body = document.createElement("div");
    body.className = "menu-card-body";

    const top = document.createElement("div");
    top.className = "menu-card-top";

    const catTag = document.createElement("span");
    catTag.className = "menu-category-tag";
    catTag.textContent = item.category || "Menu";

    const title = document.createElement("h2");
    title.className = "menu-item-name";
    title.textContent = item.name;

    top.append(catTag, title);

    const bottom = document.createElement("div");
    bottom.className = "menu-card-bottom";

    const price = document.createElement("span");
    price.className = "menu-item-price";
    price.textContent = formatPrice(item.price);

    const actionSlot = document.createElement("div");
    actionSlot.className = "card-action-slot";
    actionSlot.dataset.actionFor = String(item.id);
    actionSlot.appendChild(buildCardActionControl(item));

    bottom.append(price, actionSlot);
    body.append(top, bottom);
    card.append(thumb, body);
    fragment.appendChild(card);
  }

  menuListEl.appendChild(fragment);
}

// -------------------------------------------------------------
// Cart State & Rendering
// -------------------------------------------------------------
function setItemQuantity(itemId, nextQty) {
  const key = String(itemId);
  const item = menuById.get(key);
  if (!item || item.available === false) return;

  if (nextQty <= 0) {
    delete state.quantities[key];
  } else {
    state.quantities[key] = nextQty;
  }

  saveCartToStorage();
  updateCardControlInPlace(key);
  updateCartUI();
}

function clearCart() {
  const previousIds = Object.keys(state.quantities);
  state.quantities = {};
  state.note = "";
  orderNoteEl.value = "";
  saveCartToStorage();

  for (const id of previousIds) {
    updateCardControlInPlace(id);
  }
  updateCartUI();
}

function getCartSummary() {
  const entries = [];
  let totalCount = 0;
  let totalAmount = 0;

  for (const item of menuItems) {
    const qty = state.quantities[String(item.id)] || 0;
    if (qty > 0 && item.available !== false) {
      const lineTotal = item.price * qty;
      entries.push({ item, qty, lineTotal });
      totalCount += qty;
      totalAmount += lineTotal;
    }
  }

  return { entries, totalCount, totalAmount };
}

function updateCartUI() {
  const { entries, totalCount, totalAmount } = getCartSummary();

  // Bottom sticky bar
  if (totalCount > 0) {
    cartBarWrapEl.hidden = false;
    cartBarCountEl.textContent =
      totalCount === 1 ? "1 item" : `${totalCount} items`;
    cartBarTotalEl.textContent = formatPrice(totalAmount);
  } else {
    cartBarWrapEl.hidden = true;
  }

  // Cart drawer contents
  cartItemsListEl.replaceChildren();
  const hasItems = entries.length > 0;
  cartEmptyMsgEl.hidden = hasItems;
  cartNoteGroupEl.hidden = !hasItems;
  cartDrawerFooterEl.hidden = !hasItems;
  clearCartBtn.hidden = !hasItems;

  if (!hasItems) return;

  for (const { item, qty, lineTotal } of entries) {
    const key = String(item.id);
    const li = document.createElement("li");
    li.className = "cart-item-row";

    const info = document.createElement("div");
    info.className = "cart-item-info";

    const name = document.createElement("p");
    name.className = "cart-item-name";
    name.textContent = item.name;

    const meta = document.createElement("p");
    meta.className = "cart-item-meta";
    meta.textContent = `${formatPrice(item.price)} × ${qty} = ${formatPrice(lineTotal)}`;

    info.append(name, meta);

    const controls = document.createElement("div");
    controls.className = "cart-item-controls";

    const stepper = document.createElement("div");
    stepper.className = "cart-stepper";

    const minusBtn = document.createElement("button");
    minusBtn.type = "button";
    minusBtn.className = "cart-qty-btn";
    minusBtn.textContent = "−";
    minusBtn.setAttribute("aria-label", `Decrease quantity of ${item.name}`);
    minusBtn.addEventListener("click", () => setItemQuantity(key, qty - 1));

    const qtyNum = document.createElement("span");
    qtyNum.className = "cart-qty-num";
    qtyNum.textContent = String(qty);

    const plusBtn = document.createElement("button");
    plusBtn.type = "button";
    plusBtn.className = "cart-qty-btn";
    plusBtn.textContent = "+";
    plusBtn.setAttribute("aria-label", `Increase quantity of ${item.name}`);
    plusBtn.addEventListener("click", () => setItemQuantity(key, qty + 1));

    stepper.append(minusBtn, qtyNum, plusBtn);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "remove-item-btn";
    removeBtn.setAttribute("aria-label", `Remove ${item.name} from cart`);
    removeBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="M3 6h18"></path>
        <path d="M8 6V4h8v2"></path>
        <path d="M19 6l-1 14H6L5 6"></path>
      </svg>
    `;
    removeBtn.addEventListener("click", () => setItemQuantity(key, 0));

    controls.append(stepper, removeBtn);
    li.append(info, controls);
    cartItemsListEl.appendChild(li);
  }

  cartDrawerTotalEl.textContent = formatPrice(totalAmount);
}

// -------------------------------------------------------------
// Cart Drawer Open / Close
// -------------------------------------------------------------
function openCartDrawer() {
  cartBackdropEl.hidden = false;
  cartDrawerEl.hidden = false;
  document.body.classList.add("drawer-open");
  closeCartBtn.focus();
}

function closeCartDrawer() {
  cartBackdropEl.hidden = true;
  cartDrawerEl.hidden = true;
  document.body.classList.remove("drawer-open");
}

// -------------------------------------------------------------
// WhatsApp Order Builder
// -------------------------------------------------------------
function buildWhatsAppMessage() {
  const { entries, totalAmount } = getCartSummary();
  if (entries.length === 0) return "";

  const header = state.tableNumber
    ? `New Order - Table ${state.tableNumber}`
    : "New Order - Counter";

  const lines = [header];

  entries.forEach(({ item, qty, lineTotal }, index) => {
    lines.push(`${index + 1}) ${qty} x ${item.name} - ${formatNumber(lineTotal)}`);
  });

  const note = state.note.trim();
  if (note) {
    lines.push(`Note: ${note}`);
  }

  lines.push(`Total: ${formatNumber(totalAmount)}`);
  return lines.join("\n");
}

function sendOrderOnWhatsApp() {
  const message = buildWhatsAppMessage();
  if (!message) return;

  const cleanNumber = String(CAFE_CONFIG.whatsappNumber || "").replace(/\D/g, "");
  if (!cleanNumber) {
    alert("Cafe WhatsApp number is not configured yet in config.js.");
    return;
  }

  const url = `https://wa.me/${cleanNumber}?text=${encodeURIComponent(message)}`;
  const win = window.open(url, "_blank", "noopener,noreferrer");
  if (!win) {
    window.location.href = url;
  }
}

// -------------------------------------------------------------
// Event Listeners
// -------------------------------------------------------------
function bindEvents() {
  searchInputEl.addEventListener("input", () => {
    state.searchQuery = searchInputEl.value;
    clearSearchBtn.hidden = state.searchQuery.length === 0;
    renderMenu();
  });

  clearSearchBtn.addEventListener("click", () => {
    state.searchQuery = "";
    searchInputEl.value = "";
    clearSearchBtn.hidden = true;
    renderMenu();
    searchInputEl.focus();
  });

  resetFiltersBtn.addEventListener("click", () => {
    state.activeCategory = "All";
    state.searchQuery = "";
    searchInputEl.value = "";
    clearSearchBtn.hidden = true;
    renderCategoryTabs();
    renderMenu();
  });

  retryMenuBtn.addEventListener("click", () => {
    loadMenu();
  });

  openCartBtn.addEventListener("click", openCartDrawer);
  closeCartBtn.addEventListener("click", closeCartDrawer);
  cartBackdropEl.addEventListener("click", closeCartDrawer);
  browseMenuBtn.addEventListener("click", closeCartDrawer);

  clearCartBtn.addEventListener("click", clearCart);

  orderNoteEl.addEventListener("input", () => {
    state.note = orderNoteEl.value;
    saveCartToStorage();
  });

  whatsappOrderBtn.addEventListener("click", sendOrderOnWhatsApp);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !cartDrawerEl.hidden) {
      closeCartDrawer();
    }
  });
}

init();
