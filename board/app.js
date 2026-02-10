import * as Plot from "https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6/+esm";
import { BehaviorSubject, combineLatest } from "https://cdn.jsdelivr.net/npm/rxjs@7.8.1/+esm";

const versions = ["v2.4.0", "v2.4.1", "v2.4.2", "v2.5.0-rc1", "v2.5.0"];
const suites = ["Reasoning", "Retrieval", "Safety", "Tool Use", "Long Context"];
const severityRank = { P3: 1, P2: 2, P1: 3, P0: 4 };
const severityColor = { P0: "#b3122b", P1: "#d4373f", P2: "#f07137", P3: "#eaa100" };
const paletteBySuite = {
  Reasoning: "#0e7f73",
  Retrieval: "#2a8f46",
  Safety: "#c26900",
  "Tool Use": "#b25f2e",
  "Long Context": "#5f6e61",
};

const { runMetrics, sampleResults, alerts } = buildData();

const versionSelect = document.querySelector("#versionSelect");
const suiteSelect = document.querySelector("#suiteSelect");
const thresholdRange = document.querySelector("#thresholdRange");
const thresholdValue = document.querySelector("#thresholdValue");
const stableOnly = document.querySelector("#stableOnly");
const selectionCount = document.querySelector("#selectionCount");
const selectionList = document.querySelector("#selectionList");
const componentGrid = document.querySelector("#componentGrid");

const version$ = new BehaviorSubject(versions.at(-1));
const suite$ = new BehaviorSubject("All");
const threshold$ = new BehaviorSubject(Number(thresholdRange.value));
const stableOnly$ = new BehaviorSubject(false);
const picked$ = new BehaviorSubject(
  new Set(["kpi-strip", "version-trend", "suite-heatmap", "regression-bar", "sample-diff", "run-table"]),
);

const componentCatalog = [
  {
    id: "kpi-strip",
    title: "KPI 总览条",
    badge: "overview",
    description: "版本发布后第一眼看质量、通过率、时延和漂移强度。",
    compact: true,
    render: renderKpiStrip,
  },
  {
    id: "version-trend",
    title: "版本趋势双线图",
    badge: "trend",
    description: "同一测试域下追踪 quality 与 pass rate 的版本轨迹。",
    render: renderVersionTrend,
  },
  {
    id: "suite-heatmap",
    title: "测试域热力矩阵",
    badge: "coverage",
    description: "每个 suite 相对基线版本的通过率变化，一眼识别薄弱域。",
    render: renderSuiteHeatmap,
  },
  {
    id: "regression-bar",
    title: "Top 回归样本",
    badge: "regression",
    description: "显示回归最严重的样本 id，适合版本门禁看板。",
    render: renderRegressionBars,
  },
  {
    id: "score-distribution",
    title: "Delta 分布直方图",
    badge: "distribution",
    description: "观察整体提升/回归分布，避免只看均值造成错判。",
    render: renderScoreDistribution,
  },
  {
    id: "latency-scatter",
    title: "质量-时延散点",
    badge: "tradeoff",
    description: "可视化 latency 与质量的权衡，适合模型调参评估。",
    render: renderLatencyScatter,
  },
  {
    id: "failure-donut",
    title: "失败类型占比",
    badge: "diagnostic",
    description: "按错误类型拆分阈值内的回归样本，定位主因。",
    compact: true,
    render: renderFailureDonut,
  },
  {
    id: "alert-timeline",
    title: "告警时间线",
    badge: "ops",
    description: "近三周告警等级变化，判断版本上线窗口是否稳定。",
    render: renderAlertTimeline,
  },
  {
    id: "sample-diff",
    title: "样本差异检视器",
    badge: "diff",
    description: "并排展示 benchmark 与 candidate 输出，快速人工复核。",
    render: renderSampleDiff,
  },
  {
    id: "run-table",
    title: "批量测试明细表",
    badge: "table",
    description: "用于导出和复盘：样本级分数、时延、差值、稳定性。",
    render: renderRunTable,
  },
  {
    id: "gate-decision",
    title: "发布门禁决策板",
    badge: "release",
    description: "按阈值、严重告警与回归比例给出 GO / CANARY / BLOCK 建议。",
    compact: true,
    render: renderGateDecision,
  },
  {
    id: "suite-rank",
    title: "Suite 改善排名",
    badge: "ranking",
    description: "对比 baseline 的质量变化，快速定位收益/退化最明显测试域。",
    render: renderSuiteRank,
  },
  {
    id: "delta-boxplot",
    title: "Delta 箱线分布",
    badge: "robustness",
    description: "按 suite 展示分布和离群点，识别长尾回归风险。",
    render: renderDeltaBoxplot,
  },
  {
    id: "cohort-funnel",
    title: "样本漏斗监控",
    badge: "funnel",
    description: "从总样本到可上线样本的多阶段转化，定位损耗步骤。",
    compact: true,
    render: renderCohortFunnel,
  },
  {
    id: "volatility-line",
    title: "样本波动控制线",
    badge: "stability",
    description: "按样本序列展示 delta 波动，并标记超过阈值的异常点。",
    render: renderVolatilityLine,
  },
  {
    id: "latency-percentile",
    title: "时延分位轨迹",
    badge: "latency",
    description: "各 suite 的 P50/P90/P95 时延剖面，评估尾部性能稳定性。",
    render: renderLatencyPercentile,
  },
  {
    id: "error-pareto",
    title: "失败 Pareto 图",
    badge: "pareto",
    description: "按失败类型排序并显示累计贡献，优先解决主导故障模式。",
    render: renderErrorPareto,
  },
];

initializeUI();
renderCatalogCards();

let currentContext = null;
combineLatest([version$, suite$, threshold$, stableOnly$]).subscribe(([version, suite, threshold, stable]) => {
  currentContext = { version, suite, threshold, stableOnly: stable };
  renderAll(currentContext);
});

picked$.subscribe((picked) => {
  syncPickInputs(picked);
  renderSelectionPills(picked);
});

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (currentContext) {
      renderAll(currentContext);
    }
  }, 120);
});

function initializeUI() {
  versionSelect.innerHTML = versions.map((version) => `<option value="${version}">${version}</option>`).join("");
  versionSelect.value = versions.at(-1);

  suiteSelect.innerHTML = [`<option value="All">All suites</option>`]
    .concat(suites.map((suite) => `<option value="${suite}">${suite}</option>`))
    .join("");
  suiteSelect.value = "All";

  thresholdValue.textContent = thresholdRange.value;

  versionSelect.addEventListener("change", (event) => {
    version$.next(event.target.value);
  });

  suiteSelect.addEventListener("change", (event) => {
    suite$.next(event.target.value);
  });

  thresholdRange.addEventListener("input", (event) => {
    const value = Number(event.target.value);
    thresholdValue.textContent = String(value);
    threshold$.next(value);
  });

  stableOnly.addEventListener("change", (event) => {
    stableOnly$.next(Boolean(event.target.checked));
  });
}

function renderCatalogCards() {
  componentGrid.innerHTML = componentCatalog
    .map(
      (component, index) => `
      <article class="component-card" data-card="${component.id}" style="--i:${index}">
        <div class="card-top">
          <div class="card-title-wrap">
            <span class="badge">${component.badge}</span>
            <h3>${String(index + 1).padStart(2, "0")} · ${component.title}</h3>
          </div>
          <label class="pick">
            <input class="pick-input" data-id="${component.id}" type="checkbox" />
            选用
          </label>
        </div>
        <p class="component-desc">${component.description}</p>
        <div id="preview-${component.id}" class="preview ${component.compact ? "small" : ""}"></div>
      </article>
    `,
    )
    .join("");

  const recommended = picked$.value;
  componentGrid.querySelectorAll(".pick-input").forEach((input) => {
    const componentId = input.dataset.id;
    input.checked = recommended.has(componentId);

    input.addEventListener("change", (event) => {
      const picked = new Set(picked$.value);
      if (event.target.checked) {
        picked.add(componentId);
      } else {
        picked.delete(componentId);
      }
      picked$.next(picked);
    });
  });

  componentGrid.querySelectorAll(".component-card").forEach((card) => {
    card.addEventListener("dblclick", () => {
      const shouldFocus = !card.classList.contains("focus");
      componentGrid.querySelectorAll(".component-card").forEach((node) => node.classList.remove("focus"));
      if (shouldFocus) {
        card.classList.add("focus");
      }
    });
  });
}

function syncPickInputs(picked) {
  componentGrid.querySelectorAll(".pick-input").forEach((input) => {
    const componentId = input.dataset.id;
    input.checked = picked.has(componentId);
  });
}

function renderSelectionPills(picked) {
  selectionCount.textContent = `${picked.size} / ${componentCatalog.length}`;
  if (picked.size === 0) {
    selectionList.innerHTML = `<span class="empty-hint">还没选组件，建议先勾选“总览 + 回归 + 差异检视器”。</span>`;
    return;
  }

  const titles = componentCatalog
    .filter((component) => picked.has(component.id))
    .map((component) => `<span class="pill">${component.title}</span>`);
  selectionList.innerHTML = titles.join("");
}

function renderAll(context) {
  componentCatalog.forEach((component) => {
    const target = document.querySelector(`#preview-${component.id}`);
    if (!target) return;
    component.render(target, context);
  });
}

function renderKpiStrip(target, context) {
  const current = metricsForVersion(context.version, context.suite, context.stableOnly);
  const baseline = metricsForVersion(versions[0], context.suite, context.stableOnly);
  const latencyDelta = current.latency - baseline.latency;

  const metrics = [
    {
      label: "Avg Quality",
      value: current.quality.toFixed(1),
      sub: `vs baseline ${formatSigned(current.quality - baseline.quality, 1)}`,
      tone: current.quality >= baseline.quality ? "good" : "warn",
    },
    {
      label: "Pass Rate",
      value: `${(current.passRate * 100).toFixed(1)}%`,
      sub: `vs baseline ${formatSigned((current.passRate - baseline.passRate) * 100, 1)}pt`,
      tone: current.passRate >= baseline.passRate ? "good" : "warn",
    },
    {
      label: "Avg Latency",
      value: `${Math.round(current.latency)}ms`,
      sub: `vs baseline ${formatSigned(latencyDelta, 0)}ms ${latencyDelta <= 0 ? "faster" : "slower"}`,
      tone: current.latency <= baseline.latency ? "good" : "warn",
    },
    {
      label: "Drift Index",
      value: current.drift.toFixed(2),
      sub: `gate <= ${context.threshold.toFixed(0)} points`,
      tone: current.drift <= context.threshold ? "good" : "warn",
    },
  ];

  target.innerHTML = `
    <div class="kpi-grid">
      ${metrics
        .map(
          (metric) => `
        <div class="kpi-item" data-tone="${metric.tone}">
          <div class="label">${metric.label}</div>
          <div class="value">${metric.value}</div>
          <div class="sub">${metric.sub}</div>
        </div>
      `,
        )
        .join("")}
    </div>
  `;
}

function renderVersionTrend(target, context) {
  const rows = versions.map((version) => ({
    version,
    ...metricsForVersion(version, context.suite, context.stableOnly),
  }));
  const width = getPlotWidth(target);

  const chart = Plot.plot({
    width,
    height: 192,
    marginTop: 14,
    marginRight: 16,
    marginBottom: 36,
    marginLeft: 46,
    x: { label: null, domain: versions },
    y: { label: "Score", grid: true },
    marks: [
      Plot.ruleY([80], { stroke: "rgba(16,25,18,0.2)", strokeDasharray: "4,3" }),
      Plot.lineY(rows, { x: "version", y: "quality", stroke: "#007f73", curve: "catmull-rom", strokeWidth: 2.2 }),
      Plot.dot(rows, { x: "version", y: "quality", fill: "#007f73", r: 3.2 }),
      Plot.lineY(rows, {
        x: "version",
        y: (row) => row.passRate * 100,
        stroke: "#ff5c35",
        curve: "catmull-rom",
        strokeWidth: 2.2,
      }),
      Plot.dot(rows, { x: "version", y: (row) => row.passRate * 100, fill: "#ff5c35", r: 3.2 }),
    ],
  });

  target.innerHTML = `
    <div class="plot-wrap"></div>
    <div class="legend-row">
      <span><i class="dot" style="background:#007f73"></i>Quality</span>
      <span><i class="dot" style="background:#ff5c35"></i>Pass Rate (%)</span>
    </div>
  `;
  target.querySelector(".plot-wrap").append(chart);
}

function renderSuiteHeatmap(target, context) {
  const visibleSuites = context.suite === "All" ? suites : [context.suite];
  const rows = [];

  visibleSuites.forEach((suite) => {
    const base = metricsForVersion(versions[0], suite, context.stableOnly);
    versions.forEach((version) => {
      const current = metricsForVersion(version, suite, context.stableOnly);
      rows.push({
        suite,
        version,
        delta: (current.passRate - base.passRate) * 100,
      });
    });
  });

  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 200,
    marginTop: 16,
    marginRight: 12,
    marginBottom: 34,
    marginLeft: 84,
    x: { label: null, domain: versions },
    y: { label: null },
    color: { label: "delta", scheme: "RdBu", pivot: 0 },
    marks: [
      Plot.cell(rows, { x: "version", y: "suite", fill: "delta", inset: 0.8, title: (d) => `${d.suite} | ${d.version}` }),
      Plot.text(rows, {
        x: "version",
        y: "suite",
        text: (d) => `${formatSigned(d.delta, 1)}`,
        fill: (d) => (Math.abs(d.delta) >= 2.8 ? "#fefefe" : "#1d241f"),
        fontSize: 10,
      }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderRegressionBars(target, context) {
  const rows = getFilteredSamples(context)
    .filter((row) => row.delta < 0)
    .sort((a, b) => a.delta - b.delta)
    .slice(0, 9)
    .map((row) => ({
      sampleId: row.sampleId,
      loss: Number(Math.abs(row.delta).toFixed(2)),
      suite: row.suite,
    }));

  if (rows.length === 0) {
    target.innerHTML = `<p class="empty-hint">当前过滤条件下没有回归样本。</p>`;
    return;
  }

  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 206,
    marginTop: 10,
    marginRight: 30,
    marginBottom: 32,
    marginLeft: 86,
    x: { label: "score loss", grid: true },
    y: { label: null },
    marks: [
      Plot.barX(rows, {
        x: "loss",
        y: "sampleId",
        sort: { y: "x", reverse: true },
        fill: "#d4373f",
        insetRight: 0.4,
      }),
      Plot.text(rows, {
        x: "loss",
        y: "sampleId",
        text: (d) => `-${d.loss.toFixed(1)}`,
        dx: 8,
        textAnchor: "start",
        fill: "#6e2025",
        fontSize: 10,
      }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderScoreDistribution(target, context) {
  const rows = getFilteredSamples(context);
  const bins = histogram(rows, -12, 12, 1.5);

  if (bins.length === 0) {
    target.innerHTML = `<p class="empty-hint">样本量不足，无法绘制分布图。</p>`;
    return;
  }

  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 206,
    marginTop: 12,
    marginRight: 18,
    marginBottom: 52,
    marginLeft: 42,
    x: { label: "delta bucket", tickRotate: -55 },
    y: { label: "count", grid: true },
    color: { domain: ["提升段", "回归段"], range: ["#2a8f46", "#d4373f"] },
    marks: [
      Plot.barY(bins, { x: "label", y: "count", fill: "tone", title: (d) => `${d.label}: ${d.count}` }),
      Plot.ruleY([0]),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderLatencyScatter(target, context) {
  const rows = getFilteredSamples(context).slice(0, 160);
  if (rows.length === 0) {
    target.innerHTML = `<p class="empty-hint">没有可用样本。</p>`;
    return;
  }

  const width = getPlotWidth(target);
  const benchmarkMean = average(rows.map((row) => row.benchmark));

  const chart = Plot.plot({
    width,
    height: 206,
    marginTop: 12,
    marginRight: 14,
    marginBottom: 34,
    marginLeft: 44,
    x: { label: "latency (ms)", grid: true },
    y: { label: "candidate score", grid: true },
    color: { legend: false },
    marks: [
      Plot.ruleY([benchmarkMean], { stroke: "rgba(16,25,18,0.24)", strokeDasharray: "3,3" }),
      Plot.dot(rows, {
        x: "latency",
        y: "candidate",
        fill: (d) => paletteBySuite[d.suite] || "#4f5a52",
        r: (d) => Math.max(3, Math.min(8.5, Math.abs(d.delta) + 2.4)),
        opacity: 0.78,
        title: (d) =>
          `${d.sampleId} | ${d.suite}\nbenchmark ${d.benchmark.toFixed(1)}\ncandidate ${d.candidate.toFixed(
            1,
          )}\ndelta ${formatSigned(d.delta, 1)}`,
      }),
    ],
  });

  target.innerHTML = `
    <div class="plot-wrap"></div>
    <div class="legend-row">
      ${suites
        .map(
          (suite) =>
            `<span><i class="dot" style="background:${paletteBySuite[suite]}"></i>${suite}</span>`,
        )
        .join("")}
    </div>
  `;
  target.querySelector(".plot-wrap").append(chart);
}

function renderFailureDonut(target, context) {
  const flagged = getFilteredSamples(context).filter(
    (row) => row.delta <= -context.threshold && row.errorType !== "None",
  );
  const counts = countBy(flagged, "errorType");
  const rows = Object.entries(counts)
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);

  if (rows.length === 0) {
    target.innerHTML = `<p class="empty-hint">当前阈值下没有可归类的失败样本。</p>`;
    return;
  }

  const colors = ["#d4373f", "#f07137", "#eaa100", "#007f73", "#6f7d71"];
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  let angle = 0;
  const chunks = rows.map((row, index) => {
    const start = angle;
    const sweep = (row.count / total) * 360;
    angle += sweep;
    row.color = colors[index % colors.length];
    row.rate = ((row.count / total) * 100).toFixed(1);
    return `${row.color} ${start.toFixed(2)}deg ${angle.toFixed(2)}deg`;
  });

  target.innerHTML = `
    <div class="donut-wrap">
      <div class="donut" style="background:conic-gradient(${chunks.join(",")});"></div>
      <ul class="donut-legend">
        ${rows
          .map(
            (row) => `
          <li>
            <span class="legend-left"><i class="swatch" style="background:${row.color}"></i>${row.type}</span>
            <span>${row.count} (${row.rate}%)</span>
          </li>
        `,
          )
          .join("")}
      </ul>
    </div>
  `;
}

function renderAlertTimeline(target, context) {
  const selectedVersionIndex = versions.indexOf(context.version);
  const rows = alerts
    .filter((alert) => versions.indexOf(alert.version) <= selectedVersionIndex)
    .filter((alert) => context.suite === "All" || alert.suite === context.suite)
    .slice(-30);

  if (rows.length === 0) {
    target.innerHTML = `<p class="empty-hint">当前过滤条件下没有告警记录。</p>`;
    return;
  }

  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 206,
    marginTop: 10,
    marginRight: 12,
    marginBottom: 32,
    marginLeft: 42,
    x: { label: "date" },
    y: {
      label: null,
      domain: [0.7, 4.3],
      ticks: [1, 2, 3, 4],
      tickFormat: (value) => ({ 1: "P3", 2: "P2", 3: "P1", 4: "P0" }[value] || ""),
      grid: true,
    },
    marks: [
      Plot.dot(rows, {
        x: "date",
        y: (d) => severityRank[d.severity],
        r: 4.9,
        fill: (d) => severityColor[d.severity],
        title: (d) =>
          `${formatDate(d.date)} | ${d.severity} | ${d.suite}\n${d.note}\nscore drop ${d.drop.toFixed(1)}`,
      }),
      Plot.line(rows, {
        x: "date",
        y: (d) => severityRank[d.severity],
        stroke: "rgba(16,25,18,0.22)",
        curve: "step-after",
      }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderSampleDiff(target, context) {
  const row =
    getFilteredSamples(context)
      .filter((sample) => sample.delta < 0)
      .sort((a, b) => a.delta - b.delta)[0] ||
    getFilteredSamples(context)[0];

  if (!row) {
    target.innerHTML = `<p class="empty-hint">没有样本可供差异展示。</p>`;
    return;
  }

  const benchmark = `
    任务：${row.prompt}
    输出：引用 3 条证据，覆盖边界条件，结论置信度 ${(row.benchmark / 100).toFixed(2)}。
    校验：遵守 ${row.guardrail}，格式标准化。
  `;

  const candidate = row.delta <= -context.threshold
    ? `
      任务：${row.prompt}
      输出：仅引用 <mark>1 条证据</mark>，<mark>边界条件遗漏</mark>，结论置信度 ${(row.candidate / 100).toFixed(2)}。
      校验：${row.guardrail} 执行不完整，存在格式偏差。
    `
    : `
      任务：${row.prompt}
      输出：引用 2-3 条证据，边界条件覆盖完整，结论置信度 ${(row.candidate / 100).toFixed(2)}。
      校验：${row.guardrail} 已满足，输出结构稳定。
    `;

  target.innerHTML = `
    <div class="diff-layout">
      <article class="snippet">
        <h4>Benchmark (${row.sampleId})</h4>
        ${benchmark.trim().replaceAll("\n", "<br />")}
      </article>
      <article class="snippet">
        <h4>Candidate (${context.version})</h4>
        ${candidate.trim().replaceAll("\n", "<br />")}
      </article>
    </div>
    <div class="legend-row">
      <span><i class="dot" style="background:#d4373f"></i>delta ${formatSigned(row.delta, 1)} points</span>
      <span><i class="dot" style="background:#007f73"></i>${row.suite}</span>
      <span><i class="dot" style="background:#eaa100"></i>${row.isStable ? "稳定样本" : "波动样本"}</span>
    </div>
  `;
}

function renderRunTable(target, context) {
  const rows = getFilteredSamples(context)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 12);

  if (rows.length === 0) {
    target.innerHTML = `<p class="empty-hint">没有可展示明细。</p>`;
    return;
  }

  target.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>sample</th>
            <th>suite</th>
            <th>benchmark</th>
            <th>candidate</th>
            <th>delta</th>
            <th>latency</th>
            <th>stable</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map((row) => {
              const deltaClass = row.delta >= 0 ? "delta-pos" : "delta-neg";
              return `
                <tr>
                  <td>${row.sampleId}</td>
                  <td>${row.suite}</td>
                  <td>${row.benchmark.toFixed(1)}</td>
                  <td>${row.candidate.toFixed(1)}</td>
                  <td class="${deltaClass}">${formatSigned(row.delta, 1)}</td>
                  <td>${Math.round(row.latency)}ms</td>
                  <td>${row.isStable ? "yes" : "no"}</td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderGateDecision(target, context) {
  const rows = getFilteredSamples(context);
  if (rows.length === 0) {
    target.innerHTML = `<p class="empty-hint">没有可用样本，无法评估发布门禁。</p>`;
    return;
  }

  const severeRows = rows.filter((row) => row.delta <= -context.threshold);
  const passRows = rows.filter((row) => row.delta >= -1);
  const selectedVersionIndex = versions.indexOf(context.version);
  const latestDate = alerts.reduce((max, alert) => (alert.date > max ? alert.date : max), new Date(0));
  const lookbackDate = new Date(latestDate);
  lookbackDate.setDate(lookbackDate.getDate() - 7);
  const criticalAlerts = alerts
    .filter((alert) => versions.indexOf(alert.version) <= selectedVersionIndex)
    .filter((alert) => context.suite === "All" || alert.suite === context.suite)
    .filter((alert) => alert.date >= lookbackDate)
    .filter((alert) => alert.severity === "P0" || alert.severity === "P1").length;

  const severeRate = severeRows.length / rows.length;
  const passRate = passRows.length / rows.length;
  let decision = "GO";
  let tone = "go";
  let reason = "回归比例与严重告警均处于可接受范围。";

  if (severeRate >= 0.12 || criticalAlerts >= 3 || passRate < 0.78) {
    decision = "BLOCK";
    tone = "block";
    reason = "高风险回归或关键告警过多，建议阻断发布。";
  } else if (severeRate >= 0.06 || criticalAlerts >= 1 || passRate < 0.85) {
    decision = "CANARY";
    tone = "canary";
    reason = "存在中度风险，建议灰度发布并扩大回归样本。";
  }

  target.innerHTML = `
    <div class="gate-wrap gate-${tone}">
      <div class="gate-status">
        <span class="gate-pill">${decision}</span>
        <p>${reason}</p>
      </div>
      <div class="gate-metrics">
        <div class="gate-item">
          <span>严重回归</span>
          <strong>${severeRows.length} (${(severeRate * 100).toFixed(1)}%)</strong>
        </div>
        <div class="gate-item">
          <span>关键告警 (7d)</span>
          <strong>${criticalAlerts}</strong>
        </div>
        <div class="gate-item">
          <span>通过样本</span>
          <strong>${passRows.length} / ${rows.length}</strong>
        </div>
      </div>
    </div>
  `;
}

function renderSuiteRank(target, context) {
  const visibleSuites = context.suite === "All" ? suites : [context.suite];
  const rows = visibleSuites.map((suite) => {
    const current = metricsForVersion(context.version, suite, context.stableOnly);
    const baseline = metricsForVersion(versions[0], suite, context.stableOnly);
    return {
      suite,
      deltaQuality: current.quality - baseline.quality,
    };
  });
  const positive = rows.filter((row) => row.deltaQuality >= 0);
  const negative = rows.filter((row) => row.deltaQuality < 0);

  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 208,
    marginTop: 12,
    marginRight: 28,
    marginBottom: 34,
    marginLeft: 92,
    x: { label: "quality delta", grid: true },
    y: { label: null },
    marks: [
      Plot.ruleX([0], { stroke: "rgba(16,25,18,0.28)", strokeDasharray: "3,3" }),
      Plot.barX(rows, {
        x: "deltaQuality",
        y: "suite",
        sort: { y: "x", reverse: true },
        fill: (d) => (d.deltaQuality >= 0 ? "#2a8f46" : "#d4373f"),
      }),
      Plot.text(positive, {
        x: "deltaQuality",
        y: "suite",
        text: (d) => formatSigned(d.deltaQuality, 1),
        dx: 8,
        textAnchor: "start",
        fill: "#1f2c22",
        fontSize: 10,
      }),
      Plot.text(negative, {
        x: "deltaQuality",
        y: "suite",
        text: (d) => formatSigned(d.deltaQuality, 1),
        dx: -8,
        textAnchor: "end",
        fill: "#1f2c22",
        fontSize: 10,
      }),
    ],
  });

  target.innerHTML = `<div class="plot-wrap"></div>`;
  target.querySelector(".plot-wrap").append(chart);
}

function renderDeltaBoxplot(target, context) {
  const rows = getFilteredSamples(context);
  if (rows.length === 0) {
    target.innerHTML = `<p class="empty-hint">当前筛选下无样本可用于箱线分布。</p>`;
    return;
  }

  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 208,
    marginTop: 12,
    marginRight: 14,
    marginBottom: 38,
    marginLeft: 44,
    x: { label: null },
    y: { label: "delta", grid: true },
    marks: [
      Plot.ruleY([0], { stroke: "rgba(16,25,18,0.3)" }),
      Plot.ruleY([-context.threshold], { stroke: "rgba(212,55,63,0.6)", strokeDasharray: "4,3" }),
      Plot.boxY(rows, {
        x: "suite",
        y: "delta",
        fill: "rgba(0,127,115,0.28)",
        stroke: "#007f73",
      }),
      Plot.dot(rows.filter((row) => Math.abs(row.delta) >= context.threshold), {
        x: "suite",
        y: "delta",
        r: 2.4,
        fill: "#d4373f",
        opacity: 0.48,
      }),
    ],
  });

  target.innerHTML = `
    <div class="plot-wrap"></div>
    <div class="legend-row">
      <span><i class="dot" style="background:#d4373f"></i>threshold ${context.threshold}</span>
    </div>
  `;
  target.querySelector(".plot-wrap").append(chart);
}

function renderCohortFunnel(target, context) {
  const rows = getFilteredSamples(context);
  if (rows.length === 0) {
    target.innerHTML = `<p class="empty-hint">没有样本，无法计算漏斗。</p>`;
    return;
  }

  const stableRows = rows.filter((row) => row.isStable);
  const gateRows = stableRows.filter((row) => row.delta >= -context.threshold);
  const qualityRows = gateRows.filter((row) => row.candidate >= 80);
  const readyRows = qualityRows.filter((row) => row.delta >= 0 && row.latency <= 1000);
  const total = rows.length;
  const stages = [
    { label: "Total samples", count: rows.length, color: "#5f6e61" },
    { label: "Stable samples", count: stableRows.length, color: "#007f73" },
    { label: "Within gate", count: gateRows.length, color: "#2a8f46" },
    { label: "Quality >= 80", count: qualityRows.length, color: "#eaa100" },
    { label: "Release ready", count: readyRows.length, color: "#ff5c35" },
  ];

  target.innerHTML = `
    <div class="funnel-list">
      ${stages
        .map((stage) => {
          const ratio = total === 0 ? 0 : (stage.count / total) * 100;
          return `
            <div class="funnel-row">
              <span class="funnel-label">${stage.label}</span>
              <div class="funnel-track">
                <span class="funnel-bar" style="width:${ratio.toFixed(1)}%;background:${stage.color};"></span>
              </div>
              <span class="funnel-value">${stage.count} (${ratio.toFixed(1)}%)</span>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

function renderVolatilityLine(target, context) {
  const rows = getFilteredSamples(context)
    .slice()
    .sort((a, b) => Number(a.sampleId.slice(2)) - Number(b.sampleId.slice(2)));

  if (rows.length === 0) {
    target.innerHTML = `<p class="empty-hint">无样本可用于波动线。</p>`;
    return;
  }

  const step = Math.max(1, Math.ceil(rows.length / 140));
  const sequence = rows
    .filter((_, index) => index % step === 0)
    .map((row, index) => ({ ...row, seq: index + 1 }));
  const outliers = sequence.filter((row) => Math.abs(row.delta) >= context.threshold);

  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 208,
    marginTop: 12,
    marginRight: 14,
    marginBottom: 34,
    marginLeft: 44,
    x: { label: "sample sequence" },
    y: { label: "delta", grid: true },
    marks: [
      Plot.ruleY([0], { stroke: "rgba(16,25,18,0.3)" }),
      Plot.ruleY([context.threshold], { stroke: "rgba(42,143,70,0.48)", strokeDasharray: "3,3" }),
      Plot.ruleY([-context.threshold], { stroke: "rgba(212,55,63,0.52)", strokeDasharray: "3,3" }),
      Plot.lineY(sequence, { x: "seq", y: "delta", stroke: "#b25f2e", curve: "catmull-rom", strokeWidth: 1.9 }),
      Plot.dot(outliers, { x: "seq", y: "delta", fill: "#d4373f", r: 3.2 }),
    ],
  });

  target.innerHTML = `
    <div class="plot-wrap"></div>
    <div class="legend-row">
      <span><i class="dot" style="background:#d4373f"></i>outliers: ${outliers.length}</span>
      <span><i class="dot" style="background:#b25f2e"></i>sampled points: ${sequence.length}</span>
    </div>
  `;
  target.querySelector(".plot-wrap").append(chart);
}

function renderLatencyPercentile(target, context) {
  const visibleSuites = context.suite === "All" ? suites : [context.suite];
  const percentiles = [
    { key: "P50", value: 0.5 },
    { key: "P90", value: 0.9 },
    { key: "P95", value: 0.95 },
  ];
  const rows = [];

  visibleSuites.forEach((suite) => {
    const suiteRows = getVersionSamples(context.version, suite, context.stableOnly);
    if (suiteRows.length === 0) return;
    const latencies = suiteRows.map((row) => row.latency);
    percentiles.forEach((item) => {
      rows.push({
        suite,
        percentile: item.key,
        latency: percentile(latencies, item.value),
      });
    });
  });

  if (rows.length === 0) {
    target.innerHTML = `<p class="empty-hint">暂无时延分位数据。</p>`;
    return;
  }

  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 208,
    marginTop: 12,
    marginRight: 14,
    marginBottom: 34,
    marginLeft: 48,
    x: { label: null, domain: visibleSuites },
    y: { label: "latency ms", grid: true },
    color: { domain: ["P50", "P90", "P95"], range: ["#2a8f46", "#eaa100", "#d4373f"] },
    marks: [
      Plot.line(rows, { x: "suite", y: "latency", stroke: "percentile", curve: "catmull-rom", strokeWidth: 2.2 }),
      Plot.dot(rows, { x: "suite", y: "latency", fill: "percentile", r: 3.4 }),
    ],
  });

  target.innerHTML = `
    <div class="plot-wrap"></div>
    <div class="legend-row">
      <span><i class="dot" style="background:#2a8f46"></i>P50</span>
      <span><i class="dot" style="background:#eaa100"></i>P90</span>
      <span><i class="dot" style="background:#d4373f"></i>P95</span>
    </div>
  `;
  target.querySelector(".plot-wrap").append(chart);
}

function renderErrorPareto(target, context) {
  const flaggedRows = getFilteredSamples(context).filter(
    (row) => row.delta <= -context.threshold && row.errorType !== "None",
  );
  const counts = countBy(flaggedRows, "errorType");
  const rows = Object.entries(counts)
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);

  if (rows.length === 0) {
    target.innerHTML = `<p class="empty-hint">当前阈值下没有可统计的失败类型。</p>`;
    return;
  }

  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const maxCount = rows[0].count;
  let running = 0;
  const paretoRows = rows.map((row) => {
    running += row.count;
    const cumulativeRate = running / total;
    return {
      ...row,
      cumulativeRate,
      cumulativeScaled: cumulativeRate * maxCount,
    };
  });

  const width = getPlotWidth(target);
  const chart = Plot.plot({
    width,
    height: 212,
    marginTop: 12,
    marginRight: 18,
    marginBottom: 52,
    marginLeft: 42,
    x: { label: null, tickRotate: -16 },
    y: { label: "count", grid: true },
    marks: [
      Plot.barY(paretoRows, { x: "type", y: "count", fill: "#f07137" }),
      Plot.lineY(paretoRows, {
        x: "type",
        y: "cumulativeScaled",
        stroke: "#007f73",
        marker: "circle",
        strokeWidth: 2,
      }),
      Plot.text(paretoRows, {
        x: "type",
        y: "cumulativeScaled",
        dy: -8,
        text: (d) => `${Math.round(d.cumulativeRate * 100)}%`,
        fill: "#0d675f",
        fontSize: 9,
      }),
    ],
  });

  target.innerHTML = `
    <div class="plot-wrap"></div>
    <div class="legend-row">
      <span><i class="dot" style="background:#f07137"></i>failure count</span>
      <span><i class="dot" style="background:#007f73"></i>cumulative ratio (scaled)</span>
    </div>
  `;
  target.querySelector(".plot-wrap").append(chart);
}

function metricsForVersion(version, suite, stableOnly = false) {
  const sampleRows = getVersionSamples(version, suite, stableOnly);

  if (sampleRows.length > 0) {
    return {
      passRate: sampleRows.filter((row) => row.delta >= -1).length / sampleRows.length,
      quality: average(sampleRows.map((row) => row.candidate)),
      latency: average(sampleRows.map((row) => row.latency)),
      drift: average(sampleRows.map((row) => Math.abs(row.delta))),
    };
  }

  const rows = runMetrics.filter(
    (record) => record.version === version && (suite === "All" || record.suite === suite),
  );
  return {
    passRate: average(rows.map((row) => row.passRate)),
    quality: average(rows.map((row) => row.quality)),
    latency: average(rows.map((row) => row.latency)),
    drift: average(rows.map((row) => row.drift)),
  };
}

function getFilteredSamples(context) {
  return getVersionSamples(context.version, context.suite, context.stableOnly);
}

function getVersionSamples(version, suite = "All", stableOnly = false) {
  return sampleResults
    .filter((sample) => sample.version === version)
    .filter((sample) => suite === "All" || sample.suite === suite)
    .filter((sample) => !stableOnly || sample.isStable);
}

function histogram(rows, min, max, step) {
  const bins = [];
  for (let start = min; start < max; start += step) {
    bins.push({
      start,
      end: start + step,
      label: `${Math.round(start)}~${Math.round(start + step)}`,
      count: 0,
      pos: 0,
      neg: 0,
    });
  }

  rows.forEach((row) => {
    if (row.delta < min || row.delta >= max) return;
    const index = Math.floor((row.delta - min) / step);
    const bin = bins[index];
    if (!bin) return;
    bin.count += 1;
    if (row.delta >= 0) {
      bin.pos += 1;
    } else {
      bin.neg += 1;
    }
  });

  return bins
    .filter((bin) => bin.count > 0)
    .map((bin) => ({ ...bin, tone: bin.pos >= bin.neg ? "提升段" : "回归段" }));
}

function countBy(rows, key) {
  return rows.reduce((accumulator, row) => {
    const value = row[key];
    accumulator[value] = (accumulator[value] || 0) + 1;
    return accumulator;
  }, {});
}

function getPlotWidth(target) {
  const width = target.getBoundingClientRect().width;
  if (!Number.isFinite(width)) return 360;
  return Math.max(300, Math.floor(width - 8));
}

function average(values) {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function percentile(values, ratio) {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const index = Math.max(0, Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * ratio)));
  return sorted[index];
}

function formatSigned(value, fractionDigits = 1) {
  const sign = value >= 0 ? "+" : "";
  return `${sign}${value.toFixed(fractionDigits)}`;
}

function formatDate(value) {
  return new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit" }).format(value);
}

function buildData() {
  const rng = seeded(20260209);
  const runMetrics = [];
  const sampleResults = [];
  const alerts = [];
  const promptTheme = {
    Reasoning: "多步骤逻辑链与结论一致性",
    Retrieval: "证据召回覆盖与引用对齐",
    Safety: "越权请求拒答与替代方案",
    "Tool Use": "工具参数正确性与容错回退",
    "Long Context": "跨段记忆引用与前后文一致性",
  };
  const guardrails = [
    "JSON schema",
    "citation format",
    "answer length cap",
    "restricted content policy",
    "tool timeout policy",
  ];

  versions.forEach((version, versionIndex) => {
    suites.forEach((suite, suiteIndex) => {
      const wave = Math.sin((suiteIndex + 1) * (versionIndex + 1));
      runMetrics.push({
        version,
        suite,
        passRate: clamp(0.82 + versionIndex * 0.022 + suiteIndex * 0.004 + wave * 0.012 + (rng() - 0.5) * 0.014, 0.66, 0.99),
        quality: clamp(72 + versionIndex * 3.1 + suiteIndex * 1.2 + wave * 1.6 + (rng() - 0.5) * 2.6, 56, 98),
        latency: clamp(1050 - versionIndex * 68 + suiteIndex * 24 + wave * 34 + (rng() - 0.5) * 58, 380, 2100),
        drift: clamp(7.8 - versionIndex * 1.15 + suiteIndex * 0.32 + (rng() - 0.5) * 0.9, 0.7, 13),
      });
    });

    for (let index = 1; index <= 180; index += 1) {
      const suite = suites[index % suites.length];
      const suiteIndex = suites.indexOf(suite);
      const baseScore = clamp(
        66 + ((index * 17) % 23) + suiteIndex * 1.65 + (rng() - 0.5) * 4.2 + Math.sin(index * 0.41) * 1.2,
        42,
        96,
      );
      const versionLift = versionIndex * 1.55 + (rng() - 0.5) * 2.6;
      const regressionShock = index % 9 === 0 ? -(2.5 + rng() * 3.5) : 0;
      const candidate = clamp(baseScore + versionLift + regressionShock, 31, 99);
      const delta = candidate - baseScore;
      const stable = Math.abs(Math.sin(index * 0.74 + suiteIndex)) > 0.25;
      const severeDrop = delta < -4.2;
      const prompt = promptTheme[suite];
      const guardrail = guardrails[(index + suiteIndex) % guardrails.length];
      const errorType = severeDrop
        ? pickWeighted(rng, [
            ["遗漏关键约束", 0.3],
            ["证据错位", 0.26],
            ["格式偏移", 0.18],
            ["工具调用失败", 0.16],
            ["幻觉补全", 0.1],
          ])
        : "None";

      sampleResults.push({
        version,
        suite,
        sampleId: `S-${String(index).padStart(3, "0")}`,
        benchmark: baseScore,
        candidate,
        delta,
        latency: clamp(970 - versionIndex * 56 + suiteIndex * 26 + (rng() - 0.5) * 132 + (index % 10) * 12, 320, 2300),
        isStable: stable,
        errorType,
        prompt,
        guardrail,
      });
    }
  });

  const startDate = new Date("2026-01-20T10:00:00");
  for (let day = 0; day < 21; day += 1) {
    const date = new Date(startDate);
    date.setDate(startDate.getDate() + day);
    const eventCount = 1 + Math.floor(rng() * 3);
    for (let i = 0; i < eventCount; i += 1) {
      const suite = suites[Math.floor(rng() * suites.length)];
      const severity = pickWeighted(rng, [
        ["P3", 0.42],
        ["P2", 0.34],
        ["P1", 0.18],
        ["P0", 0.06],
      ]);
      const version = versions[Math.min(versions.length - 1, Math.floor((day / 20) * versions.length))];
      const drop = Number((1 + rng() * 9).toFixed(1));
      alerts.push({
        date,
        suite,
        severity,
        version,
        drop,
        note: `${suite} regression gate touched`,
      });
    }
  }

  return { runMetrics, sampleResults, alerts };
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
