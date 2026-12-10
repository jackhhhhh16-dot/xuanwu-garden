# 玄武 · 环境控制台（网页版）

玄武 F103 开发板的温湿度/光照观测与“团团的小森林”生态舱网页。

**在线访问：** <https://jackhhhhh16-dot.github.io/xuanwu-garden/>

## 说明

- 纯静态站点（HTML/CSS/ES Modules），由 GitHub Pages 托管。
- USB 串口连接使用浏览器 Web Serial，只在插着开发板的电脑上的 Chrome/Edge 可用；其他设备可查看演示和生态舱。
- 生态舱进度默认保存在浏览器 `localStorage`；跨设备云存档需要单独的后端。
- 原 Cloudflare Workers 部署仅作海外/备用：`*.workers.dev` 在国内不可直接访问。

## 本地运行

在项目 `web/` 目录启动任意静态服务器，例如：

```powershell
python -m http.server 8765
```

然后打开 <http://localhost:8765/>。
