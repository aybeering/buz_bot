# Benchmark QA Board (Observable Prototype)

独立前端原型目录，仅用于组件挑选与视觉评审，不影响项目主流程。

## 结构

- `index.html`: 页面骨架
- `styles.css`: 视觉与布局
- `app.js`: Observable 状态流与图表渲染逻辑（RxJS + Observable Plot）
- `theme-picker/index.html`: 黑色 geek 配色挑选子页面
- `theme-picker/styles.css`: 配色实验室样式
- `theme-picker/app.js`: 主题切换与 token 复制逻辑
- `observable-components/index.html`: Observable 组件大全子页面
- `observable-components/styles.css`: 组件大全样式
- `observable-components/app.js`: 组件预览渲染逻辑（30 个组件）
- `final-monitor/index.html`: 最终监测面板（Mono Contrast 固定主题）
- `final-monitor/styles.css`: 最终面板样式
- `final-monitor/app.js`: 50×9 mock 数据、聚合与 6 个核心组件渲染

## 本地预览

在项目根目录执行：

```bash
cd board
python3 -m http.server 4173
```

浏览器访问 `http://localhost:4173`。
