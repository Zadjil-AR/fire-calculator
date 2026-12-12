// Dependency-free responsive SVG line chart for the Coast FIRE projection.
const W = 340;
const H = 220;
const PAD = { top: 14, right: 14, bottom: 28, left: 50 };

function niceStep(range, ticks) {
  const rough = range / ticks;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * magnitude >= rough);
  return step * magnitude;
}

function path(points) {
  return points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
}

export function renderChart(container, result, { formatCompact, label }) {
  const { series, coastAge } = result;
  const firstAge = series[0].age;
  const lastAge = series.at(-1).age;
  const peak = Math.max(...series.flatMap((p) => [p.balance, p.coastRequired]), 1);
  const yStep = niceStep(peak, 4);
  const yMax = Math.ceil(peak / yStep) * yStep;
  if (![peak, yStep, yMax].every(Number.isFinite) || yStep <= 0 || yMax <= 0) {
    container.textContent = "Chart unavailable for these values.";
    return;
  }

  const x = (age) => PAD.left + ((age - firstAge) / (lastAge - firstAge)) * (W - PAD.left - PAD.right);
  const y = (value) => H - PAD.bottom - (Math.max(value, 0) / yMax) * (H - PAD.top - PAD.bottom);

  const parts = [];
  for (let v = 0; v <= yMax + yStep / 2; v += yStep) {
    parts.push(
      `<line class="grid" x1="${PAD.left}" x2="${W - PAD.right}" y1="${y(v)}" y2="${y(v)}"/>`,
      `<text class="tick" x="${PAD.left - 6}" y="${y(v) + 4}" text-anchor="end">${formatCompact(v)}</text>`
    );
  }
  const xStep = Math.max(1, Math.ceil(niceStep(lastAge - firstAge, 5)));
  const xTicks = [firstAge];
  for (let a = Math.ceil((firstAge + xStep * 0.5) / xStep) * xStep; a < lastAge - xStep * 0.5; a += xStep) xTicks.push(a);
  xTicks.push(lastAge);
  for (const age of xTicks) {
    parts.push(`<text class="tick" x="${x(age)}" y="${H - 8}" text-anchor="middle">${Math.round(age)}</text>`);
  }

  const pot = series.map((p) => [x(p.age), y(p.balance)]);
  const coast = series.map((p) => [x(p.age), y(p.coastRequired)]);
  const base = y(0);
  parts.push(
    `<path class="area-pot" d="${path(pot)}L${pot.at(-1)[0]},${base}L${pot[0][0]},${base}Z"/>`,
    `<path class="line-coast" d="${path(coast)}"/>`,
    `<path class="line-pot" d="${path(pot)}"/>`
  );

  if (coastAge !== null) {
    const required = result.fireNumber / (1 + result.realRate) ** (lastAge - coastAge);
    const cx = x(coastAge);
    const cy = y(required);
    const anchor = cx > W - 80 ? "end" : "start";
    const dx = anchor === "end" ? -8 : 8;
    parts.push(
      `<circle class="marker" cx="${cx}" cy="${cy}" r="5"/>`,
      `<text class="marker-label" x="${cx + dx}" y="${cy - 8}" text-anchor="${anchor}">Coast at ${Math.floor(coastAge)}</text>`
    );
  }

  container.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${parts.join("")}</svg>`;
}
