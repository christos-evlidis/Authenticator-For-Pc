import { chartAxisComputeLeftPad, chartAxisFormatCompact, chartAxisNiceMax, chartAxisRenderX } from "./axis.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

const BAR_PALETTE = ["#1d4ed8", "#2563eb", "#4f8ff7", "#60a5fa", "#93c5fd", "#bfdbfe", "#dbeafe"];

/** Renders a stacked vertical bar chart with largest series at the bottom in darkest blue -> lighter upward. */
export function chartBarRender(container, { labels = [], series = [], legendContainer = null, padLeft = null }) {
  if (!container) return;
  container.replaceChildren();

  const count = labels.length;
  if (!count) return;

  // Sort series by total value descending: largest gets darkest blue (bottom), smallest gets lightest (top)
  const orderedSeries = [...series]
    .map((s) => ({
      ...s,
      _total: (s.values || []).reduce((acc, v) => acc + (Number(v) || 0), 0),
    }))
    .sort((a, b) => b._total - a._total)
    .map((s, idx) => ({
      ...s,
      color: BAR_PALETTE[idx % BAR_PALETTE.length],
    }));

  const totals = labels.map((_, i) =>
    orderedSeries.reduce((sum, s) => sum + (Number(s.values?.[i]) || 0), 0),
  );
  const rawMax = Math.max(...totals, 0);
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

  // Y gridlines & labels (4 steps)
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
    const label = svgEl("text", {
      x: 0,
      y: y + 4,
      "text-anchor": "start",
      class: "dash-chart__axis-label",
    });
    label.textContent = chartAxisFormatCompact(val);
    svg.append(label);
  }

  // Bars
  const slotW = plotW / count;
  const barW = Math.max(1, Math.min(28, slotW * 0.72));
  const tooltip = document.createElement("div");
  tooltip.className = "dash-chart__tooltip is-hidden";

  for (let i = 0; i < count; i += 1) {
    const x = pad.left + i * slotW + (slotW - barW) / 2;
    let yCursor = pad.top + plotH;

    // Draw stacked segments bottom-up: largest (darkest blue) at bottom -> lighter upward
    const activeSegs = orderedSeries
      .map((s) => ({ name: s.name, color: s.color, val: Number(s.values?.[i]) || 0 }))
      .filter((s) => s.val > 0);

    activeSegs.forEach((seg, segIdx) => {
      const h = Math.max(2, (seg.val / maxVal) * plotH);
      yCursor -= h;
      const isTop = segIdx === activeSegs.length - 1;
      const r = isTop && barW >= 4 ? Math.min(3, h / 2) : 0;
      const yTop = yCursor;
      const yBot = yCursor + h;
      const d = r > 0
        ? `M${x},${yBot} L${x},${yTop + r} Q${x},${yTop} ${x + r},${yTop} L${x + barW - r},${yTop} Q${x + barW},${yTop} ${x + barW},${yTop + r} L${x + barW},${yBot} Z`
        : `M${x},${yBot} L${x},${yTop} L${x + barW},${yTop} L${x + barW},${yBot} Z`;
      svg.append(
        svgEl("path", {
          d,
          fill: seg.color,
          class: "dash-chart__bar",
        }),
      );
      if (segIdx > 0 && barW >= 4) {
        svg.append(
          svgEl("line", {
            x1: x,
            x2: x + barW,
            y1: yBot,
            y2: yBot,
            stroke: "var(--color-surface-secondary)",
            "stroke-width": "1.2",
          }),
        );
      }
    });

    // Invisible hover target for the full column
    const hit = svgEl("rect", {
      x: pad.left + i * slotW,
      y: pad.top,
      width: slotW,
      height: plotH,
      fill: "transparent",
      class: "dash-chart__hit",
    });
    hit.addEventListener("mouseenter", () => {
      const lines = orderedSeries
        .map((s) => `<div class="dash-chart__tt-row"><span class="dash-chart__tt-dot" style="background:${s.color}"></span><span>${s.name}</span><strong>${(s.values?.[i] ?? 0).toLocaleString()}</strong></div>`)
        .join("");
      tooltip.innerHTML = `<div class="dash-chart__tt-title">${labels[i]}</div>${lines}`;
      tooltip.classList.remove("is-hidden");
      const wrapW = wrap.clientWidth;
      const ttW = tooltip.offsetWidth;
      const minLeftPx = (pad.left / W) * wrapW;
      const centerPx = ((pad.left + (i + 0.5) * slotW) / W) * wrapW;
      const leftPx = Math.min(wrapW - ttW, Math.max(minLeftPx, centerPx - ttW / 2));
      tooltip.style.left = `${leftPx}px`;
    });
    hit.addEventListener("mouseleave", () => {
      tooltip.classList.add("is-hidden");
    });
    svg.append(hit);
  }

  // X-axis ticks & labels
  chartAxisRenderX(svg, {
    labels,
    getX: (i) => (i === 0 ? pad.left : pad.left + (i + 0.5) * slotW),
    yBase: pad.top + plotH,
    yText: H - 6,
    xMin: pad.left,
    xMax: W - pad.right,
  });

  wrap.append(svg, tooltip);
  container.append(wrap);

  if (legendContainer) {
    legendContainer.replaceChildren();
    orderedSeries.forEach((s) => {
      const item = document.createElement("span");
      item.className = "dash-chart__legend-item";
      item.innerHTML = `<span class="dash-chart__legend-swatch" style="background:${s.color}"></span><span>${s.name}</span>`;
      legendContainer.append(item);
    });
  }
}
