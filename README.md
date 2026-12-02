# DropDesk

> **Telegram 自动化分发、自定义 Bot 菜单与 Mini App 商业交互解决方案**

DropDesk 是一套面向 Telegram 电商、数字权益分发与独立开发者的轻量交互系统。结合 Telegram Bot 菜单、Mini App 直连入口与独立 Web 应用托管，实现清晰的业务承接与多域名隔离，降低人工处理与重资产运维成本。

* **Bot 入口**：[https://t.me/DropDesk629bot](https://t.me/DropDesk629bot)
* **Mini App 直连**：[https://t.me/DropDesk629bot/app](https://t.me/DropDesk629bot/app)
* **Mini App 域名入口（`t.me.app` 格式）**：`https://t.me.app/DropDesk629bot/app`
* **Web App 域名**：[https://sudburycheck.ca/](https://sudburycheck.ca/)

---

## 核心亮点

* **Telegram Bot + Mini App 双端承接**：支持通过 Bot 菜单按钮与直连链接快速唤起 Mini App，提供流畅的移动端交互体验。
* **多域名隔离与独立托管**：前后端与业务域名独立隔离（如 `https://sudburycheck.ca/`），便于多项目边界清晰、稳定维护。
* **自定义 Bot 菜单挂载**：支持灵活配置 Bot 菜单行为与展示标题，按需引导用户进入核心功能与服务流程。
* **轻量资产与易扩展架构**：聚焦核心交易与交付流程，避免冗余重资产运维，方便持续迭代与功能扩展。

---

## 适用场景

* **数字商品 / 卡密 / 权益分发**：需要自动化承接用户请求、提升交付效率并减少人工客服介入的场景。
* **Telegram 轻量商业工具与服务号**：希望通过 Bot 菜单和 Mini App 打造专属品牌入口与交互闭环的运营方。
* **独立开发者与技术折腾者**：希望参考 Bot + Mini App + 独立域名隔离实践，快速搭建或二次开发自己的业务应用。

---

## 快速开始

1. 克隆仓库并安装依赖：
   ```bash
   git clone [https://github.com/bubu629/dropdesk.git](https://github.com/bubu629/dropdesk.git)
   cd dropdesk
   npm install
