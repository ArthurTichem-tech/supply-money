const PERIOD_LABELS = {
  day: "afgelopen dag",
  week: "afgelopen week",
  month: "afgelopen maand",
  year: "afgelopen jaar",
};

const chartDefinitions = {
  usd: {
    canvas: document.getElementById("usdChart"),
    value: document.getElementById("usdValue"),
    change: document.getElementById("usdChange"),
    state: document.getElementById("usdState"),
    color: "#0b7a75",
    decimals: 4,
    prefix: "",
  },
  myr: {
    canvas: document.getElementById("myrChart"),
    value: document.getElementById("myrValue"),
    change: document.getElementById("myrChange"),
    state: document.getElementById("myrState"),
    color: "#e06a3b",
    decimals: 4,
    prefix: "",
  },
  container: {
    canvas: document.getElementById("containerChart"),
    value: document.getElementById("containerValue"),
    change: document.getElementById("containerChange"),
    state: document.getElementById("containerState"),
    color: "#1769aa",
    decimals: 0,
    prefix: "EUR ",
  },
};

const periodButtons = [...document.querySelectorAll("[data-period]")];
const updatedAt = document.getElementById("updatedAt");
const pageNote = document.getElementById("pageNote");
const originPort = document.getElementById("originPort");
const destinationPort = document.getElementById("destinationPort");
const containerRouteLabel = document.getElementById("containerRouteLabel");
let selectedPeriod = "month";
let lastPayload = null;

function getRouteLabel() {
  const origin = originPort.options[originPort.selectedIndex].text.split(",")[0];
  const destination = destinationPort.options[destinationPort.selectedIndex].text.split(",")[0];
  return `${origin} naar ${destination}`;
}

function formatNumber(value, decimals) {
  return new Intl.NumberFormat("nl-NL", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

function formatValue(value, definition) {
  if (!Number.isFinite(value)) return "-";
  return `${definition.prefix}${formatNumber(value, definition.decimals)}`;
}

function formatAxisDate(value, period) {
  const date = new Date(value);
  if (period === "year") {
    return date.toLocaleDateString("nl-NL", { month: "short" }).replace(".", "");
  }
  return date.toLocaleDateString("nl-NL", { day: "numeric", month: "short" }).replace(".", "");
}

function formatFullDate(value) {
  return new Date(value).toLocaleDateString("nl-NL", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getTickIndices(pointCount, width) {
  if (pointCount <= 1) return [0];
  const desiredTicks = width < 560 ? 4 : 7;
  const tickCount = Math.min(pointCount, desiredTicks);
  return [...new Set(
    Array.from({ length: tickCount }, (_, index) =>
      Math.round((index / (tickCount - 1)) * (pointCount - 1)),
    ),
  )];
}

function drawChart(definition, points, period, hoverIndex = null) {
  const canvas = definition.canvas;
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  const width = Math.max(rect.width, 280);
  const height = Math.max(rect.height, 280);

  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext("2d");
  context.scale(ratio, ratio);
  context.clearRect(0, 0, width, height);

  definition.points = points;
  definition.period = period;
  definition.geometry = null;
  if (!points.length) return;

  const padding = { top: 18, right: 20, bottom: 48, left: width < 560 ? 50 : 68 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const values = points.map((point) => point.value);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const spread = rawMax - rawMin || Math.max(Math.abs(rawMax) * 0.015, 1);
  const min = rawMin - spread * 0.16;
  const max = rawMax + spread * 0.16;
  const pointX = (index) =>
    padding.left + (points.length === 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth);
  const pointY = (value) => padding.top + ((max - value) / (max - min)) * plotHeight;
  const bottom = padding.top + plotHeight;
  const tickIndices = getTickIndices(points.length, width);

  definition.geometry = { padding, plotWidth, pointX };
  context.font = '12px Aptos, "Segoe UI Variable", sans-serif';
  context.lineWidth = 1;

  for (let step = 0; step < 5; step += 1) {
    const y = padding.top + (step / 4) * plotHeight;
    const value = max - (step / 4) * (max - min);
    context.beginPath();
    context.moveTo(padding.left, y);
    context.lineTo(width - padding.right, y);
    context.strokeStyle = step === 4 ? "rgba(36, 52, 60, 0.24)" : "rgba(36, 52, 60, 0.09)";
    context.stroke();
    context.fillStyle = "#78858b";
    context.textAlign = "right";
    context.fillText(formatNumber(value, definition.decimals), padding.left - 12, y + 4);
  }

  tickIndices.forEach((pointIndex, tickPosition) => {
    const x = pointX(pointIndex);
    context.beginPath();
    context.moveTo(x, padding.top);
    context.lineTo(x, bottom);
    context.strokeStyle = "rgba(36, 52, 60, 0.075)";
    context.stroke();

    context.beginPath();
    context.moveTo(x, bottom);
    context.lineTo(x, bottom + 6);
    context.strokeStyle = "rgba(36, 52, 60, 0.32)";
    context.stroke();

    if (tickPosition === 0) context.textAlign = "left";
    else if (tickPosition === tickIndices.length - 1) context.textAlign = "right";
    else context.textAlign = "center";
    context.fillStyle = "#69777d";
    context.fillText(formatAxisDate(points[pointIndex].date, period), x, bottom + 25);
  });

  const gradient = context.createLinearGradient(0, padding.top, 0, bottom);
  gradient.addColorStop(0, `${definition.color}2d`);
  gradient.addColorStop(0.72, `${definition.color}0d`);
  gradient.addColorStop(1, `${definition.color}00`);

  context.beginPath();
  points.forEach((point, index) => {
    const x = pointX(index);
    const y = pointY(point.value);
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.lineTo(pointX(points.length - 1), bottom);
  context.lineTo(pointX(0), bottom);
  context.closePath();
  context.fillStyle = gradient;
  context.fill();

  context.beginPath();
  points.forEach((point, index) => {
    const x = pointX(index);
    const y = pointY(point.value);
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.strokeStyle = definition.color;
  context.lineWidth = 3;
  context.lineJoin = "round";
  context.lineCap = "round";
  context.stroke();

  tickIndices.forEach((index) => {
    const x = pointX(index);
    const y = pointY(points[index].value);
    context.beginPath();
    context.arc(x, y, 2.5, 0, Math.PI * 2);
    context.fillStyle = definition.color;
    context.fill();
  });

  const selectedIndex = hoverIndex ?? points.length - 1;
  const selectedPoint = points[selectedIndex];
  const selectedX = pointX(selectedIndex);
  const selectedY = pointY(selectedPoint.value);

  context.beginPath();
  context.arc(selectedX, selectedY, 5, 0, Math.PI * 2);
  context.fillStyle = "#ffffff";
  context.fill();
  context.strokeStyle = definition.color;
  context.lineWidth = 3;
  context.stroke();

  if (hoverIndex !== null) {
    context.beginPath();
    context.moveTo(selectedX, padding.top);
    context.lineTo(selectedX, bottom);
    context.strokeStyle = "rgba(36, 52, 60, 0.28)";
    context.lineWidth = 1;
    context.setLineDash([4, 4]);
    context.stroke();
    context.setLineDash([]);

    const tooltipWidth = 184;
    const tooltipHeight = 62;
    const tooltipX = Math.min(
      Math.max(selectedX - tooltipWidth / 2, padding.left),
      width - padding.right - tooltipWidth,
    );
    const tooltipY = Math.max(padding.top + 8, selectedY - tooltipHeight - 16);

    context.fillStyle = "rgba(24, 37, 43, 0.96)";
    context.beginPath();
    context.roundRect(tooltipX, tooltipY, tooltipWidth, tooltipHeight, 10);
    context.fill();
    context.textAlign = "left";
    context.fillStyle = "rgba(255, 255, 255, 0.68)";
    context.font = '11px Aptos, "Segoe UI Variable", sans-serif';
    context.fillText(formatFullDate(selectedPoint.date), tooltipX + 13, tooltipY + 21);
    context.fillStyle = "#ffffff";
    context.font = '600 15px Aptos, "Segoe UI Variable", sans-serif';
    context.fillText(formatValue(selectedPoint.value, definition), tooltipX + 13, tooltipY + 46);
  }
}

function updateTrend(definition, points) {
  definition.change.className = "change-pill";
  if (points.length < 2 || !points[0].value) {
    definition.change.textContent = "Nog geen trend";
    return;
  }

  const change = ((points.at(-1).value - points[0].value) / points[0].value) * 100;
  definition.change.textContent = `${change > 0 ? "+" : ""}${formatNumber(change, 1)}%`;
  definition.change.classList.add(change >= 0 ? "up" : "down");
}

function showSeries(name, series, error, period) {
  const definition = chartDefinitions[name];
  const points = series || [];
  const latest = points.at(-1)?.value;
  definition.value.textContent = formatValue(latest, definition);
  updateTrend(definition, points);
  drawChart(definition, points, period);

  if (error) {
    definition.state.textContent = error;
    definition.state.hidden = false;
  } else if (!points.length) {
    definition.state.textContent = "Nog geen gegevens beschikbaar.";
    definition.state.hidden = false;
  } else if (name === "container" && points.length === 1) {
    definition.state.textContent = "Eerste meting opgeslagen. De lijn ontstaat bij volgende metingen.";
    definition.state.hidden = false;
  } else {
    definition.state.hidden = true;
  }
}

function filterStaticPoints(points, period) {
  const days = { day: 1, week: 7, month: 31, year: 365 }[period] || 31;
  const start = new Date();
  start.setDate(start.getDate() - days);
  const filtered = (points || []).filter((point) => new Date(point.date) >= start);
  return period === "day" ? filtered.slice(-1) : filtered;
}

async function fetchMarketPayload(period) {
  const query = new URLSearchParams({
    period,
    origin: originPort.value,
    destination: destinationPort.value,
  });
  let apiStatus = "niet bereikbaar";
  try {
    const apiResponse = await fetch(`/api/market?${query}`, { cache: "no-store" });
    apiStatus = apiResponse.status;
    if (apiResponse.ok && apiResponse.headers.get("content-type")?.includes("application/json")) {
      return apiResponse.json();
    }
  } catch (error) {
    apiStatus = "niet bereikbaar";
  }

  const staticResponse = await fetch("./data/pages-market.json", { cache: "no-store" });
  if (!staticResponse.ok) {
    throw new Error(`De marktdata kon niet worden geladen (${apiStatus}).`);
  }

  const snapshot = await staticResponse.json();
  const routeKey = `${originPort.value}-${destinationPort.value}`;
  return {
    period,
    mode: "snapshot",
    updatedAt: snapshot.updatedAt,
    series: {
      usd: filterStaticPoints(snapshot.series.usd, period),
      myr: filterStaticPoints(snapshot.series.myr, period),
      container: filterStaticPoints(snapshot.containers[routeKey], period),
    },
    errors: {
      usd: snapshot.errors?.usd || null,
      myr: snapshot.errors?.myr || null,
      container: snapshot.containerErrors?.[routeKey] || null,
    },
  };
}

async function loadMarketData(period) {
  document.body.classList.add("loading");
  updatedAt.textContent = "Gegevens laden...";
  containerRouteLabel.textContent = getRouteLabel();
  pageNote.hidden = true;

  try {
    const payload = await fetchMarketPayload(period);
    lastPayload = payload;

    showSeries("usd", payload.series.usd, payload.errors.usd, period);
    showSeries("myr", payload.series.myr, payload.errors.myr, period);
    showSeries("container", payload.series.container, payload.errors.container, period);

    const updateLabel = payload.mode === "snapshot" ? "Dagstand" : "Live bijgewerkt";
    updatedAt.textContent = `${updateLabel} ${new Date(payload.updatedAt).toLocaleString("nl-NL", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    })}`;

    const errors = Object.values(payload.errors).filter(Boolean);
    if (errors.length) {
      pageNote.textContent = "Een bron reageert tijdelijk niet. De overige grafieken zijn wel bijgewerkt.";
      pageNote.hidden = false;
    }
  } catch (error) {
    const message = "Geen verbinding met de lokale dataserver.";
    Object.keys(chartDefinitions).forEach((name) => showSeries(name, [], message, period));
    updatedAt.textContent = "Bijwerken mislukt";
    pageNote.textContent = "Open InkoopKompas via prototype/start.ps1, niet door index.html rechtstreeks te openen.";
    pageNote.hidden = false;
  } finally {
    document.body.classList.remove("loading");
  }
}

periodButtons.forEach((button) => {
  button.addEventListener("click", () => {
    selectedPeriod = button.dataset.period;
    periodButtons.forEach((item) => item.classList.toggle("active", item === button));
    button.setAttribute("aria-current", "true");
    periodButtons.filter((item) => item !== button).forEach((item) => item.removeAttribute("aria-current"));
    document.title = `InkoopKompas - ${PERIOD_LABELS[selectedPeriod]}`;
    loadMarketData(selectedPeriod);
  });
});

[originPort, destinationPort].forEach((select) => {
  select.addEventListener("change", () => {
    containerRouteLabel.textContent = getRouteLabel();
    loadMarketData(selectedPeriod);
  });
});

Object.values(chartDefinitions).forEach((definition) => {
  definition.canvas.addEventListener("pointermove", (event) => {
    if (!definition.points?.length || !definition.geometry) return;
    const rect = definition.canvas.getBoundingClientRect();
    const pointerX = event.clientX - rect.left;
    const relativeX = Math.min(
      Math.max(pointerX - definition.geometry.padding.left, 0),
      definition.geometry.plotWidth,
    );
    const index = definition.points.length === 1
      ? 0
      : Math.round((relativeX / definition.geometry.plotWidth) * (definition.points.length - 1));
    drawChart(definition, definition.points, definition.period, index);
  });

  definition.canvas.addEventListener("pointerleave", () => {
    drawChart(definition, definition.points || [], definition.period || selectedPeriod);
  });
});

window.addEventListener("resize", () => {
  if (!lastPayload) return;
  Object.keys(chartDefinitions).forEach((name) => {
    drawChart(chartDefinitions[name], lastPayload.series[name] || [], selectedPeriod);
  });
});

loadMarketData(selectedPeriod);
