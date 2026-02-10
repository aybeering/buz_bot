import * as Plot from "https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6/+esm";

const CATEGORY_LABEL = {
  overview: "总览",
  trend: "趋势",
  distribution: "分布",
  relation: "关系",
  operation: "运营",
  workflow: "流程",
  data: "数据",
  structure: "结构",
};

const versions = ["v2.4.0", "v2.4.1", "v2.4.2", "v2.5.0-rc1", "v2.5.0"];
const suites = ["Reasoning", "Retrieval", "Safety", "Tool Use", "Long Context"];
const errorTypes = ["Constraint Missing", "Evidence Mismatch", "Format Drift", "Tool Timeout", "Hallucination"];
const severityRank = { P3: 1, P2: 2, P1: 3, P0: 4 };
const severityColor = { P0: "#c69aa0", P1: "#d1ab95", P2: "#c2b5a1", P3: "#aeb8c9" };
const suiteColors = {
  Reasoning: "#d7dcea",
  Retrieval: "#c7d1e0",
  Safety: "#b8c6d6",
  "Tool Use": "#a9bccf",
  "Long Context": "#99b2c6",
};

const data = buildData();

const componentDefinitions = [
  {
    id: "kpi-summary",
    category: "overview",
    title: "KPI 指标卡",
    description: "总览质量、通过率、时延与回归规模。",
    render: renderKpiSummary,
  },
  {
    id: "sparkline-board",
    category: "overview",
    title: "迷你趋势板",
    description: "在一屏内同时观察四条关键序列。",
    render: renderSparklineBoard,
  },
  {
    id: "line-trend",
    category: "trend",
    title: "质量趋势折线",
    description: "质量分在过去 8 周的变化。",
    render: renderLineTrend,
  },
  {
    id: "area-trend",
    category: "trend",
    title: "通过率面积图",
    description: "通过率时间趋势，适合观测稳定性。",
    render: renderAreaTrend,
  },
  {
    id: "version-bars",
    category: "trend",
    title: "版本小倍数柱图",
    description: "按版本拆分 suite 质量对比。",
    render: renderVersionBars,
  },
  {
    id: "stacked-area",
    category: "trend",
    title: "堆叠面积贡献",
    description: "展示各测试域在总体 workload 中占比变化。",
    render: renderStackedArea,
  },
  {
    id: "suite-heatmap",
    category: "trend",
    title: "Suite 热力矩阵",
    description: "每个 suite 在不同版本上的通过率增减。",
    render: renderSuiteHeatmap,
  },
  {
    id: "candlestick",
    category: "trend",
    title: "K 线波动图",
    description: "将日内质量区间映射为蜡烛图。",
    render: renderCandlestick,
  },
  {
    id: "retention-heat",
    category: "trend",
    title: "Retention Cohort",
    description: "cohort × week 留存热力，可用于任务完成漏斗。",
    render: renderRetentionHeat,
  },
  {
    id: "histogram",
    category: "distribution",
    title: "Delta 直方图",
    description: "分布视角看回归和提升，而不是只看均值。",
    render: renderHistogram,
  },
  {
    id: "boxplot",
    category: "distribution",
    title: "箱线分布",
    description: "按 suite 展示离散程度与离群点。",
    render: renderBoxplot,
  },
  {
    id: "pareto",
    category: "distribution",
    title: "Pareto 图",
    description: "按错误类型排序并叠加累计占比。",
    render: renderPareto,
  },
  {
    id: "waterfall",
    category: "distribution",
    title: "Waterfall 分解",
    description: "把净质量变化拆解为多项贡献。",
    render: renderWaterfall,
  },
  {
    id: "calendar-heat",
    category: "distribution",
    title: "日历热图",
    description: "按天查看告警密度与风险波峰。",
    render: renderCalendarHeat,
  },
  {
    id: "scatter",
    category: "relation",
    title: "时延-质量散点",
    description: "分析 latency 与 quality 的关联关系。",
    render: renderScatter,
  },
  {
    id: "bubble",
    category: "relation",
    title: "气泡对比图",
    description: "用气泡面积表达 delta 绝对值。",
    render: renderBubble,
  },
  {
    id: "corr-matrix",
    category: "relation",
    title: "相关矩阵",
    description: "多指标相关性探索（Pearson）。",
    render: renderCorrelationMatrix,
  },
  {
    id: "parallel-coords",
    category: "relation",
    title: "平行坐标",
    description: "适合同时比较多个维度的样本。",
    render: renderParallelCoordinates,
  },
  {
    id: "radar",
    category: "relation",
    title: "雷达图",
    description: "suite 能力剖面，一图看强弱。",
    render: renderRadar,
  },
  {
    id: "gauge",
    category: "operation",
    title: "半环仪表",
    description: "适用于 SLO / pass gate / readiness 指标。",
    render: renderGauge,
  },
  {
    id: "gantt",
    category: "operation",
    title: "Gantt 时间线",
    description: "评估流程阶段与依赖耗时。",
    render: renderGantt,
  },
  {
    id: "alert-timeline",
    category: "operation",
    title: "告警时间线",
    description: "按等级跟踪一段时间内的风险变化。",
    render: renderAlertTimeline,
  },
  {
    id: "progress-list",
    category: "operation",
    title: "模块进度板",
    description: "状态型组件，适合追踪治理动作。",
    render: renderProgressList,
  },
  {
    id: "funnel",
    category: "workflow",
    title: "漏斗组件",
    description: "从总样本到可发布样本的层级筛减。",
    render: renderFunnel,
  },
  {
    id: "sankey-lite",
    category: "workflow",
    title: "Sankey Lite",
    description: "轻量流向图，展示路径损耗与流转。",
    render: renderSankeyLite,
  },
  {
    id: "decision-flow",
    category: "workflow",
    title: "决策流程图",
    description: "门禁逻辑或排障策略可视化。",
    render: renderDecisionFlow,
  },
  {
    id: "detail-table",
    category: "data",
    title: "明细数据表",
    description: "样本级数据核查与导出前检查。",
    render: renderDetailTable,
  },
  {
    id: "diff-viewer",
    category: "data",
    title: "Diff Viewer",
    description: "benchmark 与 candidate 对照审阅。",
    render: renderDiffViewer,
  },
  {
    id: "tag-cloud",
    category: "data",
    title: "标签云",
    description: "用词频强度呈现问题主题。",
    render: renderTagCloud,
  },
  {
    id: "treemap-mosaic",
    category: "structure",
    title: "Treemap Mosaic",
    description: "按占比面积展示模块负载或成本。",
    render: renderTreemapMosaic,
  },
];

const searchInput = document.querySelector("#searchInput");
const categorySelect = document.querySelector("#categorySelect");
const densitySelect = document.querySelector("#densitySelect");
const resultCount = document.querySelector("#resultCount");
const componentGrid = document.querySelector("#componentGrid");

initControls();
renderCatalog();

window.addEventListener("resize", debounce(() => {
  renderCatalog();
}, 120));

function initControls() {
  const categories = [...new Set(componentDefinitions.map((d) => d.category))];
  categorySelect.innerHTML += categories
    .map((category) => `<option value="${category}">${CATEGORY_LABEL[category] || category}</option>`)
    .join("");

  searchInput.addEventListener("input", renderCatalog);
  categorySelect.addEventListener("change", renderCatalog);
  densitySelect.addEventListener("change", () => {
    document.body.dataset.density = densitySelect.value;
    renderCatalog();
  });
}

function renderCatalog() {
  const keyword = searchInput.value.trim().toLowerCase();
  const category = categorySelect.value;

  const filtered = componentDefinitions.filter((definition) => {
    const hitCategory = category === "all" || definition.category === category;
    if (!hitCategory) return false;

    if (!keyword) return true;
    const haystack = `${definition.id} ${definition.title} ${definition.description} ${CATEGORY_LABEL[definition.category] || ""}`.toLowerCase();
    return haystack.includes(keyword);
  });

  resultCount.textContent = `${filtered.length} / ${componentDefinitions.length} components`;

  if (filtered.length === 0) {
    componentGrid.innerHTML = `<article class="component-card"><p class="empty">没有匹配组件，请换一个关键词。</p></article>`;
    return;
  }

  componentGrid.innerHTML = filtered
    .map((definition) => {
      return `
        <article class="component-card" data-id="${definition.id}">
          <div class="card-head">
            <h3 class="card-title">${definition.title}</h3>
            <span class="badge">${CATEGORY_LABEL[definition.category] || definition.category}</span>
          </div>
          <p class="desc">${definition.description}</p>
          <div class="preview" id="preview-${definition.id}"></div>
        </article>
      `;
    })
    .join("");

  filtered.forEach((definition) => {
    const target = document.querySelector(`#preview-${definition.id}`);
    if (!target) return;
    definition.render(target);
  });
}

function renderKpiSummary(target) {
  const current = data.dailySeries.at(-1);
  const baseline = data.dailySeries[0];
  const severeCount = data.samples.filter((sample) => sample.delta <= -5).length;

  target.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-item">
        <div class="k">Quality</div>
        <div class="v">${current.quality.toFixed(1)}</div>
        <div class="s ${current.quality >= baseline.quality ? "good" : "danger"}">${formatSigned(current.quality - baseline.quality, 1)}</div>
      </div>
      <div class="kpi-item">
        <div class="k">Pass Rate</div>
        <div class="v">${(current.passRate * 100).toFixed(1)}%</div>
        <div class="s ${current.passRate >= baseline.passRate ? "good" : "danger"}">${formatSigned((current.passRate - baseline.passRate) * 100, 1)}pt</div>
      </div>
      <div class="kpi-item">
        <div class="k">P95 Latency</div>
        <div class="v">${Math.round(percentile(data.samples.map((sample) => sample.latency), 0.95))}ms</div>
        <div class="s warn">target &lt; 980ms</div>
      </div>
      <div class="kpi-item">
        <div class="k">Severe Drops</div>
        <div class="v">${severeCount}</div>
        <div class="s danger">delta &lt;= -5</div>
      </div>
    </div>
  `;
}

function renderSparklineBoard(target) {
  const signals = [
    {
      name: "Quality",
      values: data.dailySeries.map((row) => row.quality),
      value: data.dailySeries.at(-1).quality.toFixed(1),
      color: "#d3dae8",
    },
    {
      name: "Pass Rate",
      values: data.dailySeries.map((row) => row.passRate * 100),
      value: `${(data.dailySeries.at(-1).passRate * 100).toFixed(1)}%`,
      color: "#bdc8da",
    },
    {
      name: "Latency",
      values: data.dailySeries.map((row) => row.latency),
      value: `${Math.round(data.dailySeries.at(-1).latency)}ms`,
      color: "#a8b7cc",
    },
    {
      name: "Regressions",
      values: data.dailySeries.map((row) => row.regressions),
      value: `${Math.round(data.dailySeries.at(-1).regressions)}`,
      color: "#c5a4aa",
    },
  ];

  target.innerHTML = `
    <div class="kpi-grid">
      ${signals
        .map((signal) => {
          const points = sparklinePoints(signal.values, 150, 34);
          return `
            <div class="kpi-item">
              <div class="k">${signal.name}</div>
              <div class="v">${signal.value}</div>
              <svg class="spark" viewBox="0 0 150 34" aria-hidden="true">
                <polyline points="${points}" fill="none" stroke="${signal.color}" stroke-width="1.8" stroke-linecap="round"></polyline>
              </svg>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderLineTrend(target) {
  const rows = data.dailySeries;
  const width = getPlotWidth(target);

  const chart = Plot.plot({
    width,
    height: 180,
    marginTop: 12,
    marginRight: 14,
    marginBottom: 30,
    marginLeft: 44,
    x: { label: null },
    y: { label: "quality", grid: true },
    marks: [
      Plot.ruleY([80], { stroke: "rgba(255,255,255,0.2)", strokeDasharray: "4,4" }),
      Plot.lineY(rows, { x: "date", y: "quality", stroke: "#d1d8e7", curve: "catmull-rom", strokeWidth: 2.2 }),
      Plot.dot(rows.filter((_, index) => index % 7 === 0), {
        x: "date",
        y: "quality",
        fill: "#d1d8e7",
        r: 2.5,
      }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderAreaTrend(target) {
  const rows = data.dailySeries.map((row) => ({ ...row, pass: row.passRate * 100 }));
  const width = getPlotWidth(target);

  const chart = Plot.plot({
    width,
    height: 180,
    marginTop: 12,
    marginRight: 14,
    marginBottom: 30,
    marginLeft: 44,
    x: { label: null },
    y: { label: "pass %", grid: true },
    marks: [
      Plot.areaY(rows, {
        x: "date",
        y: "pass",
        curve: "catmull-rom",
        fill: "rgba(198,206,219,0.35)",
      }),
      Plot.lineY(rows, { x: "date", y: "pass", stroke: "#c5cfdf", curve: "catmull-rom", strokeWidth: 1.8 }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderVersionBars(target) {
  const rows = data.suiteVersionMetrics;
  const width = getPlotWidth(target);

  const chart = Plot.plot({
    width,
    height: 190,
    marginTop: 22,
    marginRight: 8,
    marginBottom: 30,
    marginLeft: 42,
    x: { label: null },
    y: { label: "quality", grid: true },
    fx: { label: null, ticks: versions.slice(-3), tickRotate: 0 },
    marks: [
      Plot.barY(rows.filter((row) => versions.slice(-3).includes(row.version)), {
        fx: "version",
        x: "suite",
        y: "quality",
        fill: "#c1cad9",
      }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderStackedArea(target) {
  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 190,
    marginTop: 12,
    marginRight: 12,
    marginBottom: 30,
    marginLeft: 42,
    x: { label: null },
    y: { label: "workload", grid: true },
    color: { legend: false },
    marks: [
      Plot.areaY(data.weeklyShare, {
        x: "week",
        y: "value",
        fill: "suite",
        order: "sum",
        curve: "basis",
      }),
    ],
  });

  target.innerHTML = `
    <div class="plot-wrap"></div>
    <div class="legend-row">
      ${suites
        .map((suite) => `<span><i class="dot" style="background:${suiteColors[suite]}"></i>${suite}</span>`)
        .join("")}
    </div>
  `;
  target.querySelector(".plot-wrap").append(chart);
}

function renderSuiteHeatmap(target) {
  const baselineVersion = versions[0];
  const baselineBySuite = Object.fromEntries(
    suites.map((suite) => {
      const row = data.suiteVersionMetrics.find((item) => item.version === baselineVersion && item.suite === suite);
      return [suite, row.passRate];
    }),
  );

  const rows = data.suiteVersionMetrics.map((row) => ({
    ...row,
    delta: (row.passRate - baselineBySuite[row.suite]) * 100,
  }));

  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 188,
    marginTop: 14,
    marginRight: 10,
    marginBottom: 30,
    marginLeft: 84,
    x: { label: null, domain: versions },
    y: { label: null },
    color: { scheme: "BuPu", label: "delta" },
    marks: [
      Plot.cell(rows, { x: "version", y: "suite", fill: "delta", inset: 1, title: (d) => `${d.suite} ${d.version}` }),
      Plot.text(rows, {
        x: "version",
        y: "suite",
        text: (d) => formatSigned(d.delta, 1),
        fill: "#101317",
        fontSize: 9,
      }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderCandlestick(target) {
  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 190,
    marginTop: 10,
    marginRight: 12,
    marginBottom: 30,
    marginLeft: 44,
    x: { label: null },
    y: { label: "quality", grid: true },
    marks: [
      Plot.ruleX(data.candles, {
        x: "date",
        y1: "low",
        y2: "high",
        stroke: "#b3bfce",
      }),
      Plot.barY(data.candles, {
        x: "date",
        y1: "open",
        y2: "close",
        fill: (d) => (d.close >= d.open ? "#b7c8bc" : "#c5a3a9"),
        inset: 1.1,
      }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderRetentionHeat(target) {
  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 188,
    marginTop: 12,
    marginRight: 10,
    marginBottom: 30,
    marginLeft: 52,
    x: { label: "week" },
    y: { label: null },
    color: { scheme: "Greys", reverse: true, label: "retention" },
    marks: [
      Plot.cell(data.retention, { x: "week", y: "cohort", fill: "rate", inset: 1 }),
      Plot.text(data.retention, {
        x: "week",
        y: "cohort",
        text: (d) => `${Math.round(d.rate * 100)}%`,
        fill: (d) => (d.rate > 0.65 ? "#0f1217" : "#d6dce8"),
        fontSize: 8,
      }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderHistogram(target) {
  const bins = histogram(data.samples.map((sample) => sample.delta), -12, 12, 1.5);
  const width = getPlotWidth(target);

  const chart = Plot.plot({
    width,
    height: 180,
    marginTop: 10,
    marginRight: 10,
    marginBottom: 44,
    marginLeft: 40,
    x: { label: null, tickRotate: -45 },
    y: { label: "count", grid: true },
    marks: [
      Plot.barY(bins, {
        x: "label",
        y: "count",
        fill: (d) => (d.mid >= 0 ? "#b2c5b8" : "#c4a2aa"),
      }),
      Plot.ruleY([0]),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderBoxplot(target) {
  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 188,
    marginTop: 12,
    marginRight: 12,
    marginBottom: 30,
    marginLeft: 42,
    x: { label: null },
    y: { label: "delta", grid: true },
    marks: [
      Plot.ruleY([0], { stroke: "rgba(255,255,255,0.2)" }),
      Plot.boxY(data.samples, {
        x: "suite",
        y: "delta",
        fill: "rgba(191,202,217,0.45)",
        stroke: "#cad1de",
      }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderPareto(target) {
  const negatives = data.samples.filter((sample) => sample.delta < -3 && sample.errorType !== "None");
  const counts = countBy(negatives, "errorType");
  const rows = Object.entries(counts)
    .map(([errorType, count]) => ({ errorType, count }))
    .sort((a, b) => b.count - a.count);

  if (rows.length === 0) {
    target.innerHTML = `<p class="empty">暂无可计算的失败类型。</p>`;
    return;
  }

  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const maxCount = rows[0].count;
  let cumulative = 0;
  const paretoRows = rows.map((row) => {
    cumulative += row.count;
    return {
      ...row,
      cumulativeRate: cumulative / total,
      scaled: (cumulative / total) * maxCount,
    };
  });

  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 190,
    marginTop: 10,
    marginRight: 12,
    marginBottom: 40,
    marginLeft: 42,
    x: { label: null, tickRotate: -18 },
    y: { label: "count", grid: true },
    marks: [
      Plot.barY(paretoRows, { x: "errorType", y: "count", fill: "#c7b7a5" }),
      Plot.lineY(paretoRows, { x: "errorType", y: "scaled", stroke: "#ced4df", marker: true, strokeWidth: 2 }),
      Plot.text(paretoRows, {
        x: "errorType",
        y: "scaled",
        dy: -8,
        text: (d) => `${Math.round(d.cumulativeRate * 100)}%`,
        fill: "#d8dfe9",
        fontSize: 8,
      }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderWaterfall(target) {
  const contributions = [
    { step: "Baseline", value: 78 },
    { step: "Prompt", value: 3.8 },
    { step: "RAG", value: 2.6 },
    { step: "Tool", value: -1.7 },
    { step: "Safety", value: 1.4 },
    { step: "Noise", value: -0.9 },
  ];

  let running = 0;
  const rows = contributions.map((item, index) => {
    if (index === 0) {
      running = item.value;
      return {
        step: item.step,
        start: 0,
        end: item.value,
        value: item.value,
      };
    }

    const start = running;
    running += item.value;
    return {
      step: item.step,
      start,
      end: running,
      value: item.value,
    };
  });

  rows.push({ step: "Final", start: 0, end: running, value: running, final: true });

  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 190,
    marginTop: 10,
    marginRight: 10,
    marginBottom: 32,
    marginLeft: 42,
    x: { label: null },
    y: { label: "score", grid: true },
    marks: [
      Plot.ruleY([0]),
      Plot.barY(rows, {
        x: "step",
        y1: "start",
        y2: "end",
        fill: (d) => {
          if (d.final) return "#d0d7e4";
          return d.value >= 0 ? "#b5c7b9" : "#c5a2aa";
        },
      }),
      Plot.text(rows, {
        x: "step",
        y: "end",
        dy: -7,
        text: (d) => (d.final ? d.end.toFixed(1) : formatSigned(d.value, 1)),
        fill: "#d5dce8",
        fontSize: 8,
      }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderCalendarHeat(target) {
  const byDay = new Map();
  data.alerts.forEach((alert) => {
    const key = keyDate(alert.date);
    byDay.set(key, (byDay.get(key) || 0) + severityRank[alert.severity]);
  });

  const cells = data.dailySeries.slice(-56).map((row) => {
    const intensity = byDay.get(keyDate(row.date)) || 0;
    return {
      intensity,
      color: calendarColor(intensity),
      title: `${formatDate(row.date)} | score ${intensity}`,
    };
  });

  target.innerHTML = `
    <div class="calendar">
      ${cells.map((cell) => `<div class="day" title="${cell.title}" style="background:${cell.color}"></div>`).join("")}
    </div>
    <div class="legend-row">
      <span><i class="dot" style="background:#2f343d"></i>low</span>
      <span><i class="dot" style="background:#667286"></i>mid</span>
      <span><i class="dot" style="background:#bba6a6"></i>high</span>
    </div>
  `;
}

function renderScatter(target) {
  const width = getPlotWidth(target);
  const rows = data.samples.slice(0, 180);

  const chart = Plot.plot({
    width,
    height: 188,
    marginTop: 10,
    marginRight: 10,
    marginBottom: 30,
    marginLeft: 44,
    x: { label: "latency ms", grid: true },
    y: { label: "candidate", grid: true },
    marks: [
      Plot.dot(rows, {
        x: "latency",
        y: "candidate",
        fill: (d) => suiteColors[d.suite] || "#c5ccd8",
        r: 2.7,
        opacity: 0.75,
      }),
    ],
  });

  target.innerHTML = `
    <div class="plot-wrap"></div>
    <div class="legend-row">${suites
      .map((suite) => `<span><i class="dot" style="background:${suiteColors[suite]}"></i>${suite}</span>`)
      .join("")}</div>
  `;
  target.querySelector(".plot-wrap").append(chart);
}

function renderBubble(target) {
  const width = getPlotWidth(target);
  const rows = data.samples.slice(0, 140);

  const chart = Plot.plot({
    width,
    height: 188,
    marginTop: 10,
    marginRight: 10,
    marginBottom: 30,
    marginLeft: 44,
    x: { label: "benchmark", grid: true },
    y: { label: "candidate", grid: true },
    marks: [
      Plot.ruleY([80], { stroke: "rgba(255,255,255,0.18)", strokeDasharray: "4,4" }),
      Plot.dot(rows, {
        x: "benchmark",
        y: "candidate",
        r: (d) => Math.max(2.5, Math.min(8, Math.abs(d.delta) + 2)),
        fill: (d) => (d.delta >= 0 ? "#b4c6b7" : "#c7a5ac"),
        opacity: 0.72,
      }),
    ],
  });

  target.innerHTML = `
    <div class="plot-wrap"></div>
    <div class="legend-row">
      <span><i class="dot" style="background:#b4c6b7"></i>delta >= 0</span>
      <span><i class="dot" style="background:#c7a5ac"></i>delta < 0</span>
    </div>
  `;
  target.querySelector(".plot-wrap").append(chart);
}

function renderCorrelationMatrix(target) {
  const fields = ["benchmark", "candidate", "delta", "latency", "tokens"];
  const matrix = [];

  fields.forEach((x) => {
    fields.forEach((y) => {
      matrix.push({
        x,
        y,
        corr: correlation(data.samples.map((sample) => sample[x]), data.samples.map((sample) => sample[y])),
      });
    });
  });

  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 188,
    marginTop: 10,
    marginRight: 10,
    marginBottom: 46,
    marginLeft: 56,
    x: { label: null, domain: fields, tickRotate: -25 },
    y: { label: null, domain: fields },
    color: { scheme: "RdBu", reverse: true, pivot: 0 },
    marks: [
      Plot.cell(matrix, { x: "x", y: "y", fill: "corr", inset: 1 }),
      Plot.text(matrix, {
        x: "x",
        y: "y",
        text: (d) => d.corr.toFixed(2),
        fill: (d) => (Math.abs(d.corr) > 0.45 ? "#0f1216" : "#dce2ec"),
        fontSize: 8,
      }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderParallelCoordinates(target) {
  const fields = ["benchmark", "candidate", "delta", "latency", "tokens"];
  const subset = data.samples.slice(0, 32);
  const mins = {};
  const maxs = {};

  fields.forEach((field) => {
    mins[field] = Math.min(...subset.map((row) => row[field]));
    maxs[field] = Math.max(...subset.map((row) => row[field]));
  });

  const width = Math.max(300, getPlotWidth(target));
  const height = 170;
  const padX = 22;
  const padY = 14;
  const axisX = fields.map((_, index) => padX + (index * (width - padX * 2)) / (fields.length - 1));

  const polylines = subset
    .map((row) => {
      const points = fields
        .map((field, index) => {
          const normalized = normalize(row[field], mins[field], maxs[field]);
          const y = padY + (1 - normalized) * (height - padY * 2);
          return `${axisX[index].toFixed(2)},${y.toFixed(2)}`;
        })
        .join(" ");
      const stroke = row.delta >= 0 ? "rgba(171,198,182,0.45)" : "rgba(198,154,160,0.45)";
      return `<polyline points="${points}" fill="none" stroke="${stroke}" stroke-width="1"></polyline>`;
    })
    .join("");

  const axes = fields
    .map((field, index) => {
      const x = axisX[index];
      return `
        <line x1="${x}" y1="${padY}" x2="${x}" y2="${height - padY}" stroke="rgba(255,255,255,0.22)" stroke-width="1"></line>
        <text x="${x}" y="${height - 2}" text-anchor="middle" fill="#a8b0bf" font-size="9" font-family="JetBrains Mono">${field}</text>
      `;
    })
    .join("");

  target.innerHTML = `
    <svg class="flow-svg" viewBox="0 0 ${width} ${height}" aria-label="parallel-coordinates">
      ${polylines}
      ${axes}
    </svg>
  `;
}

function renderRadar(target) {
  const centerX = 150;
  const centerY = 84;
  const radius = 62;

  const values = suites.map((suite) => {
    const rows = data.samples.filter((sample) => sample.suite === suite);
    return { suite, value: average(rows.map((row) => row.candidate)) };
  });

  const levels = [0.25, 0.5, 0.75, 1];
  const rings = levels
    .map((level) => {
      const points = suites
        .map((_, index) => {
          const angle = -Math.PI / 2 + (index * Math.PI * 2) / suites.length;
          const x = centerX + Math.cos(angle) * radius * level;
          const y = centerY + Math.sin(angle) * radius * level;
          return `${x.toFixed(2)},${y.toFixed(2)}`;
        })
        .join(" ");
      return `<polygon points="${points}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1"></polygon>`;
    })
    .join("");

  const spokes = suites
    .map((suite, index) => {
      const angle = -Math.PI / 2 + (index * Math.PI * 2) / suites.length;
      const x = centerX + Math.cos(angle) * radius;
      const y = centerY + Math.sin(angle) * radius;
      const lx = centerX + Math.cos(angle) * (radius + 16);
      const ly = centerY + Math.sin(angle) * (radius + 16);
      return `
        <line x1="${centerX}" y1="${centerY}" x2="${x}" y2="${y}" stroke="rgba(255,255,255,0.15)" stroke-width="1"></line>
        <text x="${lx}" y="${ly}" text-anchor="middle" fill="#a8b0bf" font-size="8.5" font-family="JetBrains Mono">${suite}</text>
      `;
    })
    .join("");

  const polygonPoints = values
    .map((item, index) => {
      const angle = -Math.PI / 2 + (index * Math.PI * 2) / suites.length;
      const level = clamp((item.value - 60) / 35, 0, 1);
      const x = centerX + Math.cos(angle) * radius * level;
      const y = centerY + Math.sin(angle) * radius * level;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");

  target.innerHTML = `
    <svg class="flow-svg" viewBox="0 0 300 170" aria-label="radar-chart">
      ${rings}
      ${spokes}
      <polygon points="${polygonPoints}" fill="rgba(201,208,218,0.33)" stroke="#d2d9e7" stroke-width="1.5"></polygon>
    </svg>
  `;
}

function renderGauge(target) {
  const value = data.dailySeries.at(-1).passRate;
  const percent = Math.round(value * 100);
  const angle = -90 + value * 180;

  target.innerHTML = `
    <div class="gauge-wrap">
      <div class="gauge" style="--value:${value};">
        <div class="needle" style="transform:translate(-50%, -100%) rotate(${angle}deg);"></div>
        <div class="center-dot"></div>
      </div>
      <div class="gauge-meta">
        <div class="v">${percent}%</div>
        <div class="k">Gate target 90%</div>
      </div>
    </div>
  `;
}

function renderGantt(target) {
  const width = getPlotWidth(target);

  const chart = Plot.plot({
    width,
    height: 188,
    marginTop: 10,
    marginRight: 10,
    marginBottom: 30,
    marginLeft: 84,
    x: { label: null, grid: true },
    y: { label: null },
    marks: [
      Plot.barX(data.ganttTasks, {
        y: "task",
        x1: "start",
        x2: "end",
        fill: "owner",
      }),
      Plot.text(data.ganttTasks, {
        y: "task",
        x: "end",
        dx: 6,
        textAnchor: "start",
        text: (d) => d.owner,
        fill: "#cfd6e2",
        fontSize: 8,
      }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderAlertTimeline(target) {
  const rows = data.alerts.slice(-60);
  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 188,
    marginTop: 10,
    marginRight: 10,
    marginBottom: 30,
    marginLeft: 40,
    x: { label: null },
    y: {
      label: null,
      domain: [0.7, 4.3],
      ticks: [1, 2, 3, 4],
      tickFormat: (value) => ({ 1: "P3", 2: "P2", 3: "P1", 4: "P0" }[value]),
      grid: true,
    },
    marks: [
      Plot.dot(rows, {
        x: "date",
        y: (d) => severityRank[d.severity],
        fill: (d) => severityColor[d.severity],
        r: 3.8,
      }),
      Plot.line(rows, {
        x: "date",
        y: (d) => severityRank[d.severity],
        stroke: "rgba(255,255,255,0.16)",
        curve: "step",
      }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderProgressList(target) {
  target.innerHTML = `
    <div class="progress-list">
      ${data.moduleProgress
        .map((item) => {
          return `
            <div class="progress-item">
              <div class="progress-head">
                <span>${item.name}</span>
                <span>${item.progress}%</span>
              </div>
              <div class="progress-track">
                <span class="progress-bar" style="width:${item.progress}%; background:${item.progress >= 85 ? "#a9c8b4" : item.progress >= 65 ? "#cab694" : "#c69aa0"};"></span>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderFunnel(target) {
  const total = data.funnelStages[0].value;
  target.innerHTML = `
    <div class="funnel">
      ${data.funnelStages
        .map((stage) => {
          const ratio = (stage.value / total) * 100;
          return `
            <div class="funnel-row">
              <span class="label">${stage.name}</span>
              <div class="track"><span class="bar" style="width:${ratio.toFixed(1)}%;background:${stage.color}"></span></div>
              <span class="value">${stage.value} (${ratio.toFixed(1)}%)</span>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderSankeyLite(target) {
  const width = 320;
  const height = 170;

  target.innerHTML = `
    <svg class="flow-svg" viewBox="0 0 ${width} ${height}" aria-label="sankey-lite">
      <rect class="flow-node" x="12" y="24" width="74" height="38" rx="6"></rect>
      <rect class="flow-node" x="122" y="14" width="84" height="30" rx="6"></rect>
      <rect class="flow-node" x="122" y="58" width="84" height="30" rx="6"></rect>
      <rect class="flow-node" x="232" y="20" width="76" height="34" rx="6"></rect>
      <rect class="flow-node" x="232" y="68" width="76" height="34" rx="6"></rect>

      <path class="flow-line" d="M86,35 C104,35 106,25 122,25"></path>
      <path class="flow-line" d="M86,50 C104,50 106,72 122,72"></path>
      <path class="flow-line" d="M206,29 C220,29 220,33 232,33"></path>
      <path class="flow-line" d="M206,29 C220,29 220,83 232,83"></path>
      <path class="flow-line" d="M206,73 C220,73 220,33 232,33"></path>
      <path class="flow-line" d="M206,73 C220,73 220,83 232,83"></path>

      <text class="flow-label" x="49" y="47" text-anchor="middle">Input</text>
      <text class="flow-label" x="164" y="33" text-anchor="middle">Pass</text>
      <text class="flow-label" x="164" y="77" text-anchor="middle">Fail</text>
      <text class="flow-label" x="270" y="40" text-anchor="middle">Ship</text>
      <text class="flow-label" x="270" y="88" text-anchor="middle">Review</text>
    </svg>
  `;
}

function renderDecisionFlow(target) {
  target.innerHTML = `
    <svg class="flow-svg" viewBox="0 0 330 170" aria-label="decision-flow">
      <rect class="flow-node" x="18" y="66" width="74" height="30" rx="6"></rect>
      <polygon class="flow-node" points="140,56 186,80 140,104 94,80"></polygon>
      <rect class="flow-node" x="214" y="34" width="90" height="30" rx="6"></rect>
      <rect class="flow-node" x="214" y="104" width="90" height="30" rx="6"></rect>

      <path class="flow-line" d="M92,81 L94,81"></path>
      <path class="flow-line" d="M186,80 L214,49"></path>
      <path class="flow-line" d="M186,80 L214,119"></path>

      <text class="flow-label" x="55" y="84" text-anchor="middle">Run</text>
      <text class="flow-label" x="140" y="84" text-anchor="middle">Gate?</text>
      <text class="flow-label" x="259" y="54" text-anchor="middle">Release</text>
      <text class="flow-label" x="259" y="124" text-anchor="middle">Rollback</text>
      <text class="flow-label" x="198" y="60" text-anchor="middle">yes</text>
      <text class="flow-label" x="198" y="108" text-anchor="middle">no</text>
    </svg>
  `;
}

function renderDetailTable(target) {
  const rows = data.samples
    .slice()
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 10);

  target.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>sample</th>
            <th>suite</th>
            <th>bench</th>
            <th>cand</th>
            <th>delta</th>
            <th>latency</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map((row) => {
              return `
                <tr>
                  <td>${row.sampleId}</td>
                  <td>${row.suite}</td>
                  <td>${row.benchmark.toFixed(1)}</td>
                  <td>${row.candidate.toFixed(1)}</td>
                  <td class="${row.delta >= 0 ? "delta-pos" : "delta-neg"}">${formatSigned(row.delta, 1)}</td>
                  <td>${Math.round(row.latency)}ms</td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderDiffViewer(target) {
  target.innerHTML = `
    <div class="diff">
      <pre>${data.diffPair.benchmark}</pre>
      <pre>${data.diffPair.candidate}</pre>
    </div>
  `;
}

function renderTagCloud(target) {
  target.innerHTML = `
    <div class="chips">
      ${data.tagWeights
        .map((item) => {
          const size = 0.62 + item.weight * 0.017;
          return `<span class="chip" style="font-size:${size.toFixed(2)}rem">${item.tag}</span>`;
        })
        .join("")}
    </div>
  `;
}

function renderTreemapMosaic(target) {
  target.innerHTML = `
    <div class="mosaic">
      ${data.treeBlocks
        .map((block) => {
          return `<div class="mosaic-item" style="grid-column:${block.colStart} / span ${block.colSpan};grid-row:${block.rowStart} / span ${block.rowSpan};"><span>${block.name}</span><strong>${block.value}%</strong></div>`;
        })
        .join("")}
    </div>
  `;
}

function buildData() {
  const rng = seeded(20260209);
  const startDate = new Date("2026-01-01T00:00:00");
  const dailySeries = [];

  for (let day = 0; day < 56; day += 1) {
    const date = new Date(startDate);
    date.setDate(startDate.getDate() + day);

    dailySeries.push({
      date,
      quality: clamp(77 + Math.sin(day / 6) * 4.2 + day * 0.08 + (rng() - 0.5) * 1.7, 68, 96),
      passRate: clamp(0.84 + Math.sin(day / 8) * 0.026 + day * 0.001 + (rng() - 0.5) * 0.012, 0.72, 0.98),
      latency: clamp(980 - day * 2.8 + Math.cos(day / 5.8) * 35 + (rng() - 0.5) * 28, 520, 1280),
      regressions: clamp(26 - day * 0.22 + Math.sin(day / 4) * 4 + (rng() - 0.5) * 2.2, 4, 38),
    });
  }

  const suiteVersionMetrics = [];
  versions.forEach((version, versionIndex) => {
    suites.forEach((suite, suiteIndex) => {
      const wave = Math.sin((suiteIndex + 1) * (versionIndex + 1));
      suiteVersionMetrics.push({
        version,
        suite,
        quality: clamp(74 + versionIndex * 2.7 + suiteIndex * 1.4 + wave * 1.7 + (rng() - 0.5) * 1.8, 60, 95),
        passRate: clamp(0.82 + versionIndex * 0.021 + suiteIndex * 0.003 + wave * 0.009 + (rng() - 0.5) * 0.012, 0.69, 0.99),
      });
    });
  });

  const samples = [];
  for (let index = 1; index <= 260; index += 1) {
    const suite = suites[index % suites.length];
    const suiteIndex = suites.indexOf(suite);
    const benchmark = clamp(67 + ((index * 13) % 22) + suiteIndex * 1.8 + (rng() - 0.5) * 4, 45, 96);
    const candidate = clamp(benchmark + 2.3 + (rng() - 0.5) * 6.8 - (index % 10 === 0 ? rng() * 6.2 : 0), 32, 99);
    const delta = candidate - benchmark;
    const latency = clamp(940 + suiteIndex * 30 + (index % 11) * 14 + (rng() - 0.5) * 120, 320, 2300);
    const tokens = Math.round(clamp(120 + (index % 17) * 48 + (rng() - 0.5) * 180, 40, 1800));
    const date = dailySeries[index % dailySeries.length].date;

    samples.push({
      sampleId: `S-${String(index).padStart(3, "0")}`,
      suite,
      benchmark,
      candidate,
      delta,
      latency,
      tokens,
      errorType: delta < -3.2 ? errorTypes[Math.floor(rng() * errorTypes.length)] : "None",
      date,
    });
  }

  const alerts = [];
  dailySeries.forEach((row, index) => {
    const count = index % 4 === 0 ? 2 : index % 2 === 0 ? 1 : 0;
    for (let i = 0; i < count; i += 1) {
      const severity = pickWeighted(rng, [
        ["P3", 0.44],
        ["P2", 0.33],
        ["P1", 0.18],
        ["P0", 0.05],
      ]);
      alerts.push({
        date: row.date,
        severity,
        suite: suites[(index + i) % suites.length],
      });
    }
  });

  const candles = dailySeries.slice(-28).map((row, index, arr) => {
    const prev = arr[Math.max(0, index - 1)].quality;
    const open = clamp(prev + (rng() - 0.5) * 2, 65, 98);
    const close = clamp(row.quality + (rng() - 0.5) * 1.6, 65, 98);
    const low = Math.min(open, close) - (0.4 + rng() * 1.6);
    const high = Math.max(open, close) + (0.4 + rng() * 1.9);
    return {
      date: row.date,
      open,
      close,
      low,
      high,
    };
  });

  const weeklyShare = [];
  for (let week = 1; week <= 8; week += 1) {
    let total = 0;
    const buffer = suites.map((suite, suiteIndex) => {
      const value = clamp(18 + suiteIndex * 3 + Math.sin((week + suiteIndex) / 2) * 3 + (rng() - 0.5) * 2.8, 8, 35);
      total += value;
      return { suite, value };
    });
    buffer.forEach((item) => {
      weeklyShare.push({ week, suite: item.suite, value: (item.value / total) * 100 });
    });
  }

  const retention = [];
  for (let cohort = 1; cohort <= 6; cohort += 1) {
    for (let week = 0; week <= 7; week += 1) {
      const decay = Math.pow(0.85 - cohort * 0.02, week);
      retention.push({
        cohort: `C${cohort}`,
        week,
        rate: clamp(0.95 * decay + (rng() - 0.5) * 0.05, 0.18, 1),
      });
    }
  }

  const funnelStages = [
    { name: "Total", value: 240, color: "#8e9bb0" },
    { name: "Stable", value: 196, color: "#a0afc4" },
    { name: "Within Gate", value: 168, color: "#b2c2d4" },
    { name: "Quality >= 80", value: 132, color: "#c4cedb" },
    { name: "Release Ready", value: 111, color: "#d2d9e3" },
  ];

  const ganttTasks = [
    { task: "Dataset Freeze", owner: "QA", start: new Date("2026-02-01"), end: new Date("2026-02-03") },
    { task: "Batch Evaluate", owner: "Eval", start: new Date("2026-02-03"), end: new Date("2026-02-07") },
    { task: "Failure Triage", owner: "Core", start: new Date("2026-02-06"), end: new Date("2026-02-10") },
    { task: "Prompt Tuning", owner: "LM", start: new Date("2026-02-08"), end: new Date("2026-02-13") },
    { task: "Tool Fix", owner: "Infra", start: new Date("2026-02-09"), end: new Date("2026-02-14") },
    { task: "Rerun Gate", owner: "QA", start: new Date("2026-02-14"), end: new Date("2026-02-16") },
  ];

  const moduleProgress = [
    { name: "Reasoning QA", progress: 92 },
    { name: "Retrieval QA", progress: 84 },
    { name: "Safety QA", progress: 76 },
    { name: "Tool Use QA", progress: 68 },
    { name: "Long Context QA", progress: 81 },
  ];

  const diffPair = {
    benchmark: [
      "Benchmark",
      "任务: 生成可执行排障建议",
      "输出: 3 条证据 + 1 条风险提示",
      "结论: 建议灰度 10% 并观察 24h",
    ].join("\n"),
    candidate: [
      "Candidate",
      "任务: 生成可执行排障建议",
      "输出: <mark>仅 1 条证据</mark> + 风险提示",
      "结论: 建议直接全量发布",
      "问题: <mark>忽略回归阈值</mark>",
    ].join("\n"),
  };

  const tagWeights = [
    { tag: "schema drift", weight: 24 },
    { tag: "citation miss", weight: 20 },
    { tag: "tool timeout", weight: 18 },
    { tag: "format jitter", weight: 16 },
    { tag: "long-context drop", weight: 13 },
    { tag: "reasoning shortcut", weight: 12 },
    { tag: "unsafe fallback", weight: 10 },
    { tag: "precision loss", weight: 9 },
    { tag: "hallucination", weight: 8 },
  ];

  const treeBlocks = [
    { name: "Reasoning", value: 28, colStart: 1, colSpan: 5, rowStart: 1, rowSpan: 3 },
    { name: "Retrieval", value: 22, colStart: 6, colSpan: 4, rowStart: 1, rowSpan: 2 },
    { name: "Safety", value: 18, colStart: 10, colSpan: 3, rowStart: 1, rowSpan: 2 },
    { name: "Tool Use", value: 17, colStart: 6, colSpan: 4, rowStart: 3, rowSpan: 2 },
    { name: "Long Ctx", value: 15, colStart: 10, colSpan: 3, rowStart: 3, rowSpan: 2 },
  ];

  return {
    dailySeries,
    suiteVersionMetrics,
    samples,
    alerts,
    candles,
    weeklyShare,
    retention,
    funnelStages,
    ganttTasks,
    moduleProgress,
    diffPair,
    tagWeights,
    treeBlocks,
  };
}

function histogram(values, min, max, step) {
  const bins = [];
  for (let start = min; start < max; start += step) {
    bins.push({
      min: start,
      max: start + step,
      mid: start + step / 2,
      label: `${Math.round(start)}~${Math.round(start + step)}`,
      count: 0,
    });
  }

  values.forEach((value) => {
    if (value < min || value >= max) return;
    const index = Math.floor((value - min) / step);
    if (bins[index]) bins[index].count += 1;
  });

  return bins;
}

function countBy(rows, key) {
  return rows.reduce((accumulator, row) => {
    const value = row[key];
    accumulator[value] = (accumulator[value] || 0) + 1;
    return accumulator;
  }, {});
}

function correlation(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  if (n === 0) return 0;
  const xMean = average(xs);
  const yMean = average(ys);

  let numerator = 0;
  let xVar = 0;
  let yVar = 0;

  for (let i = 0; i < n; i += 1) {
    const xd = xs[i] - xMean;
    const yd = ys[i] - yMean;
    numerator += xd * yd;
    xVar += xd * xd;
    yVar += yd * yd;
  }

  if (xVar === 0 || yVar === 0) return 0;
  return numerator / Math.sqrt(xVar * yVar);
}

function average(values) {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const index = Math.floor((sorted.length - 1) * p);
  return sorted[index];
}

function sparklinePoints(values, width, height, pad = 3) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return values
    .map((value, index) => {
      const x = pad + (index * (width - pad * 2)) / Math.max(1, values.length - 1);
      const y = pad + (1 - normalize(value, min, max)) * (height - pad * 2);
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
}

function normalize(value, min, max) {
  if (max === min) return 0.5;
  return (value - min) / (max - min);
}

function calendarColor(value) {
  if (value <= 0) return "#252a33";
  if (value <= 2) return "#4a5568";
  if (value <= 4) return "#707f95";
  if (value <= 6) return "#9a8e95";
  return "#bba6a6";
}

function keyDate(date) {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function formatDate(date) {
  return new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit" }).format(date);
}

function formatSigned(value, digits = 1) {
  return `${value >= 0 ? "+" : ""}${value.toFixed(digits)}`;
}

function getPlotWidth(target) {
  const width = target.getBoundingClientRect().width;
  if (!Number.isFinite(width)) return 360;
  return Math.max(300, Math.floor(width - 8));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function pickWeighted(rng, choices) {
  const total = choices.reduce((sum, [, weight]) => sum + weight, 0);
  let needle = rng() * total;
  for (const [value, weight] of choices) {
    needle -= weight;
    if (needle <= 0) return value;
  }
  return choices.at(-1)[0];
}

function seeded(seed) {
  let current = seed >>> 0;
  return () => {
    current = (1664525 * current + 1013904223) % 4294967296;
    return current / 4294967296;
  };
}

function debounce(fn, wait) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}
