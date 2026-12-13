/**
 * script.js
 * -----------------------------------------------------------------------------
 * Plain JavaScript application logic for Lime Kiln Record.
 * Handles Supabase REST persistence (with automatic localStorage fallback),
 * record CRUD, non-unique truck numbers, independent column filtering/sorting,
 * dropdown options management, modal dialogs, and PDF print preparation.
 * -----------------------------------------------------------------------------
 */

import { STRINGS } from "./strings.js";

// =============================================================================
// Supabase Configuration
// =============================================================================

const SUPABASE_URL = "https://dpieotagixxxxsdwwxud.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_hkLzRA2IBEpTKNNACgU9Zw_lx5i7MPp";

const TABLES = {
  records: "lime_kiln_records",
  options: "kiln_dropdown_options",
};

const LOCAL_STORAGE_KEYS = {
  records: "lime_kiln_records_v1",
  options: "lime_kiln_options_v1",
};

// =============================================================================
// Application State
// =============================================================================

const PAGE_SIZE = 50;

const state = {
  records: [],
  options: {
    truck: [],
    forest: [],
    kiln: [],
  },
  filterOptionsCache: {
    truck: [],
    forest: [],
    kiln: [],
  },
  filters: {
    date: "",
    dateStart: "",
    dateEnd: "",
    truck: [],
    forest: [],
    kiln: [],
    remarks: "",
  },
  activePopoverKey: null,
  sort: {
    column: "record_date",
    direction: "desc",
  },
  currentPage: 1,
  isPrinting: false,
  storageMode: "supabase", // "supabase" | "local"
  isLoading: true,
};

// =============================================================================
// DOM References
// =============================================================================

const dom = {
  syncStatusText: document.getElementById("sync-status-text"),
  syncWarningBanner: document.getElementById("sync-warning-banner"),
  retrySyncBtn: document.getElementById("retry-sync-btn"),

  // Table & Filters
  recordsTbody: document.getElementById("records-tbody"),
  recordsCountSummary: document.getElementById("records-count-summary"),
  tableScrollWrap: document.querySelector(".table-scroll-wrap"),
  tablePagination: document.getElementById("table-pagination"),
  paginationInfo: document.getElementById("pagination-info"),
  paginationControls: document.getElementById("pagination-controls"),
  activeFiltersBar: document.getElementById("active-filters-bar"),
  activeFiltersItems: document.getElementById("active-filters-items"),
  clearFiltersBtn: document.getElementById("clear-filters-btn"),
  filterDate: document.getElementById("filter-date"),
  filterDateStart: document.getElementById("filter-date-start"),
  filterDateEnd: document.getElementById("filter-date-end"),
  filterTruckTrigger: document.getElementById("filter-truck-trigger"),
  filterForestTrigger: document.getElementById("filter-forest-trigger"),
  filterKilnTrigger: document.getElementById("filter-kiln-trigger"),
  filterRemarks: document.getElementById("filter-remarks"),
  columnFilterPopover: document.getElementById("column-filter-popover"),
  filterPopoverList: document.getElementById("filter-popover-list"),
  filterPopoverClear: document.getElementById("filter-popover-clear"),
  filterPopoverDone: document.getElementById("filter-popover-done"),

  // Header Reload & Print Controls
  headerReloadBtn: document.getElementById("header-reload-btn"),
  tablePrintBtn: document.getElementById("table-print-btn"),
  printGeneratedDate: document.getElementById("print-generated-date"),
  printRecordCount: document.getElementById("print-record-count"),
  printActiveFilters: document.getElementById("print-active-filters"),

  // Toast Container
  toastContainer: document.getElementById("toast-container"),
};

// =============================================================================
// Initialization & String Hydration
// =============================================================================

function applyStrings() {
  document.title = STRINGS.appTitle;

  document.querySelectorAll("[data-str]").forEach((el) => {
    const key = el.getAttribute("data-str");
    if (key && typeof STRINGS[key] === "string") {
      el.textContent = STRINGS[key];
    }
  });

  if (dom.filterRemarks) dom.filterRemarks.placeholder = STRINGS.filterRemarksPlaceholder;
}

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Formats an ISO date string (YYYY-MM-DD) to DD-MMM-YYYY (e.g., 20-Jan-2026).
 * Uses direct string parsing to prevent local timezone day shifts.
 */
function formatDisplayDate(isoDate) {
  if (!isoDate || typeof isoDate !== "string") return "";
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;

  const year = match[1];
  const monthIdx = parseInt(match[2], 10) - 1;
  const day = match[3];
  const monthName = STRINGS.monthNamesShort[monthIdx] || match[2];

  return `${day}-${monthName}-${year}`;
}

// =============================================================================
// Supabase REST Client & LocalStorage Fallback
// =============================================================================

async function supabaseRequest(path, options = {}) {
  const headers = {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Supabase HTTP ${response.status}: ${errText}`);
  }

  if (response.status === 204) {
    return null;
  }

  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

function loadFromLocalStorage() {
  try {
    const rawRecords = localStorage.getItem(LOCAL_STORAGE_KEYS.records);
    const rawOptions = localStorage.getItem(LOCAL_STORAGE_KEYS.options);

    const parsedRecords = rawRecords ? JSON.parse(rawRecords) : [];
    const parsedOptions = rawOptions
      ? JSON.parse(rawOptions)
      : { truck: [], forest: [], kiln: [] };

    state.records = Array.isArray(parsedRecords) ? parsedRecords : [];
    state.options = {
      truck: Array.isArray(parsedOptions?.truck) ? parsedOptions.truck : [],
      forest: Array.isArray(parsedOptions?.forest) ? parsedOptions.forest : [],
      kiln: Array.isArray(parsedOptions?.kiln) ? parsedOptions.kiln : [],
    };
  } catch {
    state.records = [];
    state.options = { truck: [], forest: [], kiln: [] };
  }
}

function saveToLocalStorage() {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEYS.records, JSON.stringify(state.records));
    localStorage.setItem(LOCAL_STORAGE_KEYS.options, JSON.stringify(state.options));
  } catch {
    // Ignore storage quota issues
  }
}

function setStorageMode(mode) {
  state.storageMode = mode;

  if (mode === "connecting") {
    if (dom.syncWarningBanner) dom.syncWarningBanner.hidden = true;
    if (dom.syncStatusText) {
      dom.syncStatusText.textContent = STRINGS.syncConnectingStatus;
      dom.syncStatusText.classList.remove("is-connected", "is-local");
      dom.syncStatusText.classList.add("is-connecting");
    }
  } else if (mode === "supabase") {
    if (dom.syncWarningBanner) dom.syncWarningBanner.hidden = true;
    if (dom.syncStatusText) {
      dom.syncStatusText.textContent = STRINGS.syncConnectedStatus;
      dom.syncStatusText.classList.remove("is-connecting", "is-local");
      dom.syncStatusText.classList.add("is-connected");
    }
  } else {
    if (dom.syncWarningBanner) dom.syncWarningBanner.hidden = false;
    if (dom.syncStatusText) {
      dom.syncStatusText.textContent = STRINGS.syncLocalStatus;
      dom.syncStatusText.classList.remove("is-connecting", "is-connected");
      dom.syncStatusText.classList.add("is-local");
    }
  }
}

async function loadInitialData() {
  state.isLoading = true;
  setStorageMode("connecting");
  renderTable();

  try {
    const [recordsData, optionsData] = await Promise.all([
      supabaseRequest(`${TABLES.records}?select=*&order=record_date.desc,created_at.desc`),
      supabaseRequest(`${TABLES.options}?select=*&order=created_at.asc`),
    ]);

    state.records = Array.isArray(recordsData) ? recordsData : [];
    state.options = { truck: [], forest: [], kiln: [] };

    if (Array.isArray(optionsData)) {
      optionsData.forEach((item) => {
        if (item && state.options[item.category]) {
          state.options[item.category].push({
            id: item.id,
            category: item.category,
            value: item.value,
          });
        }
      });
    }

    setStorageMode("supabase");
    // Mirror latest snapshot to localStorage for resilience
    saveToLocalStorage();
  } catch (err) {
    console.warn("Falling back to LocalStorage:", err);
    setStorageMode("local");
    loadFromLocalStorage();
  } finally {
    state.isLoading = false;
    renderAll();
  }
}

// =============================================================================
// Filtering & Sorting
// =============================================================================

function getFilteredAndSortedRecords() {
  const fDate = state.filters.date;
  const fDateStart = state.filters.dateStart;
  const fDateEnd = state.filters.dateEnd;
  const fTruck = state.filters.truck;
  const fForest = state.filters.forest;
  const fKiln = state.filters.kiln;
  const fRemarks = state.filters.remarks.trim().toLowerCase();

  const filtered = state.records.filter((rec) => {
    const recDate = rec.record_date || "";
    if (fDate && recDate !== fDate) return false;
    if (fDateStart && (!recDate || recDate < fDateStart)) return false;
    if (fDateEnd && (!recDate || recDate > fDateEnd)) return false;

    if (fTruck.length > 0 && !fTruck.includes(rec.truck_number || "")) return false;
    if (fForest.length > 0 && !fForest.includes(rec.wood_forest || "")) return false;
    if (fKiln.length > 0 && !fKiln.includes(rec.kiln_number || "")) return false;
    if (fRemarks && !(rec.remarks || "").toLowerCase().includes(fRemarks)) return false;

    return true;
  });

  const { column, direction } = state.sort;
  const multiplier = direction === "asc" ? 1 : -1;

  return filtered.sort((a, b) => {
    const valA = (a[column] || "").toString();
    const valB = (b[column] || "").toString();

    if (column === "record_date") {
      if (valA !== valB) {
        return valA.localeCompare(valB) * multiplier;
      }
      // Secondary sort by created_at when dates match
      const timeA = (a.created_at || "").toString();
      const timeB = (b.created_at || "").toString();
      return timeA.localeCompare(timeB) * multiplier;
    }

    return valA.localeCompare(valB, undefined, { numeric: true, sensitivity: "base" }) * multiplier;
  });
}

function hasActiveFilters() {
  return Boolean(
    state.filters.date.trim() ||
    state.filters.dateStart.trim() ||
    state.filters.dateEnd.trim() ||
    state.filters.truck.length > 0 ||
    state.filters.forest.length > 0 ||
    state.filters.kiln.length > 0 ||
    state.filters.remarks.trim()
  );
}

// =============================================================================
// Rendering Functions
// =============================================================================

function renderAll() {
  renderFilterSelects();
  renderSortIndicators();
  renderTable();
}

function getFilterTriggersMap() {
  return {
    truck: dom.filterTruckTrigger,
    forest: dom.filterForestTrigger,
    kiln: dom.filterKilnTrigger,
  };
}

function updateFilterTriggersUI() {
  const triggers = getFilterTriggersMap();

  Object.entries(triggers).forEach(([key, btn]) => {
    if (!btn) return;
    const selected = state.filters[key] || [];
    const textEl = btn.querySelector(".filter-trigger-text");

    if (selected.length === 0) {
      if (textEl) textEl.textContent = STRINGS.filterAllOption;
      btn.classList.remove("is-filtered");
      btn.removeAttribute("title");
    } else if (selected.length === 1) {
      if (textEl) textEl.textContent = selected[0];
      btn.classList.add("is-filtered");
      btn.title = selected[0];
    } else {
      if (textEl) {
        textEl.textContent = STRINGS.filterSelectedCountTemplate.replace(
          "{count}",
          String(selected.length)
        );
      }
      btn.classList.add("is-filtered");
      btn.title = selected.join(", ");
    }
  });

  if (dom.filterDate) {
    dom.filterDate.classList.toggle("is-filtered", Boolean(state.filters.date));
  }
  if (dom.filterDateStart) {
    dom.filterDateStart.classList.toggle("is-filtered", Boolean(state.filters.dateStart));
  }
  if (dom.filterDateEnd) {
    dom.filterDateEnd.classList.toggle("is-filtered", Boolean(state.filters.dateEnd));
  }
  if (dom.filterRemarks) {
    dom.filterRemarks.classList.toggle("is-filtered", state.filters.remarks.trim().length > 0);
  }
}

function renderActiveFiltersBar() {
  if (!dom.activeFiltersBar || !dom.activeFiltersItems) return;

  const activeTags = [];

  if (state.filters.date.trim()) {
    activeTags.push({
      colLabel: STRINGS.colDate,
      valText: formatDisplayDate(state.filters.date.trim()),
      onClear: () => {
        state.filters.date = "";
        if (dom.filterDate) dom.filterDate.value = "";
        state.currentPage = 1;
        renderTable();
      },
    });
  } else if (state.filters.dateStart || state.filters.dateEnd) {
    const startText = state.filters.dateStart
      ? formatDisplayDate(state.filters.dateStart)
      : "—";
    const endText = state.filters.dateEnd
      ? formatDisplayDate(state.filters.dateEnd)
      : "—";
    activeTags.push({
      colLabel: STRINGS.colDate,
      valText: `${startText} ~ ${endText}`,
      onClear: () => {
        state.filters.dateStart = "";
        state.filters.dateEnd = "";
        if (dom.filterDateStart) {
          dom.filterDateStart.value = "";
          dom.filterDateStart.removeAttribute("max");
        }
        if (dom.filterDateEnd) {
          dom.filterDateEnd.value = "";
          dom.filterDateEnd.removeAttribute("min");
        }
        state.currentPage = 1;
        renderTable();
      },
    });
  }

  const multiCols = [
    { key: "truck", colLabel: STRINGS.colTruck },
    { key: "forest", colLabel: STRINGS.colForest },
    { key: "kiln", colLabel: STRINGS.colKiln },
  ];

  multiCols.forEach(({ key, colLabel }) => {
    const selected = state.filters[key] || [];
    if (selected.length > 0) {
      activeTags.push({
        colLabel,
        valText: selected.join(", "),
        onClear: () => {
          state.filters[key] = [];
          if (state.activePopoverKey === key) {
            renderFilterPopoverList();
          }
          state.currentPage = 1;
          renderTable();
        },
      });
    }
  });

  if (state.filters.remarks.trim()) {
    activeTags.push({
      colLabel: STRINGS.colRemarks,
      valText: state.filters.remarks.trim(),
      onClear: () => {
        state.filters.remarks = "";
        if (dom.filterRemarks) dom.filterRemarks.value = "";
        state.currentPage = 1;
        renderTable();
      },
    });
  }

  if (activeTags.length === 0) {
    dom.activeFiltersBar.hidden = true;
    dom.activeFiltersItems.innerHTML = "";
    return;
  }

  dom.activeFiltersBar.hidden = false;
  dom.activeFiltersItems.innerHTML = "";

  activeTags.forEach(({ colLabel, valText, onClear }) => {
    const tag = document.createElement("span");
    tag.className = "active-filter-tag";

    const colSpan = document.createElement("span");
    colSpan.className = "active-filter-tag-col";
    colSpan.textContent = `${colLabel}:`;

    const valSpan = document.createElement("span");
    valSpan.className = "active-filter-tag-val";
    valSpan.textContent = valText;
    valSpan.title = valText;

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "active-filter-remove";
    removeBtn.setAttribute("aria-label", `${STRINGS.btnClearFilters} ${colLabel}`);
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", onClear);

    tag.appendChild(colSpan);
    tag.appendChild(valSpan);
    tag.appendChild(removeBtn);
    dom.activeFiltersItems.appendChild(tag);
  });
}

function positionFilterPopover() {
  if (!dom.columnFilterPopover || !state.activePopoverKey) return;
  const triggerBtn = getFilterTriggersMap()[state.activePopoverKey];
  if (!triggerBtn) return;

  const rect = triggerBtn.getBoundingClientRect();
  const popover = dom.columnFilterPopover;
  const margin = 12;
  const popoverWidth = Math.min(280, Math.max(220, rect.width + 48), window.innerWidth - margin * 2);
  popover.style.width = `${popoverWidth}px`;

  let left = rect.left;
  if (left + popoverWidth > window.innerWidth - margin) {
    left = window.innerWidth - margin - popoverWidth;
  }
  if (left < margin) left = margin;

  const popoverHeight = popover.offsetHeight || 300;
  const spaceBelow = window.innerHeight - rect.bottom - margin;
  const spaceAbove = rect.top - margin;

  let top = rect.bottom + 6;
  if (spaceBelow < popoverHeight && spaceAbove > spaceBelow) {
    top = Math.max(margin, rect.top - popoverHeight - 6);
  } else if (top + popoverHeight > window.innerHeight - margin) {
    top = Math.max(margin, window.innerHeight - margin - popoverHeight);
  }

  popover.style.left = `${Math.round(left)}px`;
  popover.style.top = `${Math.round(top)}px`;
}

function renderFilterPopoverList() {
  if (!dom.filterPopoverList || !state.activePopoverKey) return;
  const key = state.activePopoverKey;
  const entries = state.filterOptionsCache[key] || [];
  const selectedValues = state.filters[key] || [];

  dom.filterPopoverList.innerHTML = "";

  if (entries.length === 0) {
    const empty = document.createElement("div");
    empty.className = "filter-popover-empty";
    empty.textContent = STRINGS.optionEmptyList;
    dom.filterPopoverList.appendChild(empty);
    return;
  }

  entries.forEach((entry) => {
    const isChecked = selectedValues.includes(entry.value);
    const labelEl = document.createElement("label");
    labelEl.className = `filter-popover-option${isChecked ? " is-selected" : ""}`;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "filter-popover-checkbox";
    checkbox.value = entry.value;
    checkbox.checked = isChecked;

    checkbox.addEventListener("change", () => {
      const current = state.filters[key] || [];
      if (checkbox.checked) {
        if (!current.includes(entry.value)) {
          state.filters[key] = [...current, entry.value];
        }
      } else {
        state.filters[key] = current.filter((v) => v !== entry.value);
      }
      labelEl.classList.toggle("is-selected", checkbox.checked);
      state.currentPage = 1;
      renderTable();
    });

    const textSpan = document.createElement("span");
    textSpan.className = "filter-popover-option-label";
    textSpan.textContent = entry.label;
    textSpan.title = entry.label;

    labelEl.appendChild(checkbox);
    labelEl.appendChild(textSpan);
    dom.filterPopoverList.appendChild(labelEl);
  });
}

function openFilterPopover(key) {
  if (!dom.columnFilterPopover) return;
  if (state.activePopoverKey === key && !dom.columnFilterPopover.hidden) {
    closeFilterPopover();
    return;
  }

  const triggers = getFilterTriggersMap();
  Object.entries(triggers).forEach(([k, btn]) => {
    btn?.setAttribute("aria-expanded", k === key ? "true" : "false");
  });

  state.activePopoverKey = key;

  renderFilterPopoverList();
  dom.columnFilterPopover.hidden = false;
  positionFilterPopover();
}

function closeFilterPopover(restoreFocus = false) {
  if (!dom.columnFilterPopover || dom.columnFilterPopover.hidden) return;
  const prevKey = state.activePopoverKey;
  dom.columnFilterPopover.hidden = true;
  state.activePopoverKey = null;

  const triggers = getFilterTriggersMap();
  Object.values(triggers).forEach((btn) => btn?.setAttribute("aria-expanded", "false"));

  if (restoreFocus && prevKey && triggers[prevKey]) {
    triggers[prevKey].focus();
  }
}

function renderFilterSelects() {
  // Truck, Forest, Kiln filter options (ascending order)
  const buildCategoryEntries = (category, recordKey) => {
    const uniqueValues = new Set();
    state.options[category].forEach((opt) => {
      if (opt.value) uniqueValues.add(opt.value);
    });
    state.records.forEach((rec) => {
      if (rec[recordKey]) uniqueValues.add(rec[recordKey]);
    });
    return Array.from(uniqueValues)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
      .map((val) => ({ value: val, label: val }));
  };

  state.filterOptionsCache.truck = buildCategoryEntries("truck", "truck_number");
  state.filterOptionsCache.forest = buildCategoryEntries("forest", "wood_forest");
  state.filterOptionsCache.kiln = buildCategoryEntries("kiln", "kiln_number");

  // Prune any checked values that no longer exist
  ["truck", "forest", "kiln"].forEach((key) => {
    const validSet = new Set(state.filterOptionsCache[key].map((item) => item.value));
    state.filters[key] = (state.filters[key] || []).filter((val) => validSet.has(val));
  });

  updateFilterTriggersUI();
  if (state.activePopoverKey) {
    renderFilterPopoverList();
    positionFilterPopover();
  }
}

function renderSortIndicators() {
  document.querySelectorAll(".sort-btn").forEach((btn) => {
    const col = btn.getAttribute("data-sort-col");
    if (col === state.sort.column) {
      btn.setAttribute("data-sort-dir", state.sort.direction);
    } else {
      btn.removeAttribute("data-sort-dir");
    }
  });
}

function renderTable() {
  if (!dom.recordsTbody) return;

  const filtersActive = hasActiveFilters();
  if (dom.clearFiltersBtn) dom.clearFiltersBtn.hidden = !filtersActive;
  updateFilterTriggersUI();
  renderActiveFiltersBar();

  if (state.isLoading) {
    dom.recordsTbody.innerHTML = `
      <tr>
        <td colspan="6" class="table-state-cell">
          <div class="state-box">
            <div class="skeleton-bar" style="margin-bottom: 10px;"></div>
            <p class="state-desc">${escapeHtml(STRINGS.loadingRecordsText)}</p>
          </div>
        </td>
      </tr>
    `;
    if (dom.recordsCountSummary) dom.recordsCountSummary.textContent = "";
    if (dom.tablePagination) dom.tablePagination.hidden = true;
    return;
  }

  const visibleRecords = getFilteredAndSortedRecords();

  if (dom.recordsCountSummary) {
    dom.recordsCountSummary.textContent = STRINGS.tableCountTemplate
      .replace("{total}", String(state.records.length))
      .replace("{filtered}", String(visibleRecords.length));
  }

  dom.recordsTbody.innerHTML = "";

  if (visibleRecords.length === 0) {
    if (dom.tablePagination) dom.tablePagination.hidden = true;
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 6;
    td.className = "table-state-cell";

    const box = document.createElement("div");
    box.className = "state-box";

    const title = document.createElement("p");
    title.className = "state-title";
    title.textContent =
      state.records.length === 0 ? STRINGS.emptyStateTitle : STRINGS.filteredEmptyTitle;

    const desc = document.createElement("p");
    desc.className = "state-desc";
    desc.textContent =
      state.records.length === 0 ? STRINGS.emptyStateDesc : STRINGS.filteredEmptyDesc;

    box.appendChild(title);
    box.appendChild(desc);
    td.appendChild(box);
    tr.appendChild(td);
    dom.recordsTbody.appendChild(tr);
    return;
  }

  const totalPages = Math.max(1, Math.ceil(visibleRecords.length / PAGE_SIZE));
  if (state.currentPage > totalPages) state.currentPage = totalPages;
  if (state.currentPage < 1) state.currentPage = 1;

  const startIndex = state.isPrinting ? 0 : (state.currentPage - 1) * PAGE_SIZE;
  const pageRecords = state.isPrinting
    ? visibleRecords
    : visibleRecords.slice(startIndex, startIndex + PAGE_SIZE);

  renderPagination(visibleRecords.length, totalPages, startIndex, pageRecords.length);

  const fragment = document.createDocumentFragment();

  pageRecords.forEach((record, index) => {
    const tr = document.createElement("tr");

    // 0. Sequential No Column (1, 2, 3, ...)
    const tdNo = document.createElement("td");
    tdNo.className = "tabular-cell col-no";
    tdNo.setAttribute("data-label", STRINGS.colNo);
    tdNo.textContent = String(startIndex + index + 1);

    // 1. Date Column (DD-MMM-YYYY)
    const tdDate = document.createElement("td");
    tdDate.className = "tabular-cell col-date";
    tdDate.setAttribute("data-label", STRINGS.colDate);
    tdDate.textContent = formatDisplayDate(record.record_date);

    // 2. Truck Number Column
    const tdTruck = document.createElement("td");
    tdTruck.className = "col-truck";
    tdTruck.setAttribute("data-label", STRINGS.colTruck);
    tdTruck.textContent = record.truck_number || "";

    // 3. Wood Forest Column
    const tdForest = document.createElement("td");
    tdForest.className = "col-forest";
    tdForest.setAttribute("data-label", STRINGS.colForest);
    tdForest.textContent = record.wood_forest || "";

    // 4. Kiln Number Column
    const tdKiln = document.createElement("td");
    tdKiln.className = "col-kiln";
    tdKiln.setAttribute("data-label", STRINGS.colKiln);
    tdKiln.textContent = record.kiln_number || "";

    // 5. Remarks Column
    const tdRemarks = document.createElement("td");
    tdRemarks.className = "col-remarks remarks-text";
    tdRemarks.setAttribute("data-label", STRINGS.colRemarks);
    tdRemarks.textContent =
      record.remarks && record.remarks.trim() !== ""
        ? record.remarks
        : STRINGS.emptyRemarksFallback;

    tr.appendChild(tdNo);
    tr.appendChild(tdDate);
    tr.appendChild(tdTruck);
    tr.appendChild(tdForest);
    tr.appendChild(tdKiln);
    tr.appendChild(tdRemarks);

    fragment.appendChild(tr);
  });

  dom.recordsTbody.appendChild(fragment);
}

function getPaginationSequence(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);

  if (left > 2) pages.push("...");
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < totalPages - 1) pages.push("...");
  pages.push(totalPages);
  return pages;
}

function renderPagination(totalItems, totalPages, startIndex, shownCount) {
  if (!dom.tablePagination || !dom.paginationInfo || !dom.paginationControls) return;

  if (state.isPrinting || totalItems <= PAGE_SIZE) {
    dom.tablePagination.hidden = true;
    dom.paginationControls.innerHTML = "";
    dom.paginationInfo.textContent = "";
    return;
  }

  dom.tablePagination.hidden = false;
  const startNum = startIndex + 1;
  const endNum = startIndex + shownCount;

  dom.paginationInfo.textContent = STRINGS.paginationSummaryTemplate
    .replace("{page}", String(state.currentPage))
    .replace("{totalPages}", String(totalPages))
    .replace("{start}", String(startNum))
    .replace("{end}", String(endNum))
    .replace("{total}", String(totalItems));

  dom.paginationControls.innerHTML = "";

  const goToPage = (page) => {
    state.currentPage = page;
    renderTable();
  };

  // Previous Button
  const prevBtn = document.createElement("button");
  prevBtn.type = "button";
  prevBtn.className = "btn btn-secondary btn-xs page-btn";
  prevBtn.textContent = STRINGS.btnPrevPage;
  prevBtn.disabled = state.currentPage <= 1;
  prevBtn.addEventListener("click", () => goToPage(state.currentPage - 1));
  dom.paginationControls.appendChild(prevBtn);

  // Page Number Buttons
  getPaginationSequence(state.currentPage, totalPages).forEach((entry) => {
    if (entry === "...") {
      const span = document.createElement("span");
      span.className = "page-ellipsis";
      span.textContent = "…";
      dom.paginationControls.appendChild(span);
      return;
    }

    const pageBtn = document.createElement("button");
    pageBtn.type = "button";
    pageBtn.className = `btn btn-secondary btn-xs page-btn${entry === state.currentPage ? " is-active" : ""}`;
    pageBtn.textContent = String(entry);
    if (entry === state.currentPage) {
      pageBtn.setAttribute("aria-current", "page");
    }
    pageBtn.addEventListener("click", () => goToPage(entry));
    dom.paginationControls.appendChild(pageBtn);
  });

  // Next Button
  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "btn btn-secondary btn-xs page-btn";
  nextBtn.textContent = STRINGS.btnNextPage;
  nextBtn.disabled = state.currentPage >= totalPages;
  nextBtn.addEventListener("click", () => goToPage(state.currentPage + 1));
  dom.paginationControls.appendChild(nextBtn);
}

// =============================================================================
// Print / PDF Preparation
// =============================================================================

function preparePrintReport() {
  const visibleRecords = getFilteredAndSortedRecords();

  if (dom.printGeneratedDate) {
    dom.printGeneratedDate.textContent = formatDisplayDate(getTodayISO());
  }

  if (dom.printRecordCount) {
    dom.printRecordCount.textContent = String(visibleRecords.length);
  }

  if (dom.printActiveFilters) {
    const activeParts = [];
    if (state.filters.date.trim()) {
      activeParts.push(`${STRINGS.colDate}: ${formatDisplayDate(state.filters.date.trim())}`);
    } else if (state.filters.dateStart || state.filters.dateEnd) {
      const startText = state.filters.dateStart
        ? formatDisplayDate(state.filters.dateStart)
        : "—";
      const endText = state.filters.dateEnd
        ? formatDisplayDate(state.filters.dateEnd)
        : "—";
      activeParts.push(`${STRINGS.colDate}: ${startText} ~ ${endText}`);
    }
    if (state.filters.truck.length > 0) {
      activeParts.push(`${STRINGS.colTruck}: ${state.filters.truck.join(", ")}`);
    }
    if (state.filters.forest.length > 0) {
      activeParts.push(`${STRINGS.colForest}: ${state.filters.forest.join(", ")}`);
    }
    if (state.filters.kiln.length > 0) {
      activeParts.push(`${STRINGS.colKiln}: ${state.filters.kiln.join(", ")}`);
    }
    if (state.filters.remarks.trim()) {
      activeParts.push(`${STRINGS.colRemarks}: ${state.filters.remarks.trim()}`);
    }

    dom.printActiveFilters.textContent =
      activeParts.length > 0 ? activeParts.join(" | ") : STRINGS.printNoFiltersText;
  }
}

function handlePrintPdf() {
  state.isPrinting = true;
  preparePrintReport();
  renderTable();
  window.print();
}

// =============================================================================
// Helpers & Notifications
// =============================================================================

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function showToast(message, type = "info") {
  if (!dom.toastContainer) return;

  const toast = document.createElement("div");
  toast.className = `toast ${type === "success" ? "toast-success" : type === "error" ? "toast-error" : ""}`;
  toast.textContent = message;

  dom.toastContainer.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3400);
}

// =============================================================================
// Event Listeners
// =============================================================================

function bindEvents() {
  // Single Date Filter
  dom.filterDate?.addEventListener("change", () => {
    state.filters.date = dom.filterDate.value || "";
    if (state.filters.date) {
      state.filters.dateStart = "";
      state.filters.dateEnd = "";
      if (dom.filterDateStart) {
        dom.filterDateStart.value = "";
        dom.filterDateStart.removeAttribute("max");
      }
      if (dom.filterDateEnd) {
        dom.filterDateEnd.value = "";
        dom.filterDateEnd.removeAttribute("min");
      }
    }
    state.currentPage = 1;
    renderTable();
  });

  // Remarks Textbox Search Filter
  dom.filterRemarks?.addEventListener("input", () => {
    state.filters.remarks = dom.filterRemarks.value || "";
    state.currentPage = 1;
    renderTable();
  });

  // Checkbox Dropdown Filter Triggers (Truck, Forest, Kiln)
  Object.entries(getFilterTriggersMap()).forEach(([key, triggerBtn]) => {
    triggerBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      openFilterPopover(key);
    });
  });

  dom.filterPopoverClear?.addEventListener("click", () => {
    if (!state.activePopoverKey) return;
    state.filters[state.activePopoverKey] = [];
    renderFilterPopoverList();
    state.currentPage = 1;
    renderTable();
  });

  dom.filterPopoverDone?.addEventListener("click", () => {
    closeFilterPopover(true);
  });

  // Close popover when clicking outside or scrolling table horizontally
  document.addEventListener("click", (e) => {
    if (!dom.columnFilterPopover || dom.columnFilterPopover.hidden) return;
    const target = e.target;
    if (!(target instanceof Node)) return;
    if (dom.columnFilterPopover.contains(target)) return;
    if (target instanceof Element && target.closest(".filter-dropdown-trigger")) return;
    closeFilterPopover();
  });

  dom.tableScrollWrap?.addEventListener("scroll", () => {
    if (state.activePopoverKey) positionFilterPopover();
  });

  window.addEventListener("resize", () => {
    if (state.activePopoverKey) positionFilterPopover();
  });

  window.addEventListener(
    "scroll",
    () => {
      if (state.activePopoverKey) positionFilterPopover();
    },
    { passive: true }
  );

  // Date Range Filters (Start Date & End Date)
  const handleDateRangeChange = () => {
    const startVal = dom.filterDateStart?.value || "";
    const endVal = dom.filterDateEnd?.value || "";

    state.filters.dateStart = startVal;
    state.filters.dateEnd = endVal;

    if (dom.filterDateEnd) {
      if (startVal) dom.filterDateEnd.min = startVal;
      else dom.filterDateEnd.removeAttribute("min");
    }
    if (dom.filterDateStart) {
      if (endVal) dom.filterDateStart.max = endVal;
      else dom.filterDateStart.removeAttribute("max");
    }

    if ((startVal || endVal) && dom.filterDate) {
      state.filters.date = "";
      dom.filterDate.value = "";
    }

    state.currentPage = 1;
    renderTable();
  };

  dom.filterDateStart?.addEventListener("change", handleDateRangeChange);
  dom.filterDateEnd?.addEventListener("change", handleDateRangeChange);

  const clearAllFilters = () => {
    state.filters = {
      date: "",
      dateStart: "",
      dateEnd: "",
      truck: [],
      forest: [],
      kiln: [],
      remarks: "",
    };
    if (dom.filterDate) dom.filterDate.value = "";
    if (dom.filterRemarks) dom.filterRemarks.value = "";
    if (dom.filterDateStart) {
      dom.filterDateStart.value = "";
      dom.filterDateStart.removeAttribute("max");
    }
    if (dom.filterDateEnd) {
      dom.filterDateEnd.value = "";
      dom.filterDateEnd.removeAttribute("min");
    }
    if (state.activePopoverKey) {
      renderFilterPopoverList();
    }
    state.currentPage = 1;
    renderTable();
  };

  dom.clearFiltersBtn?.addEventListener("click", clearAllFilters);

  // Column Sorting
  document.querySelectorAll(".sort-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const col = btn.getAttribute("data-sort-col");
      if (!col) return;

      if (state.sort.column === col) {
        state.sort.direction = state.sort.direction === "asc" ? "desc" : "asc";
      } else {
        state.sort.column = col;
        state.sort.direction = col === "record_date" ? "desc" : "asc";
      }

      state.currentPage = 1;
      renderSortIndicators();
      renderTable();
    });
  });

  // Close Filter Popover on Escape Key
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (dom.columnFilterPopover && !dom.columnFilterPopover.hidden) closeFilterPopover(true);
    }
  });

  // Header Page Reload & Table Print as PDF Buttons
  dom.headerReloadBtn?.addEventListener("click", () => {
    window.location.reload();
  });
  dom.tablePrintBtn?.addEventListener("click", handlePrintPdf);
  window.addEventListener("beforeprint", () => {
    state.isPrinting = true;
    preparePrintReport();
    renderTable();
  });
  window.addEventListener("afterprint", () => {
    state.isPrinting = false;
    renderTable();
  });

  // Retry Supabase Connection
  dom.retrySyncBtn?.addEventListener("click", () => {
    loadInitialData();
  });
}

// =============================================================================
// Bootstrap
// =============================================================================

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
}

function init() {
  applyStrings();
  bindEvents();
  registerServiceWorker();
  loadInitialData();
}

init();
