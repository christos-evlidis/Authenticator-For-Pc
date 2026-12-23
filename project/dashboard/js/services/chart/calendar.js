/** Renders a GitHub-style 52-week contribution heatmap grid. */
export function chartCalendarRender(container, { days = [], legendContainer = null }) {
  if (!container) return;
  container.replaceChildren();

  const countMap = new Map();
  let maxCount = 0;
  days.forEach((d) => {
    const val = Number(d.count) || 0;
    countMap.set(d.date, val);
    if (val > maxCount) maxCount = val;
  });
  if (maxCount <= 0) {
    const empty = document.createElement("div");
    empty.className = "dash-chart__empty";
    empty.textContent = "No Data.";
    container.append(empty);
    legendContainer?.replaceChildren();
    return;
  }

  // Build 53 weeks ending today (UTC), aligned to Sunday
  const today = new Date();
  const endUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const startUtc = new Date(endUtc);
  startUtc.setUTCDate(startUtc.getUTCDate() - 364);
  startUtc.setUTCDate(startUtc.getUTCDate() - startUtc.getUTCDay());

  const cells = [];
  const cursor = new Date(startUtc);
  while (cursor <= endUtc) {
    const iso = cursor.toISOString().slice(0, 10);
    cells.push({
      iso,
      count: countMap.get(iso) || 0,
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  const wrap = document.createElement("div");
  wrap.className = "dash-cal";

  const grid = document.createElement("div");
  grid.className = "dash-cal__grid";

  cells.forEach((c) => {
    const cell = document.createElement("div");
    cell.className = "dash-cal__cell";
    if (c.count > 0 && maxCount > 0) {
      const ratio = c.count / maxCount;
      const lvl = ratio <= 0.25 ? 1 : ratio <= 0.5 ? 2 : ratio <= 0.75 ? 3 : 4;
      cell.classList.add(`lvl-${lvl}`);
    }
    cell.title = `${c.iso} — ${c.count.toLocaleString()} requests`;
    grid.append(cell);
  });

  wrap.append(grid);
  container.append(wrap);

  if (legendContainer) {
    legendContainer.innerHTML = `
      <span class="dash-cal__legend">
        <span>Less</span>
        <span class="dash-cal__swatch"></span>
        <span class="dash-cal__swatch lvl-1"></span>
        <span class="dash-cal__swatch lvl-2"></span>
        <span class="dash-cal__swatch lvl-3"></span>
        <span class="dash-cal__swatch lvl-4"></span>
        <span>More</span>
      </span>
    `;
  }
}
