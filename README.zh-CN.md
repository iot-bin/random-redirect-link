# 随机跳转短链控制台

简体中文 | [English](README.md)

这是一个 Next.js 短链管理控制台，同时保存配套 AWS Lambda 的可版本管理源码。
控制台支持创建、查询、编辑、启用、停用和删除跳转短链，并提供简体中文、繁体中文
和英文界面。

## 面板预览

以下截图来自本地演示环境，使用 `example.com` 示例地址，不包含生产数据。

![链接管理、搜索、状态筛选、路径排序和分页](docs/images/zh-CN/console-links.png)

[查看完整面板图集](docs/console-preview.zh-CN.md)：创建短链、详情抽屉、回收站、设置、环境配置、成员权限、审计记录、深色模式和移动端。

## 架构

```text
浏览器
  -> Next.js 控制台服务端路由
  -> 管理 HTTP API（Cognito JWT）
  -> Control Lambda（成员与环境权限校验）
  -> Admin HTTP API（IAM / SigV4）
  -> random-redirect-link-admin Lambda
  -> DynamoDB

访客打开短链
  -> Public HTTP API
  -> random-redirect-link-api Lambda
  -> DynamoDB
  -> HTTP 301 或 302 跳转
```

Next.js 转发用户访问令牌，管理服务验证环境权限后使用 IAM 签名调用 Admin API。

## 功能

- 创建随机二级域名或固定目标地址短链。
- 统一搜索路径和目标地址：默认不区分大小写的包含匹配，也可选择区分大小写的路径前缀或精确路径。
- 按链接状态筛选、按路径升降序排列，支持游标分页及一键重置条件。
- 查看、编辑、启用、停用和删除单条短链。
- 每次批量启用、停用、移入回收站或恢复最多 50 条短链。
- 设置生效和过期时间；删除后保留 7 天，可在保留期内恢复。
- 使用详情抽屉、短链复制和二维码，支持深浅主题与移动端布局。
- 默认环境和每页数量按用户保存在数据库；界面语言和主题保存在浏览器。
- 在 `zh-CN`、`zh-TW` 和 `en` 之间切换界面语言。
- 配置并切换多个相互独立的 API 环境。
- 管理成员、环境授权、站点配置和审计事件。
- 默认构建使用 Lambda Runtime 内置 AWS SDK v3 的精简包，也可生成包含固定 SDK
  版本的自包含包。

## 项目结构

```text
app/                 Next.js App Router 页面和服务端路由
lib/                 API 环境、校验、会话和 i18n 模块
lambda/control/      管理服务、授权和工作空间初始化
infrastructure/      管理栈与部署产物栈模板
config/              工作空间配置示例
lambda/admin/        Admin Lambda 源码、测试和打包脚本
lambda/api/          公共跳转 Lambda 源码、测试和打包脚本
template.yaml        短链后端 SAM 模板
docs/                英文和简体中文部署教程
public/              静态资源，包括项目 favicon
```

## 环境要求

- 与 Next.js 16 兼容的 Node.js
- 根目录 Next.js 项目使用 npm
- Lambda 子项目使用 Node.js 24 和 pnpm 11
- ZIP 打包脚本需要 PowerShell 7

## 控制台配置

控制台使用 Cognito、DynamoDB 管理中心和 IAM 后端认证。

先按 [管理中心部署](docs/control-plane.zh-CN.md) 创建独立管理栈、初始化所有者和环境配置，
再在 Vercel（本地使用 `.env.local`）设置服务端变量 `MANAGEMENT_API_URL`，值取管理栈输出。
应用从 `/public/site` 获取 Region 与 Cognito Client ID；缺少配置时拒绝登录。
可以直接从 Git 部署，无需本地 JSON 配置或上传预构建产物。

环境、站点标题和成员权限在管理中心编辑，无需重新部署前端。
默认环境和分页数量按用户保存在数据库；语言和主题继续保存在浏览器。
登录支持邮箱、密码、首次登录改密、找回密码和可选验证器 MFA。

## 本地开发

```powershell
npm install
npm run dev
```

初始化管理栈与入口配置后，打开 `http://localhost:3000`，使用受邀的 Cognito 账号登录。

常用检查命令：

```powershell
npm run lint
npx tsc --noEmit
npm test
npm run contracts:check
npm run build
```

## Lambda 源码

| 函数 | 源码目录 | Handler | 必需环境变量 |
|---|---|---|---|
| `random-redirect-link-admin` | `lambda/admin` | `index.handler` | `TABLE_NAME`、`MANAGEMENT_ROLE_ARN`；`LINKS_INDEX_NAME` 可选 |
| `random-redirect-link-api` | `lambda/api` | `index.handler` | `TABLE_NAME` |

生成推荐的精简部署包：

```powershell
pnpm --dir lambda/admin install --frozen-lockfile
pnpm --dir lambda/admin package
pnpm --dir lambda/api install --frozen-lockfile
pnpm --dir lambda/api package
```

默认包会将 `@aws-sdk/*` 保留为外部依赖，使用 Node.js 24 Lambda Runtime 自带的
AWS SDK v3。需要固定并包含 SDK 版本时，在对应 Lambda 目录执行
`package:self-contained`。

管理服务位于 `lambda/control`，安装依赖后使用 `pnpm --dir lambda/control build` 构建。
其包包含 SDK 依赖，通过 `infrastructure/control.yaml` 部署，不使用 Admin/公共函数的 ZIP 脚本。

## 部署教程

- 管理服务与工作空间初始化：[English](docs/control-plane.en.md) | [简体中文](docs/control-plane.zh-CN.md)

- 完整 AWS SAM 基础设施：[English](docs/infrastructure.en.md) |
  [简体中文](docs/infrastructure.zh-CN.md)
- Admin Lambda：[English](docs/lambda-admin-deployment.en.md) |
  [简体中文](docs/lambda-admin-deployment.zh-CN.md)
- 公共跳转 Lambda：[English](docs/lambda-api-deployment.en.md) |
  [简体中文](docs/lambda-api-deployment.zh-CN.md)

教程包括打包、最小权限 IAM、API Gateway 路由、备份、冒烟测试、日志和回滚。
生成部署包本身不会部署到 AWS。

## 安全和运维建议

- 使用独立 Cognito 账号并启用 TOTP MFA，按需分配环境权限。
- 管理调用使用 Lambda IAM 角色，无需共享密码或 Admin Token。不要提交会话令牌、
  下载的 Lambda 包或备份。
- 公共跳转 API 按设计无需认证，应配置 API Gateway 限流并监控 Lambda 错误、限流
  和执行时间。
- 公共 Lambda 的角色只授予短链表的 `dynamodb:GetItem`；Admin Lambda 只授予表和
  列表索引所需操作。
- 部署备份应放在 Git 之外，并在每次更新代码前后核对函数状态。

## 回收站与有效期

### 搜索与分页

搜索、状态和排序由后端执行，覆盖当前环境的记录，回收站使用独立视图。包含匹配为字面子串匹配，不提供错别字纠正或正则表达式。选择条件后点击“搜索”或按 Enter，结果统一显示在列表中；留空关键词保留状态条件。

列表接口新增 `q`（最多 512 字符）、`match=contains|prefix|exact`、`state=all|active|disabled|scheduled|expired|deleted|purged`、`sort=path-asc|path-desc`。原 `prefix` 参数继续兼容；游标绑定查询条件，修改条件后必须从第一页开始。

精确路径使用强一致性读取；前缀使用路径索引。包含匹配和状态筛选遍历索引页，每次请求最多读取 20 个数据库页，每页最多读取剩余所需条数，不会无界读取整表。稀疏匹配可能返回空页及继续游标，界面会提示下一页继续查找。索引读取有短暂最终一致性延迟，访问量较大时应评估专用搜索索引。排序目前仅支持路径全局升降序；不把当前页的时间排序作为全局排序。

上线时先更新 Admin Lambda，再更新 Control Lambda，最后更新控制台。旧版后端不支持新查询参数，仅更新前端不会启用搜索功能。本次无需变更表结构或回填历史记录。

支持可选 startsAt/expiresAt，使用带时区的 ISO 8601 时间；PATCH 中 null 表示清除，省略表示不修改。界面统一显示新加坡时间 UTC+8。GET/HEAD 每次实时检查删除标记、启停状态和时间，未设置有效期的记录不受时间限制。

单条及批量删除使用保留 7 天的软删除，重复删除不延长保留期。GET /links?view=trash 查看回收站；默认 view=links 排除已删除记录。PATCH /links/{path} 传 restore:true 恢复，可同时修改有效期；批量 action=restore 最多 50 条。恢复保留原启停状态，已过期时必须延长或清除过期时间。保留期截止即禁止恢复或续期；物理清理前路径仍被占用。

TTL 字段为数值型 Unix 秒 purgeAt，不能直接使用 expiresAt。正常到期后保留 7 天再进入清理范围，手动删除则从删除时起保留 7 天。TTL 异步清理，不保证准点删除。列表过滤保留分页游标，GSI 列表可能短暂延迟；直接读取使用强一致性，更新使用版本条件避免并发覆盖。

SAM 模板已启用 `purgeAt` TTL；手动管理的表需核对相同设置。恢复使用 PATCH 和批量路由。

## 参与贡献与安全报告

- 本地开发、验证命令和 Pull Request 要求请参阅
  [CONTRIBUTING.md](CONTRIBUTING.md)。
- 安全漏洞请按照 [SECURITY.md](SECURITY.md) 进行私下报告，不要在公开 Issue 中披露。

## 许可证

本项目采用 [Apache License 2.0](LICENSE)。
