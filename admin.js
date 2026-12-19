import { CAFE_CONFIG } from "./config.js";

// Views
const authLoadingView = document.getElementById("auth-loading-view");
const loginView = document.getElementById("login-view");
const dashboardView = document.getElementById("dashboard-view");

// Login elements
const loginForm = document.getElementById("login-form");
const loginPasswordEl = document.getElementById("login-password");
const loginErrorEl = document.getElementById("login-error");
const loginSubmitBtn = document.getElementById("login-submit-btn");

// Change Password elements
const changePasswordForm = document.getElementById("change-password-form");
const currentPasswordEl = document.getElementById("current-password");
const newPasswordEl = document.getElementById("new-password");
const confirmPasswordEl = document.getElementById("confirm-password");
const changePasswordErrorEl = document.getElementById("change-password-error");
const changePasswordBtn = document.getElementById("change-password-btn");

// Dashboard shell elements
const adminCafeNameEl = document.getElementById("admin-cafe-name");
const adminCafeIdEl = document.getElementById("admin-cafe-id");
const adminSidebarEl = document.getElementById("admin-sidebar");
const sidebarBackdropEl = document.getElementById("sidebar-backdrop");
const sidebarToggleBtn = document.getElementById("sidebar-toggle-btn");
const logoutBtn = document.getElementById("logout-btn");
const refreshMenuBtn = document.getElementById("refresh-menu-btn");
const openAddModalBtn = document.getElementById("open-add-modal-btn");
const cafeScopeNoticeEl = document.getElementById("cafe-scope-notice");
const overviewSectionEl = document.getElementById("overview-section");
const menuSectionEl = document.getElementById("menu-section");
const securitySectionEl = document.getElementById("security-section");

// Stats
const statTotalEl = document.getElementById("stat-total");
const statAvailableEl = document.getElementById("stat-available");
const statUnavailableEl = document.getElementById("stat-unavailable");

// Filters & Table
const menuCountLabelEl = document.getElementById("menu-count-label");
const searchInputEl = document.getElementById("admin-search-input");
const categoryFilterEl = document.getElementById("admin-category-filter");
const tableLoadingEl = document.getElementById("table-loading");
const tableErrorEl = document.getElementById("table-error");
const tableErrorTextEl = document.getElementById("table-error-text");
const retryLoadBtn = document.getElementById("retry-load-btn");
const tableEmptyEl = document.getElementById("table-empty");
const tableEmptyTextEl = document.getElementById("table-empty-text");
const emptyAddBtn = document.getElementById("empty-add-btn");
const tableWrapperEl = document.getElementById("table-wrapper");
const menuTableBodyEl = document.getElementById("menu-table-body");

// Add / Edit Modal
const itemModalBackdrop = document.getElementById("item-modal-backdrop");
const itemModal = document.getElementById("item-modal");
const itemModalTitle = document.getElementById("item-modal-title");
const closeItemModalBtn = document.getElementById("close-item-modal-btn");
const cancelItemBtn = document.getElementById("cancel-item-btn");
const itemForm = document.getElementById("item-form");
const fieldNameEl = document.getElementById("field-name");
const fieldCategoryEl = document.getElementById("field-category");
const categorySuggestionsEl = document.getElementById("category-suggestions");
const fieldPriceEl = document.getElementById("field-price");
const fieldImageEl = document.getElementById("field-image");
const fieldImageFileEl = document.getElementById("field-image-file");
const chooseImageBtn = document.getElementById("choose-image-btn");
const uploadFileNameEl = document.getElementById("upload-file-name");
const uploadProgressWrapEl = document.getElementById("upload-progress-wrap");
const uploadProgressBarRoleEl = document.getElementById("upload-progress-bar-role");
const uploadProgressBarEl = document.getElementById("upload-progress-bar");
const uploadProgressTextEl = document.getElementById("upload-progress-text");
const uploadErrorTextEl = document.getElementById("upload-error-text");
const fallbackUrlDetailsEl = document.getElementById("fallback-url-details");
const fieldAvailableEl = document.getElementById("field-available");
const imagePreviewBox = document.getElementById("image-preview-box");
const imagePreviewStatus = document.getElementById("image-preview-status");
const itemFormErrorEl = document.getElementById("item-form-error");
const saveItemBtn = document.getElementById("save-item-btn");

// Delete Modal
const deleteModalBackdrop = document.getElementById("delete-modal-backdrop");
const deleteModal = document.getElementById("delete-modal");
const closeDeleteModalBtn = document.getElementById("close-delete-modal-btn");
const cancelDeleteBtn = document.getElementById("cancel-delete-btn");
const confirmDeleteBtn = document.getElementById("confirm-delete-btn");
const deleteConfirmTextEl = document.getElementById("delete-confirm-text");

const toastContainerEl = document.getElementById("toast-container");

const state = {
  cafeId: "cafe001",
  items: [],
  otherCafeCount: 0,
  searchQuery: "",
  categoryFilter: "All",
  editingItemId: null,
  deletingItem: null,
  isSaving: false,
  isUploadingImage: false,
  activeUploadXhr: null,
  localPreviewObjectUrl: null,
  activeSection: "overview",
};

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

// -------------------------------------------------------------
// Initialization & Session Check
// -------------------------------------------------------------
async function init() {
  adminCafeNameEl.textContent = CAFE_CONFIG.cafeName || "Cafe Admin";
  bindEvents();
  await checkSession();
}

async function checkSession() {
  showView("loading");
  try {
    const res = await fetch("/api/auth/session", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });

    if (!res.ok) {
      showView("login");
      return;
    }

    const data = await res.json();
    if (data?.authenticated) {
      state.cafeId = data.cafeId || "cafe001";
      enterDashboard();
    } else {
      showView("login");
    }
  } catch {
    showView("login");
  }
}

function showView(view) {
  authLoadingView.hidden = view !== "loading";
  loginView.hidden = view !== "login";
  dashboardView.hidden = view !== "dashboard";

  if (view === "login") {
    loginPasswordEl.value = "";
    loginErrorEl.hidden = true;
    loginPasswordEl.focus();
  }
}

function enterDashboard() {
  adminCafeIdEl.textContent = state.cafeId;
  setActiveSection("overview");
  showView("dashboard");
  loadMenuItems();
}

function handleUnauthorized(message = "Session expired. Please sign in again.") {
  state.items = [];
  closeItemModal();
  closeDeleteModal();
  showView("login");
  loginErrorEl.textContent = message;
  loginErrorEl.hidden = false;
}

// -------------------------------------------------------------
// Authentication Handlers
// -------------------------------------------------------------
async function handleLoginSubmit(event) {
  event.preventDefault();
  loginErrorEl.hidden = true;

  const password = loginPasswordEl.value;
  if (!password) {
    loginErrorEl.textContent = "Please enter the admin password.";
    loginErrorEl.hidden = false;
    return;
  }

  loginSubmitBtn.disabled = true;
  loginSubmitBtn.textContent = "Signing in...";

  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      loginErrorEl.textContent = data.error || "Sign in failed.";
      loginErrorEl.hidden = false;
      return;
    }

    state.cafeId = data.cafeId || "cafe001";
    loginPasswordEl.value = "";
    enterDashboard();
    showToast("Signed in to admin dashboard.", "success");
  } catch {
    loginErrorEl.textContent = "Network error while signing in.";
    loginErrorEl.hidden = false;
  } finally {
    loginSubmitBtn.disabled = false;
    loginSubmitBtn.textContent = "Sign In";
  }
}

async function handleLogout() {
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    });
  } catch {
    // Proceed to clear client view regardless
  }
  state.items = [];
  closeSidebar();
  showView("login");
  showToast("Signed out.");
}

async function handleChangePasswordSubmit(event) {
  event.preventDefault();
  changePasswordErrorEl.hidden = true;

  const currentPassword = currentPasswordEl.value;
  const newPassword = newPasswordEl.value;
  const confirmPassword = confirmPasswordEl.value;

  if (!currentPassword) {
    return showChangePasswordError("Please enter your current password.");
  }
  if (newPassword.length < 8 || !/[a-zA-Z]/.test(newPassword) || !/\d/.test(newPassword)) {
    return showChangePasswordError(
      "New password must be at least 8 characters and include a letter and a number."
    );
  }
  if (newPassword !== confirmPassword) {
    return showChangePasswordError("New password and confirmation do not match.");
  }
  if (newPassword === currentPassword) {
    return showChangePasswordError("New password must be different from your current password.");
  }

  changePasswordBtn.disabled = true;
  changePasswordBtn.textContent = "Updating...";

  try {
    const res = await fetch("/api/auth/change-password", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        currentPassword,
        newPassword,
        confirmPassword,
      }),
    });

    if (res.status === 401) {
      const errData = await res.json().catch(() => ({}));
      if (errData?.error && errData.error.toLowerCase().includes("current password")) {
        return showChangePasswordError(errData.error);
      }
      handleUnauthorized();
      return;
    }

    const result = await res.json().catch(() => ({}));
    if (!res.ok || !result.success) {
      return showChangePasswordError(result.error || "Could not update password.");
    }

    currentPasswordEl.value = "";
    newPasswordEl.value = "";
    confirmPasswordEl.value = "";
    handleUnauthorized("Password updated. Please sign in with your new password.");
    showToast("Password changed. Please sign in again.", "success");
  } catch {
    showChangePasswordError("Network error while updating password. Please try again.");
  } finally {
    changePasswordBtn.disabled = false;
    changePasswordBtn.textContent = "Update Password";
  }
}

function showChangePasswordError(msg) {
  changePasswordErrorEl.textContent = msg;
  changePasswordErrorEl.hidden = false;
}

// -------------------------------------------------------------
// Menu API Operations
// -------------------------------------------------------------
async function loadMenuItems() {
  tableLoadingEl.hidden = false;
  tableErrorEl.hidden = true;
  tableEmptyEl.hidden = true;
  tableWrapperEl.hidden = true;
  menuCountLabelEl.textContent = "Loading items...";

  try {
    const res = await fetch("/api/menu", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }

    const payload = await res.json().catch(() => ({}));
    if (!res.ok || !payload.success) {
      throw new Error(payload.error || `HTTP ${res.status}`);
    }

    state.items = Array.isArray(payload.data) ? payload.data : [];
    state.otherCafeCount = Number(payload.otherCafeCount) || 0;

    tableLoadingEl.hidden = true;
    renderStats();
    renderScopeNotice();
    renderCategoryOptions();
    renderTable();
  } catch (err) {
    tableLoadingEl.hidden = true;
    tableErrorEl.hidden = false;
    tableErrorTextEl.textContent = err.message || "Unable to fetch menu items.";
    menuCountLabelEl.textContent = "Failed to load";
  }
}

async function saveMenuItem(event) {
  event.preventDefault();
  if (state.isSaving || state.isUploadingImage) return;

  itemFormErrorEl.hidden = true;
  const payload = {
    name: fieldNameEl.value.trim(),
    category: fieldCategoryEl.value.trim(),
    price: Number(fieldPriceEl.value),
    image: fieldImageEl.value.trim(),
    available: fieldAvailableEl.checked,
  };

  if (!payload.name) {
    return showFormError("Item name is required.");
  }
  if (!payload.category) {
    return showFormError("Category is required.");
  }
  if (!Number.isFinite(payload.price) || payload.price < 0) {
    return showFormError("Enter a valid non-negative price in NPR.");
  }
  if (payload.image && !/^(https?:\/\/|images\/|\/images\/)/i.test(payload.image)) {
    return showFormError("Image URL must start with https://, http://, or images/.");
  }

  const isEdit = state.editingItemId !== null;
  const method = isEdit ? "PUT" : "POST";
  if (isEdit) {
    payload.id = state.editingItemId;
  }

  state.isSaving = true;
  saveItemBtn.disabled = true;
  saveItemBtn.textContent = isEdit ? "Updating..." : "Adding...";

  try {
    const res = await fetch("/api/menu", {
      method,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }

    const result = await res.json().catch(() => ({}));
    if (!res.ok || !result.success) {
      throw new Error(result.error || "Could not save menu item.");
    }

    closeItemModal();
    showToast(isEdit ? "Menu item updated." : "Menu item added.", "success");
    await loadMenuItems();
  } catch (err) {
    showFormError(err.message || "Failed to save item.");
  } finally {
    state.isSaving = false;
    saveItemBtn.disabled = false;
    saveItemBtn.textContent = "Save Item";
  }
}

async function toggleItemAvailability(item, nextAvailable, checkboxEl, labelEl) {
  checkboxEl.disabled = true;
  try {
    const res = await fetch("/api/menu", {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, available: nextAvailable }),
    });

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }

    const result = await res.json().catch(() => ({}));
    if (!res.ok || !result.success) {
      throw new Error(result.error || "Failed to update availability.");
    }

    item.available = nextAvailable;
    labelEl.textContent = nextAvailable ? "Available" : "Sold out";
    labelEl.className = `status-label ${nextAvailable ? "status-available" : "status-soldout"}`;
    renderStats();
    showToast(
      `${item.name} marked ${nextAvailable ? "available" : "sold out"}.`,
      "success"
    );
  } catch (err) {
    checkboxEl.checked = !nextAvailable;
    showToast(err.message || "Could not update availability.", "error");
  } finally {
    checkboxEl.disabled = false;
  }
}

async function confirmDeleteItem() {
  if (!state.deletingItem || state.isSaving) return;

  state.isSaving = true;
  confirmDeleteBtn.disabled = true;
  confirmDeleteBtn.textContent = "Deleting...";

  try {
    const res = await fetch("/api/menu", {
      method: "DELETE",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: state.deletingItem.id }),
    });

    if (res.status === 401) {
      handleUnauthorized();
      return;
    }

    const result = await res.json().catch(() => ({}));
    if (!res.ok || !result.success) {
      throw new Error(result.error || "Failed to delete item.");
    }

    const deletedName = state.deletingItem.name;
    closeDeleteModal();
    showToast(`Deleted "${deletedName}".`, "success");
    await loadMenuItems();
  } catch (err) {
    showToast(err.message || "Could not delete item.", "error");
  } finally {
    state.isSaving = false;
    confirmDeleteBtn.disabled = false;
    confirmDeleteBtn.textContent = "Delete";
  }
}

// -------------------------------------------------------------
// Rendering
// -------------------------------------------------------------
function renderStats() {
  const total = state.items.length;
  const available = state.items.filter((i) => i.available !== false).length;
  const unavailable = total - available;

  statTotalEl.textContent = String(total);
  statAvailableEl.textContent = String(available);
  statUnavailableEl.textContent = String(unavailable);
}

function renderScopeNotice() {
  if (state.otherCafeCount > 0 && state.activeSection !== "security") {
    cafeScopeNoticeEl.hidden = false;
    cafeScopeNoticeEl.textContent = `Showing items for ${state.cafeId}. Note: ${state.otherCafeCount} row(s) in Google Sheets have a different cafe_id and are hidden for isolation.`;
  } else {
    cafeScopeNoticeEl.hidden = true;
  }
}

function renderCategoryOptions() {
  const categories = [...new Set(state.items.map((i) => i.category).filter(Boolean))];
  const current = state.categoryFilter;

  categoryFilterEl.replaceChildren();
  const allOpt = document.createElement("option");
  allOpt.value = "All";
  allOpt.textContent = "All Categories";
  categoryFilterEl.appendChild(allOpt);

  categorySuggestionsEl.replaceChildren();

  for (const cat of categories) {
    const opt = document.createElement("option");
    opt.value = cat;
    opt.textContent = cat;
    categoryFilterEl.appendChild(opt);

    const suggestion = document.createElement("option");
    suggestion.value = cat;
    categorySuggestionsEl.appendChild(suggestion);
  }

  state.categoryFilter = categories.includes(current) ? current : "All";
  categoryFilterEl.value = state.categoryFilter;
}

function getFilteredItems() {
  const q = state.searchQuery.trim().toLowerCase();
  return state.items.filter((item) => {
    const matchesCat =
      state.categoryFilter === "All" || item.category === state.categoryFilter;
    if (!matchesCat) return false;

    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      (item.category || "").toLowerCase().includes(q)
    );
  });
}

function formatPriceNpr(price) {
  const num = Number(price) || 0;
  return `NPR ${Number.isInteger(num) ? num : num.toFixed(2)}`;
}

function createTableThumb(item) {
  if (item.image) {
    const img = document.createElement("img");
    img.className = "item-thumb";
    img.src = item.image;
    img.alt = item.name;
    img.loading = "lazy";
    img.addEventListener("error", () => {
      const fallback = document.createElement("div");
      fallback.className = "item-thumb";
      fallback.textContent = "No img";
      img.replaceWith(fallback);
    });
    return img;
  }

  const fallback = document.createElement("div");
  fallback.className = "item-thumb";
  fallback.textContent = "No img";
  return fallback;
}

function renderTable() {
  const filtered = getFilteredItems();
  menuTableBodyEl.replaceChildren();

  menuCountLabelEl.textContent =
    filtered.length === 1 ? "1 item shown" : `${filtered.length} items shown`;

  if (filtered.length === 0) {
    tableWrapperEl.hidden = true;
    tableEmptyEl.hidden = false;
    tableEmptyTextEl.textContent =
      state.items.length === 0
        ? `No menu items found for ${state.cafeId}. Add your first item!`
        : "No items match your search or category filter.";
    return;
  }

  tableEmptyEl.hidden = true;
  tableWrapperEl.hidden = false;

  const fragment = document.createDocumentFragment();

  for (const item of filtered) {
    const tr = document.createElement("tr");

    // Item column
    const tdItem = document.createElement("td");
    const cell = document.createElement("div");
    cell.className = "item-cell";
    const info = document.createElement("div");
    const nameEl = document.createElement("div");
    nameEl.className = "item-name";
    nameEl.textContent = item.name;
    const idMeta = document.createElement("div");
    idMeta.className = "item-id-meta";
    idMeta.textContent = `#${item.id}`;
    info.append(nameEl, idMeta);
    cell.append(createTableThumb(item), info);
    tdItem.appendChild(cell);

    // Category column
    const tdCat = document.createElement("td");
    const catBadge = document.createElement("span");
    catBadge.className = "category-badge";
    catBadge.textContent = item.category;
    tdCat.appendChild(catBadge);

    // Price column
    const tdPrice = document.createElement("td");
    tdPrice.className = "price-cell";
    tdPrice.textContent = formatPriceNpr(item.price);

    // Availability column
    const tdAvail = document.createElement("td");
    const toggleWrap = document.createElement("div");
    toggleWrap.className = "toggle-wrap";

    const switchLabel = document.createElement("label");
    switchLabel.className = "switch";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = item.available !== false;
    checkbox.setAttribute("aria-label", `Toggle availability for ${item.name}`);
    const slider = document.createElement("span");
    slider.className = "slider";
    switchLabel.append(checkbox, slider);

    const statusLabel = document.createElement("span");
    statusLabel.className = `status-label ${
      checkbox.checked ? "status-available" : "status-soldout"
    }`;
    statusLabel.textContent = checkbox.checked ? "Available" : "Sold out";

    checkbox.addEventListener("change", () => {
      toggleItemAvailability(item, checkbox.checked, checkbox, statusLabel);
    });

    toggleWrap.append(switchLabel, statusLabel);
    tdAvail.appendChild(toggleWrap);

    // Actions column
    const tdActions = document.createElement("td");
    tdActions.className = "col-actions";
    const actionsDiv = document.createElement("div");
    actionsDiv.className = "row-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn btn-outline btn-sm";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => openEditModal(item));

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn btn-outline btn-sm";
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", () => openDeleteModal(item));

    actionsDiv.append(editBtn, deleteBtn);
    tdActions.appendChild(actionsDiv);

    tr.append(tdItem, tdCat, tdPrice, tdAvail, tdActions);
    fragment.appendChild(tr);
  }

  menuTableBodyEl.appendChild(fragment);
}

// -------------------------------------------------------------
// Modals & Image Preview
// -------------------------------------------------------------
function showFormError(msg) {
  itemFormErrorEl.textContent = msg;
  itemFormErrorEl.hidden = false;
}

function showUploadError(msg) {
  uploadErrorTextEl.textContent = msg;
  uploadErrorTextEl.hidden = false;
}

function clearUploadError() {
  uploadErrorTextEl.textContent = "";
  uploadErrorTextEl.hidden = true;
}

function setUploadProgress(percent, label) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  uploadProgressWrapEl.hidden = false;
  uploadProgressBarEl.style.width = `${clamped}%`;
  uploadProgressBarRoleEl.setAttribute("aria-valuenow", String(clamped));
  uploadProgressTextEl.textContent = label || `Uploading... ${clamped}%`;
}

function resetUploadUI() {
  clearUploadError();
  uploadProgressWrapEl.hidden = true;
  uploadProgressBarEl.style.width = "0%";
  uploadProgressBarRoleEl.setAttribute("aria-valuenow", "0");
  uploadProgressTextEl.textContent = "Uploading... 0%";
  fieldImageFileEl.value = "";
  const maxMb = CAFE_CONFIG.cloudinary?.maxFileSizeMB || 5;
  uploadFileNameEl.textContent = `JPG, PNG, WebP, or GIF (max ${maxMb} MB)`;
}

function revokeLocalPreviewUrl() {
  if (state.localPreviewObjectUrl) {
    URL.revokeObjectURL(state.localPreviewObjectUrl);
    state.localPreviewObjectUrl = null;
  }
}

function setUploadingState(isUploading) {
  state.isUploadingImage = isUploading;
  chooseImageBtn.disabled = isUploading;
  saveItemBtn.disabled = isUploading;
  if (isUploading) {
    saveItemBtn.textContent = "Uploading image...";
  } else {
    saveItemBtn.textContent =
      state.editingItemId !== null ? "Save Changes" : "Add Item";
  }
}

function handleImageFileSelected(event) {
  const file = event.target?.files?.[0];
  if (!file) return;

  clearUploadError();

  const maxSizeMb = Number(CAFE_CONFIG.cloudinary?.maxFileSizeMB) || 5;
  const maxBytes = maxSizeMb * 1024 * 1024;

  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    fieldImageFileEl.value = "";
    showUploadError("Unsupported file type. Please select a JPG, PNG, WebP, or GIF image.");
    return;
  }

  if (file.size > maxBytes) {
    fieldImageFileEl.value = "";
    showUploadError(`Image is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Maximum allowed size is ${maxSizeMb} MB.`);
    return;
  }

  const cloudConfig = CAFE_CONFIG.cloudinary || {};
  if (!cloudConfig.cloudName || !cloudConfig.uploadPreset) {
    fieldImageFileEl.value = "";
    showUploadError("Cloudinary upload is not configured in config.js.");
    return;
  }

  // Show immediate local preview while preserving fieldImageEl.value until upload succeeds
  revokeLocalPreviewUrl();
  if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
    state.localPreviewObjectUrl = URL.createObjectURL(file);
    updateImagePreview(state.localPreviewObjectUrl, "Uploading preview...");
  }

  uploadFileNameEl.textContent = file.name;
  uploadToCloudinary(file, cloudConfig);
}

function uploadToCloudinary(file, cloudConfig) {
  if (state.activeUploadXhr) {
    state.activeUploadXhr.abort();
  }

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudConfig.cloudName)}/image/upload`;
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", cloudConfig.uploadPreset);
  if (cloudConfig.folder) {
    formData.append("folder", cloudConfig.folder);
  }

  const xhr = new XMLHttpRequest();
  state.activeUploadXhr = xhr;
  setUploadingState(true);
  setUploadProgress(0, "Uploading... 0%");

  xhr.upload.addEventListener("progress", (evt) => {
    if (evt.lengthComputable && evt.total > 0) {
      const pct = (evt.loaded / evt.total) * 100;
      setUploadProgress(pct, `Uploading... ${Math.round(pct)}%`);
    }
  });

  xhr.addEventListener("load", () => {
    state.activeUploadXhr = null;
    setUploadingState(false);

    let data = {};
    try {
      data = JSON.parse(xhr.responseText || "{}");
    } catch {
      data = {};
    }

    if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) {
      revokeLocalPreviewUrl();
      fieldImageEl.value = data.secure_url;
      setUploadProgress(100, "Upload complete!");
      updateImagePreview(data.secure_url, "Uploaded image ready.");
      showToast("Image uploaded to Cloudinary.", "success");
      return;
    }

    // Preserve existing image URL if upload fails
    revokeLocalPreviewUrl();
    fieldImageFileEl.value = "";
    uploadProgressWrapEl.hidden = true;
    updateImagePreview(fieldImageEl.value);
    const errMsg = data?.error?.message || `Cloudinary upload failed (HTTP ${xhr.status}).`;
    showUploadError(`${errMsg} Existing image was preserved.`);
  });

  xhr.addEventListener("error", () => {
    state.activeUploadXhr = null;
    setUploadingState(false);
    revokeLocalPreviewUrl();
    fieldImageFileEl.value = "";
    uploadProgressWrapEl.hidden = true;
    updateImagePreview(fieldImageEl.value);
    showUploadError("Network error during image upload. Existing image was preserved.");
  });

  xhr.addEventListener("abort", () => {
    state.activeUploadXhr = null;
    setUploadingState(false);
    revokeLocalPreviewUrl();
  });

  xhr.open("POST", endpoint);
  xhr.send(formData);
}

function updateImagePreview(rawUrl, loadedMessage = "Image preview loaded.") {
  const url = String(rawUrl || "").trim();
  imagePreviewBox.replaceChildren();

  if (!url) {
    const empty = document.createElement("span");
    empty.className = "preview-empty-text";
    empty.textContent = "No preview";
    imagePreviewBox.appendChild(empty);
    imagePreviewStatus.textContent =
      "Upload an image or provide a fallback URL to preview it here.";
    return;
  }

  const img = document.createElement("img");
  img.alt = "Menu item preview";
  img.src = url;
  imagePreviewStatus.textContent = "Loading preview...";

  img.addEventListener("load", () => {
    imagePreviewStatus.textContent = loadedMessage;
  });
  img.addEventListener("error", () => {
    imagePreviewBox.replaceChildren();
    const errText = document.createElement("span");
    errText.className = "preview-empty-text";
    errText.textContent = "Invalid URL";
    imagePreviewBox.appendChild(errText);
    imagePreviewStatus.textContent = "Could not load an image from this URL.";
  });

  imagePreviewBox.appendChild(img);
}

function openAddModal() {
  state.editingItemId = null;
  itemModalTitle.textContent = "Add Menu Item";
  saveItemBtn.textContent = "Add Item";
  fieldNameEl.value = "";
  fieldCategoryEl.value = "";
  fieldPriceEl.value = "";
  fieldImageEl.value = "";
  fieldAvailableEl.checked = true;
  itemFormErrorEl.hidden = true;
  fallbackUrlDetailsEl.open = false;
  resetUploadUI();
  updateImagePreview("");

  itemModalBackdrop.hidden = false;
  itemModal.hidden = false;
  fieldNameEl.focus();
}

function openEditModal(item) {
  state.editingItemId = item.id;
  itemModalTitle.textContent = `Edit ${item.name}`;
  saveItemBtn.textContent = "Save Changes";
  fieldNameEl.value = item.name;
  fieldCategoryEl.value = item.category;
  fieldPriceEl.value = String(item.price);
  fieldImageEl.value = item.image || "";
  fieldAvailableEl.checked = item.available !== false;
  itemFormErrorEl.hidden = true;
  fallbackUrlDetailsEl.open = false;
  resetUploadUI();
  if (item.image) {
    uploadFileNameEl.textContent = "Current image retained unless replaced";
  }
  updateImagePreview(item.image || "");

  itemModalBackdrop.hidden = false;
  itemModal.hidden = false;
  fieldNameEl.focus();
}

function closeItemModal() {
  if (state.activeUploadXhr) {
    state.activeUploadXhr.abort();
    state.activeUploadXhr = null;
  }
  revokeLocalPreviewUrl();
  resetUploadUI();
  itemModalBackdrop.hidden = true;
  itemModal.hidden = true;
  state.editingItemId = null;
}

function openDeleteModal(item) {
  state.deletingItem = item;
  deleteConfirmTextEl.textContent = `Are you sure you want to delete "${item.name}" (#${item.id})? This will permanently remove it from Google Sheets.`;
  deleteModalBackdrop.hidden = false;
  deleteModal.hidden = false;
  confirmDeleteBtn.focus();
}

function closeDeleteModal() {
  deleteModalBackdrop.hidden = true;
  deleteModal.hidden = true;
  state.deletingItem = null;
}

// -------------------------------------------------------------
// Sidebar & Toasts
// -------------------------------------------------------------
function setActiveSection(section) {
  const validSections = ["overview", "menu", "security"];
  const target = validSections.includes(section) ? section : "overview";
  state.activeSection = target;

  overviewSectionEl.hidden = target !== "overview";
  menuSectionEl.hidden = target === "security";
  securitySectionEl.hidden = target !== "security";

  const isSecurity = target === "security";
  refreshMenuBtn.hidden = isSecurity;
  openAddModalBtn.hidden = isSecurity;
  renderScopeNotice();

  document.querySelectorAll(".nav-item[data-nav]").forEach((el) => {
    const isMatch = el.dataset.nav === target;
    el.classList.toggle("active", isMatch);
  });
}

function openSidebar() {
  adminSidebarEl.classList.add("open");
  sidebarBackdropEl.hidden = false;
}

function closeSidebar() {
  adminSidebarEl.classList.remove("open");
  sidebarBackdropEl.hidden = true;
}

function showToast(message, variant = "default") {
  const toast = document.createElement("div");
  toast.className = "toast";
  if (variant === "success") toast.classList.add("toast-success");
  if (variant === "error") toast.classList.add("toast-error");
  toast.textContent = message;
  toastContainerEl.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3500);
}

// -------------------------------------------------------------
// Events
// -------------------------------------------------------------
function bindEvents() {
  loginForm.addEventListener("submit", handleLoginSubmit);
  logoutBtn.addEventListener("click", handleLogout);
  changePasswordForm.addEventListener("submit", handleChangePasswordSubmit);

  sidebarToggleBtn.addEventListener("click", openSidebar);
  sidebarBackdropEl.addEventListener("click", closeSidebar);

  document.querySelectorAll(".nav-item[data-nav]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      setActiveSection(link.dataset.nav);
      closeSidebar();
    });
  });

  refreshMenuBtn.addEventListener("click", loadMenuItems);
  retryLoadBtn.addEventListener("click", loadMenuItems);

  openAddModalBtn.addEventListener("click", openAddModal);
  emptyAddBtn.addEventListener("click", openAddModal);
  closeItemModalBtn.addEventListener("click", closeItemModal);
  cancelItemBtn.addEventListener("click", closeItemModal);
  itemModalBackdrop.addEventListener("click", closeItemModal);

  chooseImageBtn.addEventListener("click", () => fieldImageFileEl.click());
  fieldImageFileEl.addEventListener("change", handleImageFileSelected);
  fieldImageEl.addEventListener("input", () => {
    clearUploadError();
    updateImagePreview(fieldImageEl.value);
  });
  itemForm.addEventListener("submit", saveMenuItem);

  closeDeleteModalBtn.addEventListener("click", closeDeleteModal);
  cancelDeleteBtn.addEventListener("click", closeDeleteModal);
  deleteModalBackdrop.addEventListener("click", closeDeleteModal);
  confirmDeleteBtn.addEventListener("click", confirmDeleteItem);

  searchInputEl.addEventListener("input", () => {
    state.searchQuery = searchInputEl.value;
    renderTable();
  });

  categoryFilterEl.addEventListener("change", () => {
    state.categoryFilter = categoryFilterEl.value;
    renderTable();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!itemModal.hidden) closeItemModal();
      if (!deleteModal.hidden) closeDeleteModal();
      closeSidebar();
    }
  });
}

init();
