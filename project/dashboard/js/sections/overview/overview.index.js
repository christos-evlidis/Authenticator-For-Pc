import { appStateGet, appStateSet, appStateSubscribe } from "../../app/app.state.js";
import { PAGE_OVERVIEW, ROUTE_LOGIN } from "../../const/const.api.js";
import { HIDDEN_CLASS, OVERVIEW_ROOT_SELECTOR } from "../../const/const.sections.js";
import { chartAxisComputeLeftPad } from "../../services/chart/axis.js";
import { chartBarRender } from "../../services/chart/bar.js";
import { chartCalendarRender } from "../../services/chart/calendar.js";
import { chartHbarRender } from "../../services/chart/hbar.js";
import { chartHoursRender } from "../../services/chart/hours.js";
import { chartLineRender } from "../../services/chart/line.js";
import { chartPieRender } from "../../services/chart/pie.js";
import { statsApiOverview } from "../../services/stats/api.js";
import { overviewAnimationFadeIn } from "./overview.animation.js";

const LAYOUT_STORAGE_KEY = "dash_overview_layout_v3";

const langNames = new Intl.DisplayNames(["en"], { type: "language" });
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

function formatLanguageLabel(tag) {
  if (!tag || tag === "Other" || tag === "Unknown") return tag;
  try {
    const parts = tag.replace("_", "-").split("-");
    const lang = langNames.of(parts[0]) || parts[0];
    if (parts.length > 1 && parts[1].length === 2) {
      const region = regionNames.of(parts[1].toUpperCase());
      if (region) return `${lang}, ${region}`;
    }
    return lang;
  } catch {
    return tag;
  }
}

/**
 * Widget registry with strict 3-column span rules:
 * - line / bar / hours: allowed [2, 3] (2/3 or 3/3 full width)
 * - hbar: allowed [1, 2] (1/3 or 2/3, never 3/3)
 * - pie: fixed [1] (1/3 square always)
 */
const WIDGETS = [
  { id: "sessions", title: "Total Users", kind: "line", allowedSpans: [2, 3], defaultSpan: 3, hasMetric: true, hasLegend: true },
  { id: "vaults", title: "Vault Updated By Encryption", kind: "bar", allowedSpans: [2, 3], defaultSpan: 2, hasLegend: true },
  { id: "vault-size-dist", title: "Vault Size Distribution", kind: "pie", allowedSpans: [1], defaultSpan: 1, hasLegend: true },
  { id: "active", title: "Active Users Over Time", kind: "line", allowedSpans: [2, 3], defaultSpan: 2, hasLegend: true },
  { id: "by-country", title: "Users By Country / Region", kind: "hbar", allowedSpans: [1, 2], defaultSpan: 1 },
  { id: "new-users", title: "New Users Per Day", kind: "line", allowedSpans: [2, 3], defaultSpan: 2, hasLegend: true },
  { id: "by-language", title: "Users By Language", kind: "hbar", allowedSpans: [1, 2], defaultSpan: 1 },
  { id: "by-os", title: "Users By OS", kind: "hbar", allowedSpans: [1, 2], defaultSpan: 1 },
  { id: "by-browser", title: "Users By Browser", kind: "hbar", allowedSpans: [1, 2], defaultSpan: 1 },
  { id: "by-ext-version", title: "Users By Extension Version", kind: "hbar", allowedSpans: [1, 2], defaultSpan: 2 },
  { id: "avg-vault-size", title: "Average Vault Size Over Time", kind: "line", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
  { id: "vault-actions", title: "Vault Actions Over Time", kind: "bar", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
  { id: "traffic-hours", title: "Traffic By Hour Of Day", kind: "hours", allowedSpans: [2, 3], defaultSpan: 3 },
  { id: "errors", title: "Error Requests Over Time", kind: "bar", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
  { id: "latency", title: "API Response Time Over Time", kind: "line", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
  { id: "cpu", title: "CPU Usage Over Time", kind: "line", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
  { id: "ram", title: "RAM Usage Over Time", kind: "line", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
  { id: "disk-db", title: "Disk & Database Size Over Time", kind: "bar", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
  { id: "network", title: "Network Bandwidth Over Time", kind: "bar", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
  { id: "api-requests", title: "API Requests Over Time", kind: "calendar", allowedSpans: [3], defaultSpan: 3, hasMetric: true, metricField: "overview-requests-total", hasLegend: true },
  { id: "actions-breakdown", title: "Actions Breakdown Over Time", kind: "bar", allowedSpans: [2, 3], defaultSpan: 3, hasLegend: true },
];

const WIDGET_MAP = new Map(WIDGETS.map((w) => [w.id, w]));

let overviewReqId = 0;
let isEditing = false;
let lastData = null;
let activeDragId = null;
let rows = loadLayout();

function packIntoRows(flatItems) {
  const packed = [];
  let cur = [];
  let col = 1;
  for (const item of flatItems) {
    if (cur.length && col + item.span - 1 > 3) {
      packed.push(cur);
      cur = [];
      col = 1;
    }
    cur.push({ id: item.id, col, span: item.span });
    col += item.span;
  }
  if (cur.length) packed.push(cur);
  return packed;
}

function defaultLayout() {
  return [];
}

function loadLayout() {
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return defaultLayout();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaultLayout();
    const seen = new Set();
    const validRows = [];
    for (const row of parsed) {
      if (!Array.isArray(row)) continue;
      const cleanRow = [];
      let nextCol = 1;
      for (const item of row) {
        const def = WIDGET_MAP.get(item?.id);
        if (!def || seen.has(def.id)) continue;
        const span = def.allowedSpans.includes(item.span) ? item.span : def.defaultSpan;
        const col = Number.isInteger(item.col) && item.col >= nextCol && item.col + span - 1 <= 3 ? item.col : nextCol;
        if (col + span - 1 > 3) continue;
        seen.add(def.id);
        cleanRow.push({ id: def.id, col, span });
        nextCol = col + span;
      }
      if (cleanRow.length) validRows.push(cleanRow);
    }
    return validRows;
  } catch {
    return defaultLayout();
  }
}

function saveLayout() {
  try {
    localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(rows));
  } catch {
    // ignore storage errors
  }
}

function rowTotalSpan(row) {
  return row.reduce((s, it) => s + it.span, 0);
}

function findWidgetPos(id) {
  for (let r = 0; r < rows.length; r += 1) {
    const c = rows[r].findIndex((it) => it.id === id);
    if (c >= 0) return { r, c };
  }
  return null;
}

function removeWidgetById(id) {
  const pos = findWidgetPos(id);
  if (!pos) return null;
  const [item] = rows[pos.r].splice(pos.c, 1);
  if (rows[pos.r].length === 0) rows.splice(pos.r, 1);
  return item;
}

/** Resolves overlaps in a row (shrinking neighbors first, then overflowing to the next row). */
function normalizeRowOverflow(rowIdx, protectedId = null) {
  const row = rows[rowIdx];
  if (!row) return;
  row.sort((a, b) => a.col - b.col);

  const overlaps = (a, b) => a.col < b.col + b.span && b.col < a.col + a.span;

  let guard = 0;
  while (guard++ < 12) {
    row.sort((a, b) => a.col - b.col);
    let conflict = null;
    for (let i = 0; i < row.length - 1; i += 1) {
      if (overlaps(row[i], row[i + 1])) {
        conflict = [row[i], row[i + 1]];
        break;
      }
    }
    if (!conflict) {
      // Also ensure no item extends past column 3
      const oob = row.find((it) => it.col < 1 || it.col + it.span - 1 > 3);
      if (!oob) break;
      oob.col = Math.max(1, Math.min(4 - oob.span, oob.col));
      continue;
    }

    const victim = conflict[0].id === protectedId ? conflict[1] : conflict[0];
    const other = victim === conflict[0] ? conflict[1] : conflict[0];

    const others = row.filter((x) => x !== victim);

    // 1. Try shrinking victim first if it can fit in a truly free column
    const def = WIDGET_MAP.get(victim.id);
    const smaller = def?.allowedSpans.filter((s) => s < victim.span) || [];
    if (smaller.length) {
      const nextSpan = Math.max(...smaller);
      const freeAfterShrink = findFreeCol(others, nextSpan);
      if (freeAfterShrink) {
        victim.span = nextSpan;
        victim.col = freeAfterShrink;
        continue;
      }
    }

    // 2. Try sliding victim to a truly free column in this row
    const freeCol = findFreeCol(others, victim.span);
    if (freeCol) {
      victim.col = freeCol;
      continue;
    }

    // 3. Overflow victim to the next row
    const vIdx = row.indexOf(victim);
    if (vIdx >= 0) row.splice(vIdx, 1);
    victim.col = 1;
    const nextRow = rows[rowIdx + 1];
    if (nextRow && rowTotalSpan(nextRow) + victim.span <= 3) {
      // Place in first open column of nextRow
      const freeCol = findFreeCol(nextRow, victim.span);
      if (freeCol) {
        victim.col = freeCol;
        nextRow.push(victim);
        nextRow.sort((a, b) => a.col - b.col);
        continue;
      }
    }
    rows.splice(rowIdx + 1, 0, [victim]);
  }
}

function findFreeCol(row, span) {
  for (let c = 1; c <= 4 - span; c += 1) {
    const busy = row.some((it) => c < it.col + it.span && it.col < c + span);
    if (!busy) return c;
  }
  return 0;
}

/** Pulls a fitting widget from the row directly below into any open slot in `rowIdx`. */
function tryPullFromNextRow(rowIdx) {
  const nextRow = rows[rowIdx + 1];
  if (!nextRow || !nextRow.length) return;
  for (let i = 0; i < nextRow.length; i += 1) {
    const freeCol = findFreeCol(rows[rowIdx], nextRow[i].span);
    if (freeCol) {
      const [pulled] = nextRow.splice(i, 1);
      if (nextRow.length === 0) rows.splice(rowIdx + 1, 1);
      pulled.col = freeCol;
      rows[rowIdx].push(pulled);
      rows[rowIdx].sort((a, b) => a.col - b.col);
      return;
    }
  }
}

/** Moves a widget to (targetRowIdx, targetCol 1..3) without teleporting to earlier rows. */
function moveWidgetTo(id, targetRowIdx, targetCol) {
  const pos = findWidgetPos(id);
  if (!pos) return false;
  const curItem = rows[pos.r][pos.c];
  const clampedCol = Math.max(1, Math.min(4 - curItem.span, targetCol));
  if (pos.r === targetRowIdx && curItem.col === clampedCol) return false;

  // If dragging a solo card onto a row it can't share space with, swap the rows directly
  if (
    pos.r !== targetRowIdx &&
    rows[pos.r].length === 1 &&
    rows[targetRowIdx] &&
    curItem.span + rowTotalSpan(rows[targetRowIdx]) > 3
  ) {
    [rows[pos.r], rows[targetRowIdx]] = [rows[targetRowIdx], rows[pos.r]];
    return true;
  }

  const [item] = rows[pos.r].splice(pos.c, 1);
  let adjRow = targetRowIdx;
  if (rows[pos.r].length === 0) {
    rows.splice(pos.r, 1);
    if (pos.r < adjRow) adjRow -= 1;
  }

  item.col = clampedCol;
  adjRow = Math.max(0, Math.min(rows.length, adjRow));
  if (adjRow === rows.length) {
    rows.push([item]);
  } else {
    rows[adjRow].push(item);
    normalizeRowOverflow(adjRow, id);
  }
  return true;
}

function capturePanelRects() {
  const map = new Map();
  document.querySelectorAll(".dash-overview .dash-panel[data-widget-id]").forEach((el) => {
    map.set(el.dataset.widgetId, el.getBoundingClientRect());
  });
  return map;
}

function animatePanelFlip(prevRects, skipId = null) {
  if (!prevRects || !prevRects.size) return;
  document.querySelectorAll(".dash-overview .dash-panel[data-widget-id]").forEach((el) => {
    const id = el.dataset.widgetId;
    if (id === activeDragId || id === skipId) return;
    const prev = prevRects.get(id);
    if (!prev) return;
    const next = el.getBoundingClientRect();
    const dx = prev.left - next.left;
    const dy = prev.top - next.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    el.style.transition = "none";
    el.style.transform = `translate(${dx}px, ${dy}px)`;
    void el.offsetWidth;
    el.style.transition = "transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)";
    el.style.transform = "";
    el.addEventListener(
      "transitionend",
      () => {
        el.style.transition = "";
      },
      { once: true },
    );
  });
}

/** Moves existing .dash-panel DOM nodes into the current 2D rows without re-rendering SVGs. */
function reflowPanelsWithFlip(extraPanel = null) {
  const root = document.querySelector(OVERVIEW_ROOT_SELECTOR);
  if (!root) return;
  const prevRects = capturePanelRects();

  const existing = new Map();
  root.querySelectorAll(".dash-panel[data-widget-id]").forEach((el) => {
    existing.set(el.dataset.widgetId, el);
  });
  if (extraPanel?.dataset?.widgetId) {
    existing.set(extraPanel.dataset.widgetId, extraPanel);
  }

  root.querySelectorAll(".dash-row, .dash-overview__empty").forEach((r) => r.remove());

  let spanChanged = false;
  if (!rows.length) {
    const empty = document.createElement("div");
    empty.className = "dash-overview__empty";
    empty.innerHTML = `<strong>No Graphs Added</strong><span>${isEditing ? "Pick a graph from the bar above to add it." : "Click Edit in the top right to add graphs."}</span>`;
    root.append(empty);
    return;
  }

  rows.forEach((row, rIdx) => {
    const rowEl = document.createElement("div");
    rowEl.className = "dash-row";
    rowEl.dataset.rowIndex = String(rIdx);
    row.forEach((item) => {
      const panel = existing.get(item.id);
      if (!panel) return;
      if (panel.dataset.span !== String(item.span)) {
        panel.dataset.span = String(item.span);
        spanChanged = true;
      }
      panel.style.gridColumn = `${item.col} / span ${item.span}`;
      rowEl.append(panel);
    });
    root.append(rowEl);
  });

  if (spanChanged && lastData) {
    renderCharts(lastData);
  }

  animatePanelFlip(prevRects);
}

function rebuildWithFlip(skipId = null) {
  const prevRects = capturePanelRects();
  buildOverviewDom();
  if (lastData) renderCharts(lastData);
  animatePanelFlip(prevRects, skipId);
}

function getOrCreateTrashZone() {
  let zone = document.querySelector(".dash-trash-zone");
  if (!zone) {
    zone = document.createElement("div");
    zone.className = "dash-trash-zone";
    zone.innerHTML = `
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        <path d="M10 11v6M14 11v6" />
        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
      </svg>
    `;
    document.body.append(zone);
  }
  return zone;
}

function startPointerDrag(e, panel, def, opts = {}) {
  if (!isEditing) return;
  if (e.button !== 0) return;
  if (e.target.closest(".dash-panel__resize-handle")) return;
  e.preventDefault();

  const rect = opts.initialRect || panel.getBoundingClientRect();
  const offsetX = opts.centerOnCursor ? rect.width / 2 : e.clientX - rect.left;
  const offsetY = opts.centerOnCursor ? rect.height / 2 : e.clientY - rect.top;

  const ghost = panel.cloneNode(true);
  ghost.classList.add("dash-panel--floating");
  ghost.style.width = `${rect.width}px`;
  ghost.style.height = `${rect.height}px`;
  ghost.style.left = `${e.clientX - offsetX}px`;
  ghost.style.top = `${e.clientY - offsetY}px`;
  document.body.append(ghost);

  const trashZone = getOrCreateTrashZone();
  requestAnimationFrame(() => trashZone.classList.add("is-visible"));

  activeDragId = def.id;
  panel.classList.add("dash-panel--placeholder");
  document.body.style.cursor = "grabbing";
  const startPos = findWidgetPos(def.id);
  const draggedSpan = startPos ? rows[startPos.r][startPos.c].span : def.defaultSpan;
  const baseRows = structuredClone(rows);
  let lastPreviewKey = "";
  let lastSwapAt = 0;

  const isOverTrash = (x, y) => {
    const tr = trashZone.getBoundingClientRect();
    const pad = 16;
    return x >= tr.left - pad && x <= tr.right + pad && y >= tr.top - pad && y <= tr.bottom + pad;
  };

  const onMove = (ev) => {
    const ghostLeft = ev.clientX - offsetX;
    const ghostTop = ev.clientY - offsetY;
    ghost.style.left = `${ghostLeft}px`;
    ghost.style.top = `${ghostTop}px`;

    const overTrash = isOverTrash(ev.clientX, ev.clientY);
    trashZone.classList.toggle("is-hover", overTrash);
    ghost.classList.toggle("is-over-trash", overTrash);
    if (overTrash) {
      if (lastPreviewKey !== "trash") {
        lastPreviewKey = "trash";
        rows = structuredClone(baseRows);
        removeWidgetById(activeDragId);
        reflowPanelsWithFlip();
      }
      return;
    }

    const now = performance.now();
    if (now - lastSwapAt < 240) return;

    const probeX = ghostLeft + rect.width / 2;
    const probeY = ghostTop + rect.height / 2;

    const rowEls = [...document.querySelectorAll(".dash-overview .dash-row")];
    if (!rowEls.length && lastPreviewKey === "trash") {
      rows = structuredClone(baseRows);
      lastPreviewKey = "";
      lastSwapAt = now;
      reflowPanelsWithFlip(panel);
      return;
    }
    const hitRowEl = rowEls.find((el) => {
      const r = el.getBoundingClientRect();
      return probeY >= r.top && probeY <= r.bottom;
    });
    if (!hitRowEl) return;

    const targetRowIdx = Number(hitRowEl.dataset.rowIndex);
    const rr = hitRowEl.getBoundingClientRect();

    const rel = (ghostLeft + (rr.width / 6) - rr.left) / Math.max(1, rr.width);
    const rawCol = Math.floor(rel * 3) + 1;
    const targetCol = Math.max(1, Math.min(4 - draggedSpan, rawCol));

    const previewKey = `${targetRowIdx}:${targetCol}`;
    if (previewKey === lastPreviewKey) return;

    const candidate = structuredClone(baseRows);
    const prevRows = rows;
    rows = candidate;
    const moved = moveWidgetTo(activeDragId, targetRowIdx, targetCol);
    if (moved || JSON.stringify(rows) !== JSON.stringify(prevRows)) {
      lastPreviewKey = previewKey;
      lastSwapAt = now;
      reflowPanelsWithFlip(panel);
    } else {
      rows = prevRows;
    }
  };

  const onUp = (ev) => {
    window.removeEventListener("mousemove", onMove);
    window.removeEventListener("mouseup", onUp);
    document.body.style.cursor = "";
    ghost.remove();

    const overTrash = isOverTrash(ev.clientX, ev.clientY);
    trashZone.classList.remove("is-visible", "is-hover");

    const droppedId = activeDragId;
    activeDragId = null;

    if (overTrash && droppedId) {
      removeWidgetById(droppedId);
    }

    saveLayout();
    rebuildWithFlip();
  };

  window.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp);
}

function attachResizeHandle(panel, item, def, side) {
  const handle = document.createElement("div");
  handle.className = `dash-panel__resize-handle dash-panel__resize-handle--${side}`;
  handle.title = "Drag edge to resize";
  handle.addEventListener("mousedown", (e) => {
    if (!isEditing) return;
    e.preventDefault();
    e.stopPropagation();
    handle.classList.add("is-resizing");

    const rowEl = panel.closest(".dash-row");
    const rowRect = rowEl.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(rowEl).gap) || 18;
    const colW = (rowRect.width - gap * 2) / 3;

    const startX = e.clientX;
    const startCol = item.col;
    const startSpan = item.span;
    const rightEdgeCol = startCol + startSpan; // exclusive (2..4)
    const minSpan = Math.min(...def.allowedSpans);
    const maxSpan = Math.max(...def.allowedSpans);

    let previewCol = startCol;
    let previewSpan = startSpan;

    const preview = document.createElement("div");
    preview.className = "dash-resize-preview";
    const updatePreviewBox = () => {
      const leftPx = rowRect.left + (previewCol - 1) * (colW + gap);
      const widthPx = previewSpan * colW + (previewSpan - 1) * gap;
      preview.style.left = `${leftPx}px`;
      preview.style.top = `${rowRect.top}px`;
      preview.style.width = `${widthPx}px`;
      preview.style.height = `${rowRect.height}px`;
    };
    updatePreviewBox();
    document.body.append(preview);

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const threshold = colW * 0.25;
      if (side === "left") {
        // Shrinking from left moves col right (keeps right edge anchored); expanding moves col left
        const wantSpan = dx > threshold ? minSpan : (dx < -threshold ? maxSpan : startSpan);
        const clampedCol = Math.max(1, rightEdgeCol - wantSpan);
        if (clampedCol + wantSpan <= 4 && def.allowedSpans.includes(wantSpan)) {
          previewCol = clampedCol;
          previewSpan = wantSpan;
          updatePreviewBox();
        }
      } else {
        // Right edge: keeps left edge anchored
        const wantSpan = dx > threshold ? maxSpan : (dx < -threshold ? minSpan : startSpan);
        if (startCol + wantSpan - 1 <= 3 && def.allowedSpans.includes(wantSpan)) {
          previewCol = startCol;
          previewSpan = wantSpan;
          updatePreviewBox();
        }
      }
    };

    const onUp = () => {
      handle.classList.remove("is-resizing");
      preview.remove();
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);

      if (previewCol !== item.col || previewSpan !== item.span) {
        const pos = findWidgetPos(item.id);
        const oldSpan = item.span;
        item.col = previewCol;
        item.span = previewSpan;

        if (pos) {
          normalizeRowOverflow(pos.r, item.id);
          if (previewSpan < oldSpan) {
            tryPullFromNextRow(pos.r);
          }
        }
        saveLayout();
        rebuildWithFlip(item.id);
      }
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });
  panel.append(handle);
}

function seriesMax(labels, series = []) {
  return Math.max(
    ...labels.map((_, i) => series.reduce((sum, s) => sum + (Number(s.values?.[i]) || 0), 0)),
    0,
  );
}

function renderSingleWidget(id, chartEl, legendEl, data, padLeft) {
  if (!chartEl || !data) return;
  switch (id) {
    case "sessions":
      chartLineRender(chartEl, { labels: data.labels, values: data.sessions.values, label: "Users", color: "#4f8ff7", legendContainer: legendEl, padLeft });
      break;
    case "vaults":
      chartBarRender(chartEl, { labels: data.labels, series: data.vaults.series, legendContainer: legendEl, padLeft });
      break;
    case "active":
      chartLineRender(chartEl, { labels: data.labels, values: data.active.values, label: "Active Users", color: "#81c995", legendContainer: legendEl, padLeft });
      break;
    case "new-users":
      chartLineRender(chartEl, { labels: data.labels, values: data.new_users?.values || [], label: "New Users", color: "#4f8ff7", legendContainer: legendEl, padLeft });
      break;
    case "vault-size-dist":
      chartPieRender(chartEl, { items: data.vault_size_dist || [], legendContainer: legendEl, centerLabel: "Vaults" });
      break;
    case "by-country":
      chartHbarRender(chartEl, { items: data.by_country || [], color: "#4f8ff7" });
      break;
    case "by-language":
      chartHbarRender(chartEl, { items: (data.by_language || []).map((it) => ({ ...it, label: formatLanguageLabel(it.label) })), color: "#81c995" });
      break;
    case "by-os":
      chartHbarRender(chartEl, { items: data.by_os || [], color: "#a8c7fa" });
      break;
    case "by-browser":
      chartHbarRender(chartEl, { items: data.by_browser || [], color: "#f6c177" });
      break;
    case "by-ext-version":
      chartHbarRender(chartEl, { items: data.by_ext_version || [], color: "#c4a7e7" });
      break;
    case "avg-vault-size":
      chartLineRender(chartEl, { labels: data.labels, values: data.avg_vault_size?.values || [], label: "Avg KB", color: "#a8c7fa", legendContainer: legendEl, padLeft });
      break;
    case "vault-actions":
      chartBarRender(chartEl, { labels: data.labels, series: data.vault_actions?.series || [], legendContainer: legendEl, padLeft });
      break;
    case "traffic-hours":
      chartHoursRender(chartEl, { values: data.traffic_by_hour?.values || [] });
      break;
    case "errors":
      chartBarRender(chartEl, { labels: data.labels, series: data.errors?.series || [], legendContainer: legendEl, padLeft });
      break;
    case "latency":
      chartLineRender(chartEl, { labels: data.labels, values: data.latency?.values || [], label: "Avg ms", color: "#f6c177", legendContainer: legendEl, padLeft });
      break;
    case "cpu":
      chartLineRender(chartEl, { labels: data.labels, values: data.cpu?.values || [], label: "CPU %", color: "#4f8ff7", legendContainer: legendEl, padLeft });
      break;
    case "ram":
      chartLineRender(chartEl, { labels: data.labels, values: data.ram?.values || [], label: "RAM %", color: "#c4a7e7", legendContainer: legendEl, padLeft });
      break;
    case "disk-db":
      chartBarRender(chartEl, { labels: data.labels, series: data.disk_db?.series || [], legendContainer: legendEl, padLeft });
      break;
    case "network":
      chartBarRender(chartEl, { labels: data.labels, series: data.network?.series || [], legendContainer: legendEl, padLeft });
      break;
    case "api-requests":
      chartCalendarRender(chartEl, { days: data.api_requests?.calendar || [], legendContainer: legendEl });
      break;
    case "actions-breakdown":
      chartBarRender(chartEl, { labels: data.labels, series: data.actions_breakdown?.series || [], legendContainer: legendEl, padLeft });
      break;
    default:
      break;
  }
}

function openWidgetPicker() {
  document.querySelector(".dash-picker-backdrop")?.remove();
  const activeIds = new Set(rows.flat().map((l) => l.id));
  const hiddenWidgets = WIDGETS.filter((w) => !activeIds.has(w.id));

  const backdrop = document.createElement("div");
  backdrop.className = "dash-picker-backdrop";

  const closePicker = () => {
    if (backdrop.classList.contains("is-closing")) return;
    backdrop.classList.remove("is-open");
    backdrop.classList.add("is-closing");
    setTimeout(() => backdrop.remove(), 190);
  };

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closePicker();
  });

  const modal = document.createElement("div");
  modal.className = "dash-picker";

  const header = document.createElement("div");
  header.className = "dash-picker__header";
  header.innerHTML = `<h3 class="dash-picker__title">Add Graphs</h3>`;

  const actions = document.createElement("div");
  actions.className = "dash-picker__actions";

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "dash-icon-btn";
  closeBtn.setAttribute("aria-label", "Close");
  closeBtn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
  closeBtn.addEventListener("click", closePicker);

  actions.append(closeBtn);
  header.append(actions);

  const grid = document.createElement("div");
  grid.className = "dash-picker__grid";

  if (!hiddenWidgets.length) {
    const empty = document.createElement("div");
    empty.className = "dash-picker__empty";
    empty.textContent = "All graphs are already on your Overview.";
    grid.append(empty);
  } else {
    const getMiniSpan = (w) => (w.kind === "pie" || w.kind === "hbar" ? 1 : (w.kind === "calendar" ? 4 : 2));
    const sorted = [...hiddenWidgets].sort((a, b) => getMiniSpan(b) - getMiniSpan(a));

    let pickerRow = null;
    let pickerRowSpan = 0;

    sorted.forEach((w) => {
      const miniSpan = getMiniSpan(w);
      if (!pickerRow || pickerRowSpan + miniSpan > 4) {
        pickerRow = document.createElement("div");
        pickerRow.className = "dash-picker__row";
        grid.append(pickerRow);
        pickerRowSpan = 0;
      }
      pickerRowSpan += miniSpan;

      const card = document.createElement("div");
      card.className = `dash-picker__card dash-picker__card--span-${miniSpan}`;
      card.innerHTML = `<div class="dash-picker__card-title">${w.title}</div><div class="dash-picker__mini"></div>`;
      const miniBox = card.querySelector(".dash-picker__mini");

      card.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        card.classList.add("is-picked");
        closePicker();

        const lastRow = rows[rows.length - 1];
        const freeCol = lastRow ? findFreeCol(lastRow, w.defaultSpan) : 0;
        if (lastRow && freeCol) {
          lastRow.push({ id: w.id, col: freeCol, span: w.defaultSpan });
          lastRow.sort((a, b) => a.col - b.col);
        } else {
          rows.push([{ id: w.id, col: 1, span: w.defaultSpan }]);
        }
        buildOverviewDom();
        if (lastData) renderCharts(lastData);

        const newPanel = document.querySelector(`.dash-overview .dash-panel[data-widget-id="${w.id}"]`);
        if (newPanel) {
          const r = newPanel.getBoundingClientRect();
          const synth = {
            button: 0,
            clientX: e.clientX,
            clientY: e.clientY,
            target: newPanel,
            preventDefault() {},
          };
          startPointerDrag(synth, newPanel, w, { centerOnCursor: true, initialRect: r });
        }
      });

      pickerRow.append(card);
      if (lastData) {
        requestAnimationFrame(() => renderSingleWidget(w.id, miniBox, null, lastData, 28));
      }
    });

    // One-row-at-a-time wheel snap scrolling inside the picker modal
    let pickerWheelLock = false;
    grid.addEventListener(
      "wheel",
      (e) => {
        if (Math.abs(e.deltaY) < 4) return;
        const firstRow = grid.querySelector(".dash-picker__row");
        if (!firstRow) return;
        e.preventDefault();
        if (pickerWheelLock) return;
        pickerWheelLock = true;
        const gap = parseFloat(getComputedStyle(grid).getPropertyValue("--picker-gap")) || 14;
        const stride = firstRow.getBoundingClientRect().height + gap;
        const dir = e.deltaY > 0 ? 1 : -1;
        const curIdx = Math.round(grid.scrollTop / stride);
        grid.scrollTo({ top: Math.max(0, (curIdx + dir) * stride), behavior: "smooth" });
        setTimeout(() => {
          pickerWheelLock = false;
        }, 240);
      },
      { passive: false },
    );
  }

  modal.append(header, grid);
  backdrop.append(modal);
  document.body.append(backdrop);
  requestAnimationFrame(() => backdrop.classList.add("is-open"));
}

/** Builds the DOM skeleton for all active widgets in their exact 2D rows. */
function buildOverviewDom() {
  const root = document.querySelector(OVERVIEW_ROOT_SELECTOR);
  if (!root) return;
  root.replaceChildren();
  root.classList.toggle("is-editing", isEditing);

  if (!rows.length) {
    const empty = document.createElement("div");
    empty.className = "dash-overview__empty";
    empty.innerHTML = `<strong>No Graphs Added</strong><span>Click the edit icon to add graphs.</span>`;
    root.append(empty);
    return;
  }

  rows.forEach((row, rIdx) => {
    const rowEl = document.createElement("div");
    rowEl.className = "dash-row";
    rowEl.dataset.rowIndex = String(rIdx);

    row.forEach((item) => {
      const def = WIDGET_MAP.get(item.id);
      if (!def) return;

      const panel = document.createElement("article");
      panel.className = "dash-panel";
      panel.style.gridColumn = `${item.col} / span ${item.span}`;
      panel.dataset.span = String(item.span);
      if (activeDragId === def.id) {
        panel.classList.add("dash-panel--placeholder");
      }
      panel.dataset.widgetId = def.id;

      const header = document.createElement("header");
      header.className = "dash-panel__header";

      if (def.hasMetric) {
        const heading = document.createElement("div");
        heading.className = "dash-panel__heading";
        const field = def.metricField || "sessions-total";
        heading.innerHTML = `<h2 class="dash-panel__title">${def.title}</h2><strong class="dash-metric__value" data-field="${field}"></strong>`;
        header.append(heading);
      } else {
        const title = document.createElement("h2");
        title.className = "dash-panel__title";
        title.textContent = def.title;
        header.append(title);
      }

      if (def.hasLegend) {
        const legend = document.createElement("div");
        legend.className = "dash-chart__legend";
        legend.dataset.legend = `overview-${def.id}`;
        header.append(legend);
      }

      const chartBox = document.createElement("div");
      chartBox.className = "dash-chart";
      chartBox.dataset.chart = `overview-${def.id}`;

      panel.append(header, chartBox);

      panel.addEventListener("mousedown", (e) => startPointerDrag(e, panel, def));
      if (def.allowedSpans.length > 1) {
        attachResizeHandle(panel, item, def, "left");
        attachResizeHandle(panel, item, def, "right");
      }

      rowEl.append(panel);
    });

    root.append(rowEl);
  });
}

function renderCharts(data) {
  const sessionsTotalEl = document.querySelector('[data-field="sessions-total"]');
  if (sessionsTotalEl) sessionsTotalEl.textContent = data.sessions.total.toLocaleString();
  const reqTotalEl = document.querySelector('[data-field="overview-requests-total"]');
  if (reqTotalEl) reqTotalEl.textContent = (data.api_requests?.total ?? 0).toLocaleString();

  const padLeft = chartAxisComputeLeftPad([
    Math.max(...data.sessions.values, 0),
    seriesMax(data.labels, data.vaults.series),
    Math.max(...data.active.values, 0),
    Math.max(...(data.new_users?.values || []), 0),
    Math.max(...(data.avg_vault_size?.values || []), 0),
    seriesMax(data.labels, data.vault_actions?.series),
    seriesMax(data.labels, data.errors?.series),
    Math.max(...(data.latency?.values || []), 0),
    Math.max(...(data.cpu?.values || []), 0),
    Math.max(...(data.ram?.values || []), 0),
    seriesMax(data.labels, data.disk_db?.series),
  ]);

  const el = (id) => document.querySelector(`[data-chart="overview-${id}"]`);
  const leg = (id) => document.querySelector(`[data-legend="overview-${id}"]`);

  chartLineRender(el("sessions"), {
    labels: data.labels,
    values: data.sessions.values,
    label: "Users",
    color: "#4f8ff7",
    legendContainer: leg("sessions"),
    padLeft,
  });

  chartBarRender(el("vaults"), {
    labels: data.labels,
    series: data.vaults.series,
    legendContainer: leg("vaults"),
    padLeft,
  });

  chartLineRender(el("active"), {
    labels: data.labels,
    values: data.active.values,
    label: "Active Users",
    color: "#81c995",
    legendContainer: leg("active"),
    padLeft,
  });

  chartLineRender(el("new-users"), {
    labels: data.labels,
    values: data.new_users?.values || [],
    label: "New Users",
    color: "#4f8ff7",
    legendContainer: leg("new-users"),
    padLeft,
  });

  chartPieRender(el("vault-size-dist"), {
    items: data.vault_size_dist || [],
    legendContainer: leg("vault-size-dist"),
    centerLabel: "Vaults",
  });

  chartHbarRender(el("by-country"), { items: data.by_country || [], color: "#4f8ff7" });
  chartHbarRender(el("by-language"), {
    items: (data.by_language || []).map((it) => ({ ...it, label: formatLanguageLabel(it.label) })),
    color: "#81c995",
  });
  chartHbarRender(el("by-os"), { items: data.by_os || [], color: "#a8c7fa" });
  chartHbarRender(el("by-browser"), { items: data.by_browser || [], color: "#f6c177" });
  chartHbarRender(el("by-ext-version"), { items: data.by_ext_version || [], color: "#c4a7e7" });

  chartLineRender(el("avg-vault-size"), {
    labels: data.labels,
    values: data.avg_vault_size?.values || [],
    label: "Avg KB",
    color: "#a8c7fa",
    legendContainer: leg("avg-vault-size"),
    padLeft,
  });

  chartBarRender(el("vault-actions"), {
    labels: data.labels,
    series: data.vault_actions?.series || [],
    legendContainer: leg("vault-actions"),
    padLeft,
  });

  chartHoursRender(el("traffic-hours"), {
    values: data.traffic_by_hour?.values || [],
  });

  chartBarRender(el("errors"), {
    labels: data.labels,
    series: data.errors?.series || [],
    legendContainer: leg("errors"),
    padLeft,
  });

  chartLineRender(el("latency"), {
    labels: data.labels,
    values: data.latency?.values || [],
    label: "Avg ms",
    color: "#f6c177",
    legendContainer: leg("latency"),
    padLeft,
  });

  chartLineRender(el("cpu"), {
    labels: data.labels,
    values: data.cpu?.values || [],
    label: "CPU %",
    color: "#4f8ff7",
    legendContainer: leg("cpu"),
    padLeft,
  });

  chartLineRender(el("ram"), {
    labels: data.labels,
    values: data.ram?.values || [],
    label: "RAM %",
    color: "#c4a7e7",
    legendContainer: leg("ram"),
    padLeft,
  });

  chartBarRender(el("disk-db"), {
    labels: data.labels,
    series: data.disk_db?.series || [],
    legendContainer: leg("disk-db"),
    padLeft,
  });

  chartBarRender(el("network"), {
    labels: data.labels,
    series: data.network?.series || [],
    legendContainer: leg("network"),
    padLeft,
  });

  chartCalendarRender(el("api-requests"), {
    days: data.api_requests?.calendar || [],
    legendContainer: leg("api-requests"),
  });

  chartBarRender(el("actions-breakdown"), {
    labels: data.labels,
    series: data.actions_breakdown?.series || [],
    legendContainer: leg("actions-breakdown"),
    padLeft,
  });
}

async function overviewLoad() {
  const reqId = ++overviewReqId;
  const { range } = appStateGet();

  buildOverviewDom();

  const [data] = await Promise.all([
    statsApiOverview(range),
    new Promise((resolve) => setTimeout(resolve, 1000)),
  ]);
  if (reqId !== overviewReqId || !data) return;
  if (data.unauthorized) {
    window.history.replaceState(null, "", ROUTE_LOGIN);
    appStateSet({ authenticated: false });
    return;
  }

  lastData = data;
  renderCharts(data);
}

function overviewRender(state = appStateGet()) {
  const root = document.querySelector(OVERVIEW_ROOT_SELECTOR);
  if (!root) return;

  if (state.authenticated && state.page === PAGE_OVERVIEW) {
    if (root.classList.contains(HIDDEN_CLASS)) {
      void overviewAnimationFadeIn();
    }
    void overviewLoad();
  } else {
    root.classList.add(HIDDEN_CLASS);
  }
}

function overviewInit() {
  const editBtn = document.querySelector('[data-action="toggle-edit"]');
  const addBtn = document.querySelector('[data-action="open-picker"]');

  editBtn?.addEventListener("click", () => {
    isEditing = !isEditing;
    editBtn.classList.toggle("is-active", isEditing);
    addBtn?.classList.toggle(HIDDEN_CLASS, !isEditing);
    document.querySelector(OVERVIEW_ROOT_SELECTOR)?.classList.toggle("is-editing", isEditing);
  });

  addBtn?.addEventListener("click", () => {
    openWidgetPicker();
  });

  overviewRender();
  appStateSubscribe(overviewRender);
}

export { overviewInit, overviewLoad, overviewRender };
