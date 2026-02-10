# Google Trends Daily Collector

每日通过 SerpApi 抓取 Google Trends 热门话题，并为每个话题补充新闻，结果持续追加到单一 CSV 文件。

## 功能

- 每次运行抓取 `TOPIC_LIMIT` 条趋势话题（默认 50）
- 每个话题抓取 `NEWS_PER_TOPIC` 条新闻（默认 1）
- 输出到 `data/trends_news.csv`（不存在时自动写表头）
- 失败请求重试 3 次，指数退避 `1s/2s/4s`
- 按规则返回退出码：
  - `0`: 全部成功且话题数达到 `TOPIC_LIMIT`
  - `1`: 配置错误或趋势主请求失败
  - `2`: 部分失败，或最终话题数少于 `TOPIC_LIMIT`

## 快速开始

```bash
cd /Users/ayb/code/buz/bechmark_v2/dataset/tool/google
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

编辑仓库根目录 `/Users/ayb/code/buz/bechmark_v2/dataset/.env`，填入 `SERPAPI_API_KEY`。

手动运行：

```bash
python -m src.run_daily
```

运行后会生成：

- `data/trends_news.csv`
- `logs/run_daily.log`

## 环境变量

- `SERPAPI_API_KEY`：必填
- `TOPIC_LIMIT`：默认 `50`
- `NEWS_PER_TOPIC`：默认 `1`
- `GEO`：默认空字符串 `""`
- `HOURS`：默认 `24`
- `OUTPUT_CSV`：默认 `data/trends_news.csv`

## CLI 参数

```bash
python -m src.run_daily \
  --topic-limit 50 \
  --news-per-topic 1 \
  --geo "" \
  --hours 24 \
  --output-csv data/trends_news.csv
```

可选 `--force` 参数已预留，用于兼容未来幂等/去重策略；当前保持“单文件追加”行为。

## Cron（每天 09:00）

在项目目录下先确认虚拟环境和仓库根目录 `.env` 已配置，再加入 crontab：

```cron
0 9 * * * cd /Users/ayb/code/buz/bechmark_v2/dataset/tool/google && /usr/bin/env bash -lc 'source .venv/bin/activate && python -m src.run_daily >> logs/cron.log 2>&1'
```

## CSV 字段

- `run_date`
- `run_ts_utc`
- `topic_rank`
- `topic_query`
- `topic_search_count`
- `topic_news_token`
- `news_rank`
- `news_title`
- `news_source`
- `news_snippet`
- `news_link`
- `geo`
- `status`
- `error_code`
- `error_message`

## 测试

```bash
pytest -q
```
