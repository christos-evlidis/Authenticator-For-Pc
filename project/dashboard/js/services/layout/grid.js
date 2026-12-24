/**
 * Shared 3-column editable bento grid engine for fixed-widget sections (Users, Vaults, Traffic, System).
 * Supports drag-to-reorder + anchored left/right edge resize (no add/delete), persisted to localStorage.
 */

function packIntoRows(widgets) {
  const packed = [];
  let cur = [];
  let col = 1;
  for (const w of widgets) {
    if (cur.length && col + w.defaultSpan - 1 > 3) {
      packed.push(cur);
      cur = [];
      col = 1;
    }
    cur.push({ id: w.id, col, span: w.defaultSpan });
    col += w.defaultSpan;
  }
  if (cur.length) packed.push(cur);
  return packed;
}

export function layoutGridCreate({ storageKey, rootSelector, widgets, renderWidget }) {
  const widgetMap = new Map(widgets.map((w) => [w.id, w]));
  let rows = loadRows();
  let isEditing = false;
  let activeDragId = null;
  let lastData = null;

  function loadRows() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return packIntoRows(widgets);
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || !parsed.length) return packIntoRows(widgets);
      const seen = new Set();
      const valid = [];
      for (const row of parsed) {
        if (!Array.isArray(row)) continue;
        const clean = [];
        let nextCol = 1;
        for (const item of row) {
          const def = widgetMap.get(item?.id);
          if (!def || seen.has(def.id)) continue;
          const span = def.allowedSpans.includes(item.span) ? item.span : def.defaultSpan;
          const col = Number.isInteger(item.col) && item.col >= nextCol && item.col + span - 1 <= 3 ? item.col : nextCol;
          if (col + span - 1 > 3) continue;
          seen.add(def.id);
          clean.push({ id: def.id, col, span });
          nextCol = col + span;
        }
        if (clean.length) valid.push(clean);
      }
      // Ensure any new widgets not yet in saved layout are appended
      for (const w of widgets) {
        if (!seen.has(w.id)) {
          valid.push([{ id: w.id, col: 1, span: w.defaultSpan }]);
        }
      }
      return valid.length ? valid : packIntoRows(widgets);
    } catch {
      return packIntoRows(widgets);
    }
  }

  function saveRows() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(rows));
    } catch {
      // ignore storage errors
    }
  }

  function rowTotalSpan(row) {
    return row.reduce((s, it) => s + it.span, 0);
  }

  function findPos(id) {
    for (let r = 0; r < rows.length; r += 1) {
      const c = rows[r].findIndex((it) => it.id === id);
      if (c >= 0) return { r, c };
    }
    return null;
  }

  function findFreeCol(row, span) {
    for (let c = 1; c <= 4 - span; c += 1) {
      const busy = row.some((it) => c < it.col + it.span && it.col < c + span);
      if (!busy) return c;
    }
    return 0;
  }

  function normalizeRowOverflow(rowIdx, protectedId = null) {
    const row = rows[rowIdx];
    if (!row) return;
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
        const oob = row.find((it) => it.col < 1 || it.col + it.span - 1 > 3);
        if (!oob) break;
        oob.col = Math.max(1, Math.min(4 - oob.span, oob.col));
        continue;
      }

      const victim = conflict[0].id === protectedId ? conflict[1] : conflict[0];
      const others = row.filter((x) => x !== victim);
      const def = widgetMap.get(victim.id);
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

      const freeCol = findFreeCol(others, victim.span);
      if (freeCol) {
        victim.col = freeCol;
        continue;
      }

      const vIdx = row.indexOf(victim);
      if (vIdx >= 0) row.splice(vIdx, 1);
      victim.col = 1;
      const nextRow = rows[rowIdx + 1];
      if (nextRow && rowTotalSpan(nextRow) + victim.span <= 3) {
        const fc = findFreeCol(nextRow, victim.span);
        if (fc) {
          victim.col = fc;
          nextRow.push(victim);
          nextRow.sort((a, b) => a.col - b.col);
          continue;
        }
      }
      rows.splice(rowIdx + 1, 0, [victim]);
    }
  }

  function tryPullFromNextRow(rowIdx) {
    const nextRow = rows[rowIdx + 1];
    if (!nextRow || !nextRow.length) return;
    for (let i = 0; i < nextRow.length; i += 1) {
      const fc = findFreeCol(rows[rowIdx], nextRow[i].span);
      if (fc) {
        const [pulled] = nextRow.splice(i, 1);
        if (nextRow.length === 0) rows.splice(rowIdx + 1, 1);
        pulled.col = fc;
        rows[rowIdx].push(pulled);
        rows[rowIdx].sort((a, b) => a.col - b.col);
        return;
      }
    }
  }

  function moveWidgetTo(id, targetRowIdx, targetCol) {
    const pos = findPos(id);
    if (!pos) return false;
    const curItem = rows[pos.r][pos.c];
    const clampedCol = Math.max(1, Math.min(4 - curItem.span, targetCol));
    if (pos.r === targetRowIdx && curItem.col === clampedCol) return false;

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

  function captureRects() {
    const root = document.querySelector(rootSelector);
    const map = new Map();
    root?.querySelectorAll(".dash-panel[data-widget-id]").forEach((el) => {
      map.set(el.dataset.widgetId, el.getBoundingClientRect());
    });
    return map;
  }

  function animateFlip(prevRects, skipId = null) {
    const root = document.querySelector(rootSelector);
    if (!root || !prevRects.size) return;
    root.querySelectorAll(".dash-panel[data-widget-id]").forEach((el) => {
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
      el.addEventListener("transitionend", () => { el.style.transition = ""; }, { once: true });
    });
  }

  function reflowWithFlip() {
    const root = document.querySelector(rootSelector);
    if (!root) return;
    const prevRects = captureRects();
    const existing = new Map();
    root.querySelectorAll(".dash-panel[data-widget-id]").forEach((el) => {
      existing.set(el.dataset.widgetId, el);
    });
    root.querySelectorAll(".dash-row").forEach((r) => r.remove());

    let spanChanged = false;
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

    if (spanChanged && lastData) renderAll(lastData);
    animateFlip(prevRects);
  }

  function rebuildWithFlip(skipId = null) {
    const prevRects = captureRects();
    buildDom();
    if (lastData) renderAll(lastData);
    animateFlip(prevRects, skipId);
  }

  function startDrag(e, panel, def) {
    if (!isEditing || e.button !== 0 || e.target.closest(".dash-panel__resize-handle")) return;
    e.preventDefault();

    const rect = panel.getBoundingClientRect();
    const offsetX = e.clientX - rect.left;
    const offsetY = e.clientY - rect.top;

    const ghost = panel.cloneNode(true);
    ghost.classList.add("dash-panel--floating");
    ghost.style.width = `${rect.width}px`;
    ghost.style.height = `${rect.height}px`;
    ghost.style.left = `${rect.left}px`;
    ghost.style.top = `${rect.top}px`;
    document.body.append(ghost);

    activeDragId = def.id;
    panel.classList.add("dash-panel--placeholder");
    document.body.style.cursor = "grabbing";
    const startPos = findPos(def.id);
    const draggedSpan = startPos ? rows[startPos.r][startPos.c].span : def.defaultSpan;
    const baseRows = structuredClone(rows);
    let lastPreviewKey = "";
    let lastSwapAt = 0;

    const onMove = (ev) => {
      const ghostLeft = ev.clientX - offsetX;
      const ghostTop = ev.clientY - offsetY;
      ghost.style.left = `${ghostLeft}px`;
      ghost.style.top = `${ghostTop}px`;

      const now = performance.now();
      if (now - lastSwapAt < 240) return;

      const probeY = ghostTop + rect.height / 2;
      const root = document.querySelector(rootSelector);
      const rowEls = [...(root?.querySelectorAll(".dash-row") || [])];
      const hitRowEl = rowEls.find((el) => {
        const r = el.getBoundingClientRect();
        return probeY >= r.top && probeY <= r.bottom;
      });
      if (!hitRowEl) return;

      const targetRowIdx = Number(hitRowEl.dataset.rowIndex);
      const rr = hitRowEl.getBoundingClientRect();
      const rel = (ghostLeft + rr.width / 6 - rr.left) / Math.max(1, rr.width);
      const rawCol = Math.floor(rel * 3) + 1;
      const targetCol = Math.max(1, Math.min(4 - draggedSpan, rawCol));

      const previewKey = `${targetRowIdx}:${targetCol}`;
      if (previewKey === lastPreviewKey) return;

      const prevRows = rows;
      rows = structuredClone(baseRows);
      const moved = moveWidgetTo(activeDragId, targetRowIdx, targetCol);
      if (moved || JSON.stringify(rows) !== JSON.stringify(prevRows)) {
        lastPreviewKey = previewKey;
        lastSwapAt = now;
        reflowWithFlip();
      } else {
        rows = prevRows;
      }
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      document.body.style.cursor = "";
      ghost.remove();
      activeDragId = null;
      saveRows();
      rebuildWithFlip();
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  function attachResize(panel, item, def, side) {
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
      const rightEdgeCol = startCol + startSpan;
      const minSpan = Math.min(...def.allowedSpans);
      const maxSpan = Math.max(...def.allowedSpans);

      let previewCol = startCol;
      let previewSpan = startSpan;

      const preview = document.createElement("div");
      preview.className = "dash-resize-preview";
      const updateBox = () => {
        preview.style.left = `${rowRect.left + (previewCol - 1) * (colW + gap)}px`;
        preview.style.top = `${rowRect.top}px`;
        preview.style.width = `${previewSpan * colW + (previewSpan - 1) * gap}px`;
        preview.style.height = `${rowRect.height}px`;
      };
      updateBox();
      document.body.append(preview);

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const threshold = colW * 0.25;
        if (side === "left") {
          const wantSpan = dx > threshold ? minSpan : (dx < -threshold ? maxSpan : startSpan);
          const clampedCol = Math.max(1, rightEdgeCol - wantSpan);
          if (clampedCol + wantSpan <= 4 && def.allowedSpans.includes(wantSpan)) {
            previewCol = clampedCol;
            previewSpan = wantSpan;
            updateBox();
          }
        } else {
          const wantSpan = dx > threshold ? maxSpan : (dx < -threshold ? minSpan : startSpan);
          if (startCol + wantSpan - 1 <= 3 && def.allowedSpans.includes(wantSpan)) {
            previewCol = startCol;
            previewSpan = wantSpan;
            updateBox();
          }
        }
      };

      const onUp = () => {
        handle.classList.remove("is-resizing");
        preview.remove();
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);

        if (previewCol !== item.col || previewSpan !== item.span) {
          const pos = findPos(item.id);
          const oldSpan = item.span;
          item.col = previewCol;
          item.span = previewSpan;
          if (pos) {
            normalizeRowOverflow(pos.r, item.id);
            if (previewSpan < oldSpan) tryPullFromNextRow(pos.r);
          }
          saveRows();
          rebuildWithFlip(item.id);
        }
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
    panel.append(handle);
  }

  function buildDom() {
    const root = document.querySelector(rootSelector);
    if (!root) return;
    root.replaceChildren();
    root.classList.toggle("is-editing", isEditing);

    rows.forEach((row, rIdx) => {
      const rowEl = document.createElement("div");
      rowEl.className = "dash-row";
      rowEl.dataset.rowIndex = String(rIdx);

      row.forEach((item) => {
        const def = widgetMap.get(item.id);
        if (!def) return;

        const panel = document.createElement("article");
        panel.className = "dash-panel";
        panel.style.gridColumn = `${item.col} / span ${item.span}`;
        panel.dataset.span = String(item.span);
        panel.dataset.widgetId = def.id;

        const header = document.createElement("header");
        header.className = "dash-panel__header";

        if (def.metricField) {
          const heading = document.createElement("div");
          heading.className = "dash-panel__heading";
          heading.innerHTML = `<h2 class="dash-panel__title">${def.title}</h2><strong class="dash-metric__value" data-field="${def.metricField}"></strong>`;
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
          legend.dataset.legend = def.id;
          header.append(legend);
        }

        const chartBox = document.createElement("div");
        chartBox.className = "dash-chart";
        chartBox.dataset.chart = def.id;

        panel.append(header, chartBox);
        panel.addEventListener("mousedown", (e) => startDrag(e, panel, def));
        if (def.allowedSpans.length > 1) {
          attachResize(panel, item, def, "left");
          attachResize(panel, item, def, "right");
        }
        rowEl.append(panel);
      });

      root.append(rowEl);
    });
  }

  function renderAll(data) {
    lastData = data;
    const root = document.querySelector(rootSelector);
    if (!root) return;
    widgets.forEach((w) => {
      const chartEl = root.querySelector(`[data-chart="${w.id}"]`);
      const legendEl = root.querySelector(`[data-legend="${w.id}"]`);
      renderWidget(w.id, chartEl, legendEl, data);
    });
  }

  function setEditing(flag) {
    isEditing = Boolean(flag);
    document.querySelector(rootSelector)?.classList.toggle("is-editing", isEditing);
  }

  return { buildDom, renderAll, setEditing };
}
