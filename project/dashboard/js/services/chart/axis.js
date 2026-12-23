const SVG_NS = "http://www.w3.org/2000/svg";

export function chartAxisFormatCompact(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(n));
}

export function chartAxisNiceMax(rawMax) {
  if (rawMax <= 4) return 4;
  const exp = 10 ** Math.floor(Math.log10(rawMax));
  const norm = rawMax / exp;
  const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 4 ? 4 : norm <= 8 ? 8 : 10;
  return nice * exp;
}

/** Computes a shared left padding wide enough for the longest Y-axis tick label across all charts on a page. */
export function chartAxisComputeLeftPad(rawMaxList = []) {
  let maxChars = 1;
  for (const rawMax of rawMaxList) {
    const maxVal = chartAxisNiceMax(rawMax || 0);
    for (let t = 0; t <= 4; t += 1) {
      const len = chartAxisFormatCompact((maxVal / 4) * t).length;
      if (len > maxChars) maxChars = len;
    }
  }
  return Math.max(22, maxChars * 7 + 8);
}

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/**
 * Computes clean X-axis tick indices & short labels:
 * - For long daily ranges (>90 days): ticks on month boundaries (Jan -> "2026", others -> "Apr", "Jul", "Oct").
 * - For short ranges (1d / 7d / 30d): evenly spaced ticks with original labels.
 */
function pickTicks(labels) {
  const count = labels.length;
  if (count <= 1) {
    return count === 1 ? [{ index: 0, text: labels[0] }] : [];
  }

  // Detect "MMM DD, YYYY" daily format for multi-month ranges (> 60 days)
  const isLongDaily = count > 60 && /^[A-Z][a-z]{2}\s\d{2},\s\d{4}$/.test(labels[0]);
  if (isLongDaily) {
    const monthStarts = [];
    let lastMonth = "";
    for (let i = 0; i < count; i += 1) {
      const [mon, , yr] = labels[i].replace(",", "").split(/\s+/);
      const key = `${yr}-${mon}`;
      if (key !== lastMonth) {
        lastMonth = key;
        monthStarts.push({ index: i, mon, yr });
      }
    }
    const maxTicks = 12;
    const step = Math.max(1, Math.ceil(monthStarts.length / maxTicks));
    const ticks = [];
    let prevYr = "";
    for (let j = 0; j < monthStarts.length; j += step) {
      const m = monthStarts[j];
      const text = (m.mon === "Jan" || m.yr !== prevYr) ? m.yr : m.mon;
      prevYr = m.yr;
      ticks.push({ index: m.index, text });
    }
    return ticks;
  }

  const target = count <= 7 ? count : 6;
  const step = Math.max(1, Math.floor((count - 1) / (target - 1)));
  const ticks = [];
  for (let i = 0; i < count; i += step) {
    ticks.push({ index: i, text: labels[i] });
  }
  return ticks;
}

/** Renders the horizontal X-axis baseline, short tick marks, and compact labels. */
export function chartAxisRenderX(svg, { labels, getX, yBase, yText, xMin = 0, xMax = 760 }) {
  const ticks = pickTicks(labels);
  ticks.forEach(({ index, text }) => {
    const x = getX(index);
    svg.append(
      svgEl("line", {
        x1: x,
        x2: x,
        y1: yBase,
        y2: yBase + 5,
        class: "dash-chart__tick",
      }),
    );
    const anchor = x <= xMin + 14 ? "start" : (x >= xMax - 14 ? "end" : "middle");
    const labelEl = svgEl("text", {
      x,
      y: yText,
      "text-anchor": anchor,
      class: "dash-chart__axis-label",
    });
    labelEl.textContent = text;
    svg.append(labelEl);
  });
}
