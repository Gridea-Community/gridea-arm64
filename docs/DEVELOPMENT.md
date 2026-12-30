# Gridea for ARM64 开发说明

桌面应用由 Electron 主进程、预加载桥和 Vue 3 界面组成。文章编辑器使用 CodeMirror 6。参阅[构建与打包](BUILD.md)、[贡献指南](../CONTRIBUTING.md)和[本地 MCP 指南](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-MCP)。

## Remote 开发说明

[使用与部署](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-Remote) · [主题适配](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-for-ARM64-主题适配指南)

## 文章分类与 SEO

沿用现有的 `POST /api/command`、浏览器授权、站点标识及文章版本校验。完成 `snapshot` 后用 `Array.isArray(snapshot.categories)` 判断当前 Mac 是否支持这组字段。空数组表示已支持、站点暂无分类。字段缺失时隐藏新控件，保留本机草稿中的新字段，并在切换站点或重新同步后重新判断。

`snapshot.categories` 是当前站点的分类名称数组，包括手动创建的空分类，包含草稿和列表中隐藏的文章，去重并排序。分类与标签互相独立。每篇文章可选择一个已有分类、输入一个新分类或留空。仅从文章推导的分类在最后一篇文章移除分类后消失。通过分类菜单单独保存的分类会保留。

`snapshot.posts[].value`、`savePost` 请求的 `value`、成功返回的 `post.value` 均使用以下字段。

| 字段 | 类型 | 缺省值 | 处理方式 |
| --- | --- | --- | --- |
| `category` | string | `""` | 单行文本，去掉首尾空白。空字符串表示未分类 |
| `seoEnabled` | boolean | `false` | 开关关闭时隐藏描述输入框，保留已输入的文字 |
| `seoDescription` | string | `""` | 直接传纯文本，Mac 生成 HTML 时转义。启用且内容非空白时使用完整描述，否则 `post.description` 沿用自动摘要 |

保存时使用原有完整文章对象，保留 `site`、`original` 和 `revision`。下面是编辑已有文章的示例。

```js
const response = await command('savePost', {
  original: post.value.fileName,
  revision: post.revision,
  value: {
    ...post.value,
    category: '旅行',
    seoEnabled: true,
    seoDescription: '香港街头的建筑与交通记录',
  },
})
```

- 以返回的 `response.post` 更新本地文章和版本。重新获取快照以刷新分类候选项
- 编辑已有文章时，省略某个新字段会保留该字段原值。要清空分类或描述请明确传 `""`。仅传 `seoEnabled: false` 可关闭描述并保留文字
- 字段类型错误、分类含换行等控制字符时返回 `invalid_article`。版本不匹配时返回 `conflict`，保留本地草稿并提示同步
- 草稿读写、离线恢复和切换站点均需保留三个字段。旧草稿缺少字段时从对应文章的最新快照补齐，避免覆盖 Mac 上已有设置
- 整站发布仍使用 `publish` 的 `mode: 'site'`，只发布已保存到 Mac 的内容。

## 分类管理

仅在快照提供 `categoryEntries` 和 `categoryRevision` 时启用独立分类管理。不要从文章列表重建完整分类表，否则可能遗漏空分类。

调用 `saveCategory` 时将 `snapshot.categoryRevision` 传入 `revision`。`input` 中的 `source`、`target`、`slug` 和 `icon` 均为字符串，`description` 可选。新建用 `create` 并将 `source` 置空，删除用 `delete` 并将 `target` 置空。改名用 `update`，传入原名称、新名称和已有的 URL、图标及描述。成功后刷新快照，发生冲突时保留未保存的修改。

## 标签管理

快照保留原有的 `tags: string[]`，新增 `tagEntries: { name: string, slug: string, used: boolean }[]`。仅在存在该数组时开放 URL 编辑，旧主程序可能忽略新增字段。分类和标签均可随时改名。只要仍有关联文章（含草稿和隐藏文章），就不能删除或修改 URL。移除最后一个引用后解除限制。网页还应保护本地草稿引用的分类和标签。

沿用 `saveTag`，将最新快照的 `tagRevision` 原样传入 `revision`。

```js
await command('saveTag', {
  operation: 'rename',
  input: { name: '开发', newName: '开发', slug: 'dev' },
  revision: snapshot.tagRevision
})
```

- `rename` 用原名称定位标签。只改 URL 可省略 `newName`，只改名称可省略 `slug`。保留旧地址时建议省略 `slug`。
- `create` 接受 `{ name, slug? }`。省略或留空地址时按站点设置生成。自定义地址只传路径段，限 1–80 位英文字母、数字、连字符和下划线，以字母或数字开头。
- 成功返回 `{}` 后重新读取快照。遇到 `conflict` 时刷新数据并保留表单，禁止自动覆盖。其他错误包括 `tag_url_locked`（已有文章引用）、`invalid_tag_slug`（地址格式错误）、`tag_conflict`（名称或地址重复）及 `invalid_tag`（标签不存在或名称无效）。

## 本地 MCP（v0.1.10）

[接入与权限指南](https://github.com/Gridea-Community/gridea-arm64/wiki/Gridea-MCP)

运行 `node scripts/test-local-mcp.cjs` 验证临时站点及 stdio。使用 `GRIDEA_TEST_MCP=1 node scripts/test-package-runtime.cjs "/path/to/Gridea for ARM64.app"` 验证 Electron 授权、配置启动及界面刷新。测试使用临时用户目录，配置复制由测试进程拦截。

## 官方主题与公告

主题源码由 gridea-arm64-themes 独立维护。首次构建、离线重建和升级锁定版本见 [BUILD.md](BUILD.md)。站点中的主题只在用户确认后更新。用 pnpm test:themes 验证归档、原有站点保护和回退。

Gridea News 从主仓库 master 根目录的 news.json 获取纯文本消息。schemaVersion 为 1，items 最多 50 项，文件不超过 128 KiB。每项包含唯一 id、YYYY-MM-DD 格式的 date、type（news、relay 或 security）、title 和 body。可选 url 仅限 https://github.com/Gridea-Community/ 下的页面。相同 id 保留已读状态，撤下公告时移除对应条目。运行 node scripts/test-gridea-news.cjs 验证格式。
