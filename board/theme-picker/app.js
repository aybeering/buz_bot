const themes = [
  {
    id: "linear-core",
    name: "Linear Core",
    tone: "balanced",
    note: "最接近截图：黑底、冷灰边线、低饱和信息色。",
    vars: {
      "--bg": "#090b10",
      "--bg-2": "#06070a",
      "--panel": "#101317",
      "--panel-2": "#0d1015",
      "--line": "rgba(255,255,255,0.12)",
      "--line-strong": "rgba(255,255,255,0.24)",
      "--text": "#f3f4f6",
      "--muted": "#9ca3af",
      "--accent": "#d8dee9",
      "--accent-2": "#bec7d5",
      "--accent-3": "#7f8ca3",
      "--good": "#a9c8b4",
      "--warn": "#cab694",
      "--danger": "#c69aa0",
    },
  },
  {
    id: "graphite",
    name: "Graphite",
    tone: "neutral",
    note: "更中性的黑灰体系，适合高密度表格。",
    vars: {
      "--bg": "#0a0a0b",
      "--bg-2": "#060607",
      "--panel": "#121214",
      "--panel-2": "#0e0f11",
      "--line": "rgba(255,255,255,0.11)",
      "--line-strong": "rgba(255,255,255,0.22)",
      "--text": "#f5f5f6",
      "--muted": "#a0a2a8",
      "--accent": "#d6d8de",
      "--accent-2": "#c3c7d1",
      "--accent-3": "#8d95a6",
      "--good": "#abc0b1",
      "--warn": "#c7b391",
      "--danger": "#c29ba3",
    },
  },
  {
    id: "slate-blue",
    name: "Slate Blue",
    tone: "cool",
    note: "轻微蓝灰倾向，但不发光，适合工程数据看板。",
    vars: {
      "--bg": "#080b11",
      "--bg-2": "#05070b",
      "--panel": "#10151d",
      "--panel-2": "#0c1119",
      "--line": "rgba(235,240,255,0.13)",
      "--line-strong": "rgba(235,240,255,0.24)",
      "--text": "#f1f4f9",
      "--muted": "#9ca7bc",
      "--accent": "#d4dceb",
      "--accent-2": "#b9c6dd",
      "--accent-3": "#7d8da8",
      "--good": "#a8c7b8",
      "--warn": "#cab898",
      "--danger": "#c29da8",
    },
  },
  {
    id: "mono-contrast",
    name: "Mono Contrast",
    tone: "high-contrast",
    note: "更硬朗的黑白对比，适合投屏或演示。",
    vars: {
      "--bg": "#080808",
      "--bg-2": "#030303",
      "--panel": "#111111",
      "--panel-2": "#0b0b0b",
      "--line": "rgba(255,255,255,0.16)",
      "--line-strong": "rgba(255,255,255,0.32)",
      "--text": "#ffffff",
      "--muted": "#a8a8ad",
      "--accent": "#ededed",
      "--accent-2": "#d2d5da",
      "--accent-3": "#8a8f99",
      "--good": "#b9cdbf",
      "--warn": "#d2bf9e",
      "--danger": "#cfa7ae",
    },
  },
  {
    id: "ash-olive",
    name: "Ash Olive",
    tone: "warm-tech",
    note: "带一点灰橄榄气质，夜间阅读更柔和。",
    vars: {
      "--bg": "#0a0b09",
      "--bg-2": "#060705",
      "--panel": "#121410",
      "--panel-2": "#0f110d",
      "--line": "rgba(244,244,235,0.12)",
      "--line-strong": "rgba(244,244,235,0.25)",
      "--text": "#f4f4ef",
      "--muted": "#a8ab9d",
      "--accent": "#dddccf",
      "--accent-2": "#c7cab9",
      "--accent-3": "#8e9487",
      "--good": "#b5c8b0",
      "--warn": "#cdbb9f",
      "--danger": "#c7a3a6",
    },
  },
];

const themeList = document.querySelector("#themeList");
const themeCount = document.querySelector("#themeCount");
const tokenCode = document.querySelector("#tokenCode");
const copyStatus = document.querySelector("#copyStatus");
const copyCssBtn = document.querySelector("#copyCssBtn");
const copyJsonBtn = document.querySelector("#copyJsonBtn");
const contrastRange = document.querySelector("#contrastRange");
const contrastValue = document.querySelector("#contrastValue");
const surfaceRange = document.querySelector("#surfaceRange");
const surfaceValue = document.querySelector("#surfaceValue");

let activeThemeId = themes[0].id;

renderThemeList();
applyTheme(activeThemeId);
applyTuning();
themeCount.textContent = `${themes.length} themes`;

copyCssBtn.addEventListener("click", async () => {
  const theme = getActiveTheme();
  const css = toCssVariables(theme.vars);
  const ok = await copyText(css);
  setCopyStatus(ok ? "CSS 变量已复制。" : "复制失败，请手动复制。");
});

copyJsonBtn.addEventListener("click", async () => {
  const theme = getActiveTheme();
  const json = JSON.stringify(theme.vars, null, 2);
  const ok = await copyText(json);
  setCopyStatus(ok ? "JSON tokens 已复制。" : "复制失败，请手动复制。");
});

contrastRange.addEventListener("input", () => {
  applyTuning();
});

surfaceRange.addEventListener("input", () => {
  applyTuning();
});

function renderThemeList() {
  themeList.innerHTML = themes
    .map((theme) => {
      const swatches = [
        theme.vars["--panel"],
        theme.vars["--text"],
        theme.vars["--accent-2"],
        theme.vars["--danger"],
      ];
      return `
        <button class="theme-card" type="button" data-id="${theme.id}">
          <div class="theme-title-row">
            <span class="theme-name">${theme.name}</span>
            <span class="theme-tone">${theme.tone}</span>
          </div>
          <p class="theme-note">${theme.note}</p>
          <div class="swatches">
            ${swatches.map((color) => `<span class="swatch" style="background:${color}"></span>`).join("")}
          </div>
        </button>
      `;
    })
    .join("");

  themeList.querySelectorAll(".theme-card").forEach((card) => {
    card.addEventListener("click", () => {
      const id = card.dataset.id;
      if (!id || id === activeThemeId) return;
      applyTheme(id);
    });
  });
}

function applyTheme(themeId) {
  const theme = themes.find((item) => item.id === themeId);
  if (!theme) return;

  activeThemeId = themeId;
  Object.entries(theme.vars).forEach(([name, value]) => {
    document.documentElement.style.setProperty(name, value);
  });

  themeList.querySelectorAll(".theme-card").forEach((card) => {
    card.classList.toggle("active", card.dataset.id === themeId);
  });

  tokenCode.textContent = toCssVariables(theme.vars);
  setCopyStatus(`当前主题：${theme.name}`);
}

function applyTuning() {
  const contrast = Number(contrastRange.value) / 100;
  const surface = Number(surfaceRange.value) / 100;
  contrastValue.textContent = `${Math.round(contrast * 100)}%`;
  surfaceValue.textContent = `${Math.round(surface * 100)}%`;
  document.documentElement.style.setProperty("--contrast-level", contrast.toFixed(2));
  document.documentElement.style.setProperty("--surface-level", surface.toFixed(2));
}

function getActiveTheme() {
  return themes.find((theme) => theme.id === activeThemeId) || themes[0];
}

function toCssVariables(vars) {
  const entries = Object.entries(vars)
    .map(([name, value]) => `  ${name}: ${value};`)
    .join("\n");
  return `:root {\n${entries}\n}`;
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return fallbackCopy(text);
    }
  }
  return fallbackCopy(text);
}

function fallbackCopy(text) {
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

function setCopyStatus(message) {
  copyStatus.textContent = message;
}
