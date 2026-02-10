import * as Plot from "https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6/+esm";

const MODULE_IDS = [
  "Module01",
  "Module02",
  "Module03",
  "Module04",
  "Module05",
  "Module06",
  "Module07",
  "Module08",
  "Module09",
];
const RUN_COUNT = 50;
const ALERT_SCORE_RED_WEIGHT = 2;
const ALERT_SCORE_YELLOW_WEIGHT = 1;
const QUALITY_PENALTY_FACTOR = 0.9;
const QUALITY_MIN = 45;
const QUALITY_MAX = 99;
const ALERT_TARGETS = {
  green: 1,
  yellow: 3,
  red: 6,
};
const STATUS_ORDER = [
  "success_no_alert",
  "success_with_alert",
  "not_run_no_alert",
  "not_run_with_alert",
];
const STATUS_LABEL = {
  success_no_alert: "成功跑完 / 无告警",
  success_with_alert: "成功跑完 / 有告警",
  not_run_no_alert: "没跑完 / 无告警",
  not_run_with_alert: "没跑完 / 有告警",
};
const STATUS_COLOR = {
  success_no_alert: "#b9cdbf",
  success_with_alert: "#d2bf9e",
  not_run_no_alert: "#b2b6bf",
  not_run_with_alert: "#cfa7ae",
};
const ALERT_COLOR = {
  green: "#b9cdbf",
  yellow: "#d2bf9e",
  red: "#cfa7ae",
};

/**
 * @typedef {"Module01"|"Module02"|"Module03"|"Module04"|"Module05"|"Module06"|"Module07"|"Module08"|"Module09"} ModuleId
 */

/**
 * @typedef {"green"|"yellow"|"red"} AlertLevel
 */

/**
 * @typedef {"success_no_alert"|"success_with_alert"|"not_run_no_alert"|"not_run_with_alert"} RunStatus
 */

/**
 * @typedef {Object} RunModuleRecord
 * @property {string} runId
 * @property {number} runOrder
 * @property {ModuleId} moduleId
 * @property {boolean} completed
 * @property {boolean} hasAlert
 * @property {AlertLevel} alertLevel
 * @property {RunStatus} status
 * @property {number} rawQuality
 * @property {number} durationMs
 * @property {number} sampleCount
 */

/**
 * @typedef {Object} RunAggregate
 * @property {string} runId
 * @property {number} runOrder
 * @property {number} redCount
 * @property {number} yellowCount
 * @property {number} greenCount
 * @property {number} alertScore
 * @property {number} adjustedQuality
 * @property {Record<RunStatus, number>} statusCounts
 */

const warningBar = document.querySelector("#warningBar");
const kpiStrip = document.querySelector("#kpiStrip");
const alertChart = document.querySelector("#alertChart");
const qualityTrendChart = document.querySelector("#qualityTrendChart");
const statusAreaChart = document.querySelector("#statusAreaChart");
const statusMosaic = document.querySelector("#statusMosaic");
const detailTable = document.querySelector("#detailTable");

const state = buildState();
renderAll(state);

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    renderAlertChart(state);
    renderQualityTrendChart(state);
    renderStatusAreaChart(state);
  }, 120);
});

function renderAll(nextState) {
  renderWarnings(nextState);
  renderKpiStrip(nextState);
  renderAlertChart(nextState);
  renderQualityTrendChart(nextState);
  renderStatusAreaChart(nextState);
  renderStatusMosaic(nextState);
  renderDetailTable(nextState);
}

function renderWarnings(nextState) {
  const items = [];

  nextState.dataGapRuns.forEach((runId) => {
    items.push({
      level: "warn",
      text: `run ${runId} 无有效 module 数据，已从图表中过滤。`,
    });
  });

  nextState.statusWarnings.forEach((warning) => {
    items.push({
      level: "warn",
      text: warning,
    });
  });

  if (nextState.consistencyIssues.length > 0) {
    nextState.consistencyIssues.forEach((issue) => {
      items.push({
        level: "danger",
        text: issue,
      });
    });
  }

  if (nextState.qualityAlertCorrelation > -0.35) {
    items.push({
      level: "warn",
      text: `质量与告警分值负相关不足（corr=${nextState.qualityAlertCorrelation.toFixed(3)}），目标 <= -0.35。`,
    });
  }

  if (items.length === 0) {
    warningBar.innerHTML = `<div class="warning-item">数据校验通过：50 runs / 450 records，相关系数 ${nextState.qualityAlertCorrelation.toFixed(3)}。</div>`;
    return;
  }

  warningBar.innerHTML = items
    .map((item) => `<div class="warning-item ${item.level}">${item.text}</div>`)
    .join("");
}

function renderKpiStrip(nextState) {
  const latest = nextState.aggregates.at(-1);
  const totalRecords = nextState.records.length;
  const completedRecords = nextState.records.filter((row) => row.completed).length;
  const totalRed = nextState.aggregates.reduce((sum, row) => sum + row.redCount, 0);
  const totalModules = nextState.aggregates.length * MODULE_IDS.length;

  const completedRate = totalRecords === 0 ? 0 : (completedRecords / totalRecords) * 100;
  const redRatio = totalModules === 0 ? 0 : (totalRed / totalModules) * 100;

  const blocks = [
    {
      label: "最新 run 质量",
      value: latest ? latest.adjustedQuality.toFixed(1) : "-",
      sub: latest ? `run ${latest.runId}` : "",
      tone: "good",
    },
    {
      label: "最新 run 告警分值",
      value: latest ? latest.alertScore.toFixed(1) : "-",
      sub: `公式 red*${ALERT_SCORE_RED_WEIGHT}+yellow*${ALERT_SCORE_YELLOW_WEIGHT}`,
      tone: latest && latest.alertScore >= 9 ? "danger" : latest && latest.alertScore >= 4 ? "warn" : "good",
    },
    {
      label: "近50run 完成率",
      value: `${completedRate.toFixed(1)}%`,
      sub: `${completedRecords}/${totalRecords}`,
      tone: completedRate >= 82 ? "good" : completedRate >= 70 ? "warn" : "danger",
    },
    {
      label: "近50run 红色告警模块占比",
      value: `${redRatio.toFixed(1)}%`,
      sub: `${totalRed}/${totalModules}`,
      tone: redRatio <= 16 ? "good" : redRatio <= 24 ? "warn" : "danger",
    },
  ];

  kpiStrip.innerHTML = `
    <div class="kpi-grid">
      ${blocks
        .map(
          (block) => `
        <article class="kpi-item">
          <div class="label">${block.label}</div>
          <div class="value">${block.value}</div>
          <div class="sub ${block.tone}">${block.sub}</div>
        </article>
      `,
        )
        .join("")}
    </div>
  `;
}

function renderAlertChart(nextState) {
  const rows = nextState.aggregates;
  const width = getPlotWidth(alertChart);

  const points = {
    red: rows.filter((row) => row.redCount > 0).map((row) => ({ ...row, level: "red", count: row.redCount })),
    yellow: rows.filter((row) => row.yellowCount > 0).map((row) => ({ ...row, level: "yellow", count: row.yellowCount })),
    green: rows.filter((row) => row.greenCount > 0).map((row) => ({ ...row, level: "green", count: row.greenCount })),
  };

  const tooltip = (d) =>
    `${d.runId}\nred ${d.redCount} | yellow ${d.yellowCount} | green ${d.greenCount}\nalertScore ${d.alertScore.toFixed(1)}`;

  const chart = Plot.plot({
    width,
    height: 240,
    marginTop: 16,
    marginRight: 12,
    marginBottom: 34,
    marginLeft: 42,
    x: {
      label: null,
      tickFormat: (value) => `R${String(value).padStart(3, "0")}`,
      ticks: 10,
    },
    y: {
      label: "modules",
      domain: [0, 9],
      ticks: [0, 1, 3, 6, 9],
      grid: true,
    },
    marks: [
      Plot.ruleY([ALERT_TARGETS.green], { stroke: ALERT_COLOR.green, strokeDasharray: "4,4", strokeWidth: 1.2 }),
      Plot.ruleY([ALERT_TARGETS.yellow], { stroke: ALERT_COLOR.yellow, strokeDasharray: "4,4", strokeWidth: 1.2 }),
      Plot.ruleY([ALERT_TARGETS.red], { stroke: ALERT_COLOR.red, strokeDasharray: "4,4", strokeWidth: 1.2 }),

      Plot.line(points.green, { x: "runOrder", y: "count", stroke: ALERT_COLOR.green, strokeOpacity: 0.35 }),
      Plot.line(points.yellow, { x: "runOrder", y: "count", stroke: ALERT_COLOR.yellow, strokeOpacity: 0.35 }),
      Plot.line(points.red, { x: "runOrder", y: "count", stroke: ALERT_COLOR.red, strokeOpacity: 0.35 }),

      Plot.dot(points.green, { x: "runOrder", y: "count", fill: ALERT_COLOR.green, r: 3.3, title: tooltip }),
      Plot.dot(points.yellow, { x: "runOrder", y: "count", fill: ALERT_COLOR.yellow, r: 3.3, title: tooltip }),
      Plot.dot(points.red, { x: "runOrder", y: "count", fill: ALERT_COLOR.red, r: 3.3, title: tooltip }),
    ],
  });

  alertChart.innerHTML = `
    <div class="plot-wrap"></div>
    <div class="legend-row">
      <span><i class="dot" style="background:${ALERT_COLOR.red}"></i>红色预警点 + y=6</span>
      <span><i class="dot" style="background:${ALERT_COLOR.yellow}"></i>黄色预警点 + y=3</span>
      <span><i class="dot" style="background:${ALERT_COLOR.green}"></i>正常绿点 + y=1</span>
    </div>
  `;
  alertChart.querySelector(".plot-wrap").append(chart);
}

function renderQualityTrendChart(nextState) {
  const rows = nextState.aggregates;
  const width = getPlotWidth(qualityTrendChart);

  const maxAlert = Math.max(6, ...rows.map((row) => row.alertScore));
  const alertTicks = [0, 3, 6, 9, 12, 15, 18].filter((value) => value <= maxAlert + 0.001);
  if (alertTicks.at(-1) !== Math.round(maxAlert)) {
    alertTicks.push(Math.round(maxAlert));
  }

  const alertToQuality = (value) => QUALITY_MIN + (value / maxAlert) * (QUALITY_MAX - QUALITY_MIN);
  const qualityToAlert = (value) => ((value - QUALITY_MIN) / (QUALITY_MAX - QUALITY_MIN)) * maxAlert;

  const rightAxisTicks = alertTicks.map((tick) => alertToQuality(tick));

  const chart = Plot.plot({
    width,
    height: 240,
    marginTop: 16,
    marginRight: 44,
    marginBottom: 34,
    marginLeft: 42,
    x: {
      label: null,
      tickFormat: (value) => `R${String(value).padStart(3, "0")}`,
      ticks: 10,
    },
    y: {
      label: "adjusted quality",
      domain: [QUALITY_MIN, QUALITY_MAX],
      grid: true,
    },
    marks: [
      Plot.barY(rows, {
        x: "runOrder",
        y1: QUALITY_MIN,
        y: (d) => alertToQuality(d.alertScore),
        fill: "rgba(168,168,173,0.32)",
        inset: 0.55,
        title: (d) => `${d.runId}\nalertScore ${d.alertScore.toFixed(1)}`,
      }),
      Plot.lineY(rows, {
        x: "runOrder",
        y: "adjustedQuality",
        stroke: "#ededed",
        curve: "catmull-rom",
        strokeWidth: 2.2,
        title: (d) => `${d.runId}\nquality ${d.adjustedQuality.toFixed(1)}`,
      }),
      Plot.dot(rows, {
        x: "runOrder",
        y: "adjustedQuality",
        fill: "#ededed",
        r: 2.8,
      }),
      Plot.axisY(rightAxisTicks, {
        anchor: "right",
        tickFormat: (value) => `${qualityToAlert(value).toFixed(0)}`,
        label: "alert score",
      }),
    ],
  });

  qualityTrendChart.innerHTML = `
    <div class="plot-wrap"></div>
    <div class="legend-row">
      <span><i class="dot" style="background:#ededed"></i>adjusted quality (line)</span>
      <span><i class="dot" style="background:rgba(168,168,173,0.8)"></i>alert score (bar, right axis)</span>
      <span>corr=${nextState.qualityAlertCorrelation.toFixed(3)}</span>
    </div>
  `;
  qualityTrendChart.querySelector(".plot-wrap").append(chart);
}

function renderStatusAreaChart(nextState) {
  const areaRows = [];

  nextState.aggregates.forEach((aggregate) => {
    let cumulative = 0;
    STATUS_ORDER.forEach((status) => {
      const count = aggregate.statusCounts[status] || 0;
      const ratio = (count / MODULE_IDS.length) * 100;
      const start = cumulative;
      const end = cumulative + ratio;
      cumulative = end;
      areaRows.push({
        runOrder: aggregate.runOrder,
        status,
        start,
        end,
      });
    });
  });

  const width = getPlotWidth(statusAreaChart);
  const chart = Plot.plot({
    width,
    height: 240,
    marginTop: 16,
    marginRight: 12,
    marginBottom: 34,
    marginLeft: 42,
    x: {
      label: null,
      tickFormat: (value) => `R${String(value).padStart(3, "0")}`,
      ticks: 10,
    },
    y: {
      label: "ratio %",
      domain: [0, 100],
      ticks: [0, 25, 50, 75, 100],
      grid: true,
    },
    color: {
      domain: STATUS_ORDER,
      range: STATUS_ORDER.map((status) => STATUS_COLOR[status]),
    },
    marks: [
      Plot.areaY(areaRows, {
        x: "runOrder",
        y1: "start",
        y2: "end",
        fill: "status",
        curve: "catmull-rom",
      }),
      Plot.ruleY([100], { stroke: "rgba(255,255,255,0.24)", strokeDasharray: "4,4" }),
    ],
  });

  statusAreaChart.innerHTML = `
    <div class="plot-wrap"></div>
    <div class="legend-row">
      ${STATUS_ORDER.map((status) => `<span><i class="dot" style="background:${STATUS_COLOR[status]}"></i>${STATUS_LABEL[status]}</span>`).join("")}
    </div>
  `;
  statusAreaChart.querySelector(".plot-wrap").append(chart);
}

function renderStatusMosaic(nextState) {
  const cumulative = STATUS_ORDER.map((status) => {
    const count = nextState.aggregates.reduce((sum, row) => sum + (row.statusCounts[status] || 0), 0);
    return {
      status,
      count,
      ratio: nextState.records.length === 0 ? 0 : (count / nextState.records.length) * 100,
    };
  });

  statusMosaic.innerHTML = `
    <div class="mosaic">
      ${cumulative
        .map((item) => {
          const flexWeight = Math.max(1, item.count);
          return `
            <article class="mosaic-item" style="flex:${flexWeight}; border-color:${toAlpha(STATUS_COLOR[item.status], 0.45)}; background:${toAlpha(STATUS_COLOR[item.status], 0.14)};">
              <div class="name">${STATUS_LABEL[item.status]}</div>
              <div class="pct">${item.ratio.toFixed(1)}%</div>
              <div class="count">${item.count} / ${nextState.records.length}</div>
            </article>
          `;
        })
        .join("")}
    </div>
    <div class="legend-row">
      <span>累计占比总和 ${(cumulative.reduce((sum, item) => sum + item.ratio, 0)).toFixed(1)}%</span>
    </div>
  `;
}

function renderDetailTable(nextState) {
  const rows = nextState.records
    .slice()
    .sort((a, b) => {
      if (b.runOrder !== a.runOrder) return b.runOrder - a.runOrder;
      return a.moduleId.localeCompare(b.moduleId);
    });

  detailTable.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>runId</th>
            <th>moduleId</th>
            <th>completed</th>
            <th>alertLevel</th>
            <th>status</th>
            <th>rawQuality</th>
            <th>durationMs</th>
            <th>sampleCount</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map((row) => {
              const alertClass = row.alertLevel === "red" ? "cell-red" : row.alertLevel === "yellow" ? "cell-yellow" : "cell-green";
              return `
                <tr>
                  <td>${row.runId}</td>
                  <td>${row.moduleId}</td>
                  <td>${row.completed ? '<span class="ok-chip">true</span>' : '<span class="fail-chip">false</span>'}</td>
                  <td class="${alertClass}">${row.alertLevel}</td>
                  <td>${STATUS_LABEL[row.status] || row.status}</td>
                  <td>${row.rawQuality.toFixed(1)}</td>
                  <td>${Math.round(row.durationMs)}</td>
                  <td>${row.sampleCount}</td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function buildState() {
  const records = generateMockRecords(20260209);
  const statusWarnings = [];
  const dataGapRuns = [];

  const aggregates = [];
  for (let runOrder = 1; runOrder <= RUN_COUNT; runOrder += 1) {
    const runRows = records.filter((row) => row.runOrder === runOrder);

    if (runRows.length === 0) {
      dataGapRuns.push(`R${String(runOrder).padStart(3, "0")}`);
      continue;
    }

    const statusCounts = {
      success_no_alert: 0,
      success_with_alert: 0,
      not_run_no_alert: 0,
      not_run_with_alert: 0,
    };

    runRows.forEach((row) => {
      const normalizedStatus = normalizeStatus(row.status, row.runId, row.moduleId, statusWarnings);
      statusCounts[normalizedStatus] += 1;
    });

    const redCount = runRows.filter((row) => row.alertLevel === "red").length;
    const yellowCount = runRows.filter((row) => row.alertLevel === "yellow").length;
    const greenCount = runRows.filter((row) => row.alertLevel === "green").length;

    const alertScore = redCount * ALERT_SCORE_RED_WEIGHT + yellowCount * ALERT_SCORE_YELLOW_WEIGHT;
    const averageQuality = average(runRows.map((row) => row.rawQuality));
    const adjustedQuality = clamp(averageQuality - QUALITY_PENALTY_FACTOR * alertScore, QUALITY_MIN, QUALITY_MAX);

    aggregates.push({
      runId: `R${String(runOrder).padStart(3, "0")}`,
      runOrder,
      redCount,
      yellowCount,
      greenCount,
      alertScore,
      adjustedQuality,
      statusCounts,
    });
  }

  const consistencyIssues = validateConsistency(records, aggregates);
  const qualityAlertCorrelation = correlation(
    aggregates.map((row) => row.adjustedQuality),
    aggregates.map((row) => row.alertScore),
  );

  return {
    records,
    aggregates,
    statusWarnings,
    dataGapRuns,
    consistencyIssues,
    qualityAlertCorrelation,
  };
}

/**
 * @param {RunStatus} statusCandidate
 * @param {string} runId
 * @param {ModuleId} moduleId
 * @param {string[]} warnings
 * @returns {RunStatus}
 */
function normalizeStatus(statusCandidate, runId, moduleId, warnings) {
  if (STATUS_ORDER.includes(statusCandidate)) {
    return statusCandidate;
  }

  warnings.push(`发现未知 status: ${statusCandidate} (${runId} ${moduleId})，已回退为 not_run_no_alert。`);
  return "not_run_no_alert";
}

/**
 * @param {RunModuleRecord[]} records
 * @param {RunAggregate[]} aggregates
 * @returns {string[]}
 */
function validateConsistency(records, aggregates) {
  const issues = [];

  if (records.length !== RUN_COUNT * MODULE_IDS.length) {
    issues.push(`总记录数异常：${records.length}，预期 ${RUN_COUNT * MODULE_IDS.length}。`);
  }

  if (aggregates.length !== RUN_COUNT) {
    issues.push(`有效 run 数异常：${aggregates.length}，预期 ${RUN_COUNT}。`);
  }

  for (const aggregate of aggregates) {
    const runRows = records.filter((row) => row.runOrder === aggregate.runOrder);
    if (runRows.length !== MODULE_IDS.length) {
      issues.push(`${aggregate.runId} module 记录数=${runRows.length}，预期 ${MODULE_IDS.length}。`);
    }

    if (aggregate.redCount + aggregate.yellowCount + aggregate.greenCount !== MODULE_IDS.length) {
      issues.push(`${aggregate.runId} 红黄绿总和异常。`);
    }

    const statusTotal = STATUS_ORDER.reduce((sum, status) => sum + (aggregate.statusCounts[status] || 0), 0);
    if (statusTotal !== MODULE_IDS.length) {
      issues.push(`${aggregate.runId} 四类状态合计异常：${statusTotal}。`);
    }
  }

  return issues;
}

/**
 * @param {number} seed
 * @returns {RunModuleRecord[]}
 */
function generateMockRecords(seed) {
  const rng = seeded(seed);
  const records = [];

  for (let runOrder = 1; runOrder <= RUN_COUNT; runOrder += 1) {
    const runId = `R${String(runOrder).padStart(3, "0")}`;
    const wave = (Math.sin(runOrder / 3.8) + 1) / 2;
    const runPressure = clamp(0.18 + wave * 0.7 + (rng() - 0.5) * 0.08, 0.05, 0.98);

    MODULE_IDS.forEach((moduleId, moduleIndex) => {
      const moduleBias = (moduleIndex - 4) / 10;
      const completionProbability = clamp(0.95 - runPressure * 0.36 - Math.max(moduleBias, 0) * 0.08 + (rng() - 0.5) * 0.03, 0.45, 0.98);
      const completed = rng() < completionProbability;

      const hasAlertProbability = clamp(0.1 + runPressure * 0.7 + Math.max(moduleBias, 0) * 0.1 + (rng() - 0.5) * 0.06, 0.02, 0.95);
      const hasAlert = rng() < hasAlertProbability;

      let alertLevel = "green";
      if (hasAlert) {
        const redProbability = clamp(0.16 + runPressure * 0.52 + Math.max(moduleBias, 0) * 0.14 + (rng() - 0.5) * 0.04, 0.06, 0.92);
        alertLevel = rng() < redProbability ? "red" : "yellow";
      }

      const status = deriveStatus(completed, hasAlert);
      const qualityPenalty = hasAlert ? (alertLevel === "red" ? 10 : 5.4) : 0;
      const completionPenalty = completed ? 0 : 17;
      const baseQuality = 88 - runPressure * 21 - qualityPenalty - completionPenalty + moduleBias * 2.1 + (rng() - 0.5) * 4;
      const rawQuality = clamp(baseQuality, 32, 98);

      const durationMs = clamp(640 + runPressure * 520 + moduleIndex * 26 + (rng() - 0.5) * 150, 240, 2200);
      const sampleCount = completed ? Math.round(clamp(85 + runPressure * 55 + (rng() - 0.5) * 40, 20, 260)) : 0;

      records.push({
        runId,
        runOrder,
        moduleId,
        completed,
        hasAlert,
        alertLevel,
        status,
        rawQuality,
        durationMs,
        sampleCount,
      });
    });
  }

  return records;
}

function deriveStatus(completed, hasAlert) {
  if (completed && !hasAlert) return "success_no_alert";
  if (completed && hasAlert) return "success_with_alert";
  if (!completed && !hasAlert) return "not_run_no_alert";
  return "not_run_with_alert";
}

function getPlotWidth(container) {
  const width = container.getBoundingClientRect().width;
  if (!Number.isFinite(width)) return 360;
  return Math.max(300, Math.floor(width - 8));
}

function average(values) {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function correlation(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  if (n === 0) return 0;

  const xMean = average(xs);
  const yMean = average(ys);

  let numerator = 0;
  let xVar = 0;
  let yVar = 0;

  for (let index = 0; index < n; index += 1) {
    const xDiff = xs[index] - xMean;
    const yDiff = ys[index] - yMean;
    numerator += xDiff * yDiff;
    xVar += xDiff * xDiff;
    yVar += yDiff * yDiff;
  }

  if (xVar === 0 || yVar === 0) return 0;
  return numerator / Math.sqrt(xVar * yVar);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function seeded(seed) {
  let current = seed >>> 0;
  return () => {
    current = (1664525 * current + 1013904223) % 4294967296;
    return current / 4294967296;
  };
}

function toAlpha(hex, alpha) {
  const normalized = hex.replace("#", "");
  if (normalized.length !== 6) return hex;
  const r = Number.parseInt(normalized.slice(0, 2), 16);
  const g = Number.parseInt(normalized.slice(2, 4), 16);
  const b = Number.parseInt(normalized.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
