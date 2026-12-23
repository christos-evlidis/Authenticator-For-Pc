/** Renders a 24-hour intensity heatmap grid (unique chart type for Traffic by Hour of Day). */
export function chartHoursRender(container, { values = [] }) {
  if (!container) return;
  container.replaceChildren();

  const hours = Array.from({ length: 24 }, (_, h) => Number(values[h]) || 0);
  const maxVal = Math.max(...hours, 0);
  if (maxVal <= 0) {
    const empty = document.createElement("div");
    empty.className = "dash-chart__empty";
    empty.textContent = "No Data.";
    container.append(empty);
    return;
  }

  const wrap = document.createElement("div");
  wrap.className = "dash-hours";

  const grid = document.createElement("div");
  grid.className = "dash-hours__grid";

  hours.forEach((val, h) => {
    const intensity = maxVal > 0 ? val / maxVal : 0;
    const alpha = val === 0 ? 0 : 0.18 + intensity * 0.82;
    const label = `${String(h).padStart(2, "0")}:00`;

    const cell = document.createElement("div");
    cell.className = "dash-hours__cell";
    cell.title = `${label} UTC — ${val.toLocaleString()} requests`;
    if (val > 0) {
      cell.style.background = `rgba(79, 143, 247, ${alpha.toFixed(2)})`;
      cell.classList.add("is-active");
    }
    cell.innerHTML = `
      <span class="dash-hours__hour">${String(h).padStart(2, "0")}</span>
      <strong class="dash-hours__count">${val > 0 ? val.toLocaleString() : "0"}</strong>
    `;
    grid.append(cell);
  });

  const footer = document.createElement("div");
  footer.className = "dash-hours__footer";
  footer.innerHTML = `<span>00:00 – 23:00 UTC</span><span>Peak: <strong>${maxVal.toLocaleString()}</strong> req/hr</span>`;

  wrap.append(grid, footer);
  container.append(wrap);
}
