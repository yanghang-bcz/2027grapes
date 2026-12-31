# 跨年高并发部署指南（5 万+ 同时在线 0 风险）

## 1. 核心架构：对象存储 + 国内 CDN（严禁轻量服务器裸跑）
单用户首屏完整体积约 **~293 KB**（含 Goli 字体与真实教堂铜钟音频）：
- 5 万人总流量 ≈ **15 GB**（国内 CDN 成本约 ¥3–5）
- 23:58 峰值出网带宽 ≈ **1.0–2.4 Gbps**（普通 5 Mbps 轻量服务器最多抗 2 人/秒，必须套 CDN 或直接用 COS/OSS 静态托管）

**推荐部署方式**：
1. **腾讯云 EdgeOne Pages / COS 静态网站 + EdgeOne CDN**（或阿里云 OSS + ESA/CDN）
2. 绑定**已备案自有域名 + 有效 HTTPS 证书**（HTTPS 同时是微信防拦截、iOS 重力雪花传感器、屏幕常亮的必需条件）
3. 将 `npm run build` 产出的 `dist/` 目录全量上传即可（零后端进程、零数据库）

## 2. CDN 缓存规则（必须配置）
已内置 `public/_headers`（EdgeOne Pages / Cloudflare Pages 自动识别）；如果在腾讯云 CDN / 阿里云 CDN / Nginx 手动配置，请按以下 3 条规则设置：

| 路径 | 节点缓存 TTL | 浏览器 Cache-Control | 说明 |
| :--- | :--- | :--- | :--- |
| `/assets/*` | **30 天**（或 1 年） | `public, max-age=31536000, immutable` | 带内容 Hash 的 JS/CSS/字体/钟声，99.99% 命中边缘 |
| `/` 与 `/index.html` | **5 分钟** | `public, max-age=60, s-maxage=300` | 开启 Gzip + Brotli |
| `/ping.txt` | **1 秒**（保留参数缓存） | `public, max-age=0, s-maxage=1` | 客户端按整秒桶 `?_s=<epochSec>` 请求，5 万人共享 1 条边缘缓存，源站 ≤ 1 QPS |

### Nginx 兜底配置参考（如源站为 Nginx + 前置 CDN）
```nginx
location /assets/ {
    add_header Cache-Control "public, max-age=31536000, immutable";
}

location = /ping.txt {
    add_header Cache-Control "public, max-age=0, s-maxage=1";
}

location / {
    try_files $uri /index.html;
    add_header Cache-Control "public, max-age=60, s-maxage=300";
}
```

## 3. 计费与风控防自杀检查
- **关闭低流量自动停服熔断**：不要设置 `10 GB` 自动关停，改为短信告警（如 ¥50 / ¥200）+ 高封顶保护（如 500 GB）。
- **单 IP 频控别设太低**：宿舍/公司/商场 Wi-Fi 可能几百人共用同一出口 IP，单 IP 限频建议 ≥ 30 QPS 或放行静态 `/assets/*`。
- **准备备用二级域名**：同主域再绑一个备用域名指向同一份 `dist/`，防微信单链转发限流。

## 4. 上线前 5 分钟真机核验
1. 手机 **4G/5G 微信**打开正式 HTTPS 链接，检查无微信风险拦截条、打开速度 < 1 秒。
2. 查响应头确认 `/assets/*` 返回 `HIT`（命中 CDN 边缘）。
3. 关闭 iPhone 侧边静音键，点 `ENABLE SOUND` → 听真教堂铜钟声 → 歪斜手机确认重力雪花生效 → 点 `PREVIEW` 走完 12 声并长按保存海报。
4. 开启飞行模式断网再点一次 `PREVIEW`，确认全程离线 100% 可用。
