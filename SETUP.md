# 跨境ERP 系统部署配置说明

## 环境要求

| 组件 | 版本要求 | 说明 |
|------|---------|------|
| Node.js | >= 18 | 推荐 v20 LTS 或 v24 |
| Yarn | 1.x (Classic) | 本项目使用 Yarn Workspaces |
| MySQL | 8.0+ | 或 MariaDB 10.5+ |
| Git | 最新版 | 用于拉取代码 |

---

## 1. 安装 Node.js

下载安装：https://nodejs.org/ (推荐 LTS 版本)

安装后验证：
```bash
node --version   # 应输出 v18.x.x 或更高
npm --version    # 应输出 10.x.x 或更高
```

安装 Yarn Classic：
```bash
npm install -g yarn
yarn --version   # 应输出 1.22.x
```

---

## 2. 安装和配置 MySQL

### 安装 MySQL 8.0+

- **Windows**: 使用 MySQL Installer 或 PHPStudy（推荐）、XAMPP
- **macOS**: `brew install mysql`
- **Linux**: `apt install mysql-server` 或 `yum install mysql-server`

### 创建数据库

启动 MySQL 后，执行：

```sql
CREATE DATABASE nocobase CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

默认用户 `root`，密码 `root`。如需修改，请同时更新 `.env` 文件。

---

## 3. 获取项目代码

```bash
git clone <项目仓库地址> erptest
cd erptest
```

---

## 4. 配置文件

复制环境变量模板并修改：

```bash
cp .env.example .env
```

关键配置项（`.env`）：

```bash
# 应用
APP_ENV=development
APP_PORT=13000                    # 前端端口
APP_KEY=your-random-key-here      # 应用密钥，可随机生成

# 数据库 (MySQL)
DB_DIALECT=mysql
DB_HOST=localhost
DB_PORT=3306
DB_DATABASE=nocobase              # 数据库名称
DB_USER=root                      # 数据库用户名
DB_PASSWORD=root                  # 数据库密码

# 管理员初始账号（首次启动时创建）
INIT_ROOT_EMAIL=admin@nocobase.com
INIT_ROOT_PASSWORD=admin123
INIT_ROOT_NICKNAME=Super Admin
```

---

## 5. 安装依赖

```bash
# 安装所有依赖（耗时约 2-5 分钟）
yarn install --ignore-engines
```

---

## 6. 初始化数据库

```bash
# 同步数据库表结构
yarn nocobase upgrade
```

---

## 7. 启动开发服务

```bash
# 一键启动（前端 + API）
yarn dev
```

启动后：
- **前端页面**: http://localhost:13000
- **API 服务**: http://localhost:13001
- **Client-v2**: http://localhost:13002/v/

### 各服务说明

| 端口 | 服务 | 说明 |
|------|------|------|
| 13000 | Rsbuild 前端开发服务器 | V1 客户端，代理 API 请求到 13001 |
| 13001 | NocoBase API 服务 | 后端接口 |
| 13002 | Rsbuild Client-v2 | V2 客户端 |

### 登录

- 邮箱: `admin@nocobase.com`
- 密码: `admin123`

---

## 8. 生产部署

```bash
# 构建前端资源
yarn build

# 启动生产服务
yarn start
```

生产模式下，NocoBase 在 `APP_PORT` 上同时提供前端页面和 API 接口。

---

## 9. 权限管理功能说明

### 数据库表

系统新增 `erp_product_actions` 表用于存储用户操作权限：

```sql
CREATE TABLE erp_product_actions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  userId INT NOT NULL,          -- 用户 ID
  username VARCHAR(255),        -- 用户名
  canEdit BOOLEAN DEFAULT FALSE, -- 编辑权限
  canDelete BOOLEAN DEFAULT FALSE, -- 删除权限
  canImport BOOLEAN DEFAULT FALSE, -- 导入 JSONL 权限
  created_at DATETIME,
  updated_at DATETIME
);
```

### 权限规则

| 操作 | root 角色 | admin 角色 | 普通用户 |
|------|-----------|------------|---------|
| 查看商品 | ✅ | ✅ | ✅ |
| 搜索 ASIN | ✅ | ✅ | ✅ |
| 导出 Excel | ✅ | ✅ | ✅ |
| 编辑商品 | ✅ | 需勾选 | 需勾选 |
| 删除商品 | ✅ | 需勾选 | 需勾选 |
| 导入 JSONL | ✅ | 需勾选 | 需勾选 |
| 权限管理 | ✅ | ✅ | ❌ |

权限管理在 Amazon 商品管理页面 → 「权限管理」标签页中设置。

---

## 10. 常见问题

### 端口被占用

```bash
# 查找占用端口的进程
netstat -ano | findstr :13000

# Windows 下强制终止
taskkill //F //PID <进程ID>
```

### 数据库连接失败

检查 MySQL 是否启动，以及 `.env` 中的数据库配置是否正确。

### 页面空白/编译错误

```bash
# 清除构建缓存后重启
rm -rf node_modules/.cache
yarn dev
```

如果问题持续，尝试重新安装依赖：
```bash
yarn install --force --ignore-engines
yarn nocobase upgrade
```

### 忘记管理员密码

通过数据库直接修改 `users` 表：
```sql
-- 密码为 admin123 的加密值
UPDATE users SET password = '$2a$10$...' WHERE email = 'admin@nocobase.com';
```

或通过系统设置的找回密码功能。

---

## 11. 迁移步骤（完整）

1. 在新电脑上安装 Node.js、Yarn、MySQL
2. 创建数据库 `nocobase`
3. 复制整个项目文件夹（包含 `node_modules` 可不复制）
4. 运行 `yarn install --ignore-engines` 安装依赖
5. 复制 `.env.example` 为 `.env`，修改数据库连接信息
6. 运行 `yarn nocobase upgrade` 初始化/同步数据库
7. 运行 `yarn dev` 启动服务
8. 访问 http://localhost:13000 登录

### 数据库迁移

如果需要迁移已有数据：

```bash
# 方法1：使用 mysqldump 导出再导入
mysqldump -u root -p nocobase > nocobase_backup.sql
# 在新电脑上
mysql -u root -p nocobase < nocobase_backup.sql

# 方法2：直接复制 MySQL 数据目录（需停止 MySQL）
```
