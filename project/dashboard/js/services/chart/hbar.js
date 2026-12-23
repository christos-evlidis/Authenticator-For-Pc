/** Renders a horizontal breakdown bar list (e.g. Country, Language, OS, Extension Version). */
export function chartHbarRender(container, { items = [], color = "#4f8ff7", emptyText = "No Data." }) {
  if (!container) return;
  container.replaceChildren();

  const total = items.reduce((sum, it) => sum + (Number(it.value) || 0), 0);
  if (!items.length || total <= 0) {
    const empty = document.createElement("div");
    empty.className = "dash-chart__empty";
    empty.textContent = emptyText;
    container.append(empty);
    return;
  }

  const list = document.createElement("div");
  list.className = "dash-hbar";

  items.forEach((it) => {
    const val = Number(it.value) || 0;
    const exactPct = (val / total) * 100;
    const pct = Math.round(exactPct);
    const widthPct = Math.max(1, exactPct);

    const row = document.createElement("div");
    row.className = "dash-hbar__row";
    row.innerHTML = `
      <div class="dash-hbar__meta">
        <span class="dash-hbar__label">${it.label}</span>
        <span class="dash-hbar__val"><strong>${val.toLocaleString()}</strong></span>
      </div>
      <div class="dash-hbar__track">
        <div class="dash-hbar__fill" style="width:${widthPct.toFixed(1)}%;background:${it.color || color}"></div>
      </div>
    `;
    list.append(row);
  });

  container.append(list);
}
