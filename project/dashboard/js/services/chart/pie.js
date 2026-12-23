const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/** Renders a donut / pie chart with center total and interactive hover tooltip. */
export function chartPieRender(container, { items = [], legendContainer = null, centerLabel = "Vaults" }) {
  if (!container) return;
  container.replaceChildren();

  const total = items.reduce((sum, it) => sum + (Number(it.value) || 0), 0);
  if (!items.length || total <= 0) {
    const empty = document.createElement("div");
    empty.className = "dash-chart__empty";
    empty.textContent = "No Data.";
    container.append(empty);
    legendContainer?.replaceChildren();
    return;
  }

  const wrap = document.createElement("div");
  wrap.className = "dash-chart__wrap dash-pie__wrap";

  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const r = 78;
  const strokeW = 28;
  const circ = 2 * Math.PI * r;

  const svg = svgEl("svg", {
    viewBox: `0 0 ${size} ${size}`,
    width: size,
    height: size,
    class: "dash-pie__svg",
  });

  const tooltip = document.createElement("div");
  tooltip.className = "dash-chart__tooltip is-hidden";

  let offset = 0;
  items.forEach((it) => {
    const val = Number(it.value) || 0;
    if (val <= 0) return;
    const frac = val / total;
    const dash = Math.max(1, frac * circ);
    const pct = ((frac) * 100).toFixed(1);

    const seg = svgEl("circle", {
      cx,
      cy,
      r,
      fill: "none",
      stroke: it.color || "#4f8ff7",
      "stroke-width": strokeW,
      "stroke-dasharray": `${dash} ${circ - dash}`,
      "stroke-dashoffset": -offset,
      transform: `rotate(-90 ${cx} ${cy})`,
      class: "dash-pie__seg",
    });

    seg.addEventListener("mouseenter", () => {
      tooltip.innerHTML = `<div class="dash-chart__tt-title">${it.label}</div><div class="dash-chart__tt-row"><span class="dash-chart__tt-dot" style="background:${it.color || "#4f8ff7"}"></span><span>${pct}%</span><strong>${val.toLocaleString()}</strong></div>`;
      tooltip.classList.remove("is-hidden");
      tooltip.style.left = "50%";
      tooltip.style.transform = "translateX(-50%)";
    });
    seg.addEventListener("mouseleave", () => {
      tooltip.classList.add("is-hidden");
    });

    svg.append(seg);
    offset += dash;
  });

  const center = document.createElement("div");
  center.className = "dash-pie__center";
  center.innerHTML = `<strong>${total.toLocaleString()}</strong><span>${centerLabel}</span>`;

  wrap.append(svg, center, tooltip);
  container.append(wrap);

  if (legendContainer) {
    legendContainer.replaceChildren();
    items.forEach((it) => {
      const item = document.createElement("span");
      item.className = "dash-chart__legend-item";
      item.innerHTML = `<span class="dash-chart__legend-swatch" style="background:${it.color || "#4f8ff7"}"></span><span>${it.label}</span>`;
      legendContainer.append(item);
    });
  }
}
