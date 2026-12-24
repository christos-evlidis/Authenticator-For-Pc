import { chartAxisComputeLeftPad, chartAxisFormatCompact, chartAxisNiceMax, chartAxisRenderX } from "./axis.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/** Renders a clean line chart matching Chrome Web Store analytics style. */
export function chartLineRender(container, { labels = [], values = [], label = "Users", color = "#4f8ff7", legendContainer = null, padLeft = null }) {
  if (!container) return;
  container.replaceChildren();

  const count = labels.length;
  if (!count) return;

  const rawMax = Math.max(...values, 0);
  if (rawMax <= 0) {
    const empty = document.createElement("div");
    empty.className = "dash-chart__empty";
    empty.textContent = "No Data.";
    container.append(empty);
    legendContainer?.replaceChildren();
    return;
  }
  const maxVal = chartAxisNiceMax(rawMax);

  const W = Math.max(200, Math.round(container.clientWidth || 760));
  const H = Math.max(80, Math.round(container.clientHeight || 260));
  const pad = { top: 10, right: 0, bottom: 28, left: padLeft ?? chartAxisComputeLeftPad([rawMax]) };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const wrap = document.createElement("div");
  wrap.className = "dash-chart__wrap";

  const svg = svgEl("svg", {
    viewBox: `0 0 ${W} ${H}`,
    class: "dash-chart__svg",
  });

  // Y gridlines & labels
  const ticks = 4;
  for (let t = 0; t <= ticks; t += 1) {
    const val = (maxVal / ticks) * t;
    const y = pad.top + plotH - (val / maxVal) * plotH;
    svg.append(
      svgEl("line", {
        x1: pad.left,
        x2: W - pad.right,
        y1: y,
        y2: y,
        class: "dash-chart__grid",
      }),
    );
    const axisLabel = svgEl("text", {
      x: 0,
      y: y + 4,
      "text-anchor": "start",
      class: "dash-chart__axis-label",
    });
    axisLabel.textContent = chartAxisFormatCompact(val);
    svg.append(axisLabel);
  }

  // Compute points
  const pts = values.map((v, i) => {
    const x = pad.left + (count === 1 ? plotW / 2 : (i / (count - 1)) * plotW);
    const y = pad.top + plotH - ((Number(v) || 0) / maxVal) * plotH;
    return { x, y, v: Number(v) || 0, label: labels[i] };
  });

  const lineD = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const path = svgEl("path", {
    d: lineD,
    fill: "none",
    stroke: color,
    "stroke-width": "2.2",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    class: "dash-chart__line",
  });
  svg.append(path);

  // Hover indicator dot & crosshair
  const crosshair = svgEl("line", {
    x1: 0,
    x2: 0,
    y1: pad.top,
    y2: pad.top + plotH,
    class: "dash-chart__crosshair is-hidden",
  });
  const dot = svgEl("circle", {
    cx: 0,
    cy: 0,
    r: 4,
    fill: color,
    class: "dash-chart__dot is-hidden",
  });
  svg.append(crosshair, dot);

  const tooltip = document.createElement("div");
  tooltip.className = "dash-chart__tooltip is-hidden";

  const slotW = plotW / count;
  pts.forEach((p, i) => {
    const hit = svgEl("rect", {
      x: pad.left + i * slotW,
      y: pad.top,
      width: slotW,
      height: plotH,
      fill: "transparent",
      class: "dash-chart__hit",
    });
    hit.addEventListener("mouseenter", () => {
      crosshair.setAttribute("x1", p.x);
      crosshair.setAttribute("x2", p.x);
      crosshair.classList.remove("is-hidden");
      dot.setAttribute("cx", p.x);
      dot.setAttribute("cy", p.y);
      dot.classList.remove("is-hidden");

      tooltip.innerHTML = `<div class="dash-chart__tt-title">${p.label}</div><div class="dash-chart__tt-row"><span class="dash-chart__tt-dot" style="background:${color}"></span><span>${label}</span><strong>${p.v.toLocaleString()}</strong></div>`;
      tooltip.classList.remove("is-hidden");
      const wrapW = wrap.clientWidth;
      const ttW = tooltip.offsetWidth;
      const minLeftPx = (pad.left / W) * wrapW;
      const centerPx = (p.x / W) * wrapW;
      const leftPx = Math.min(wrapW - ttW, Math.max(minLeftPx, centerPx - ttW / 2));
      tooltip.style.left = `${leftPx}px`;
    });
    hit.addEventListener("mouseleave", () => {
      crosshair.classList.add("is-hidden");
      dot.classList.add("is-hidden");
      tooltip.classList.add("is-hidden");
    });
    svg.append(hit);
  });

  // X-axis ticks & labels
  chartAxisRenderX(svg, {
    labels,
    getX: (i) => pts[i].x,
    yBase: pad.top + plotH,
    yText: H - 6,
    xMin: pad.left,
    xMax: W - pad.right,
  });

  wrap.append(svg, tooltip);
  container.append(wrap);

  if (legendContainer) {
    legendContainer.innerHTML = `<span class="dash-chart__legend-item"><span class="dash-chart__legend-line" style="background:${color}"></span><span>${label}</span></span>`;
  }
}
