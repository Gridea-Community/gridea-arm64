# Gridea for ARM64 v0.1.9 · Remote 文章分类与自定义 SEO

## 网页端接入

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

- 以返回的 `response.post` 更新本地文章和版本。刷新分类候选项时可从当前站点保存后的文章列表重新去重，或重新取得快照
- 编辑已有文章时，省略某个新字段会保留该字段原值。要清空分类或描述请明确传 `""`。仅传 `seoEnabled: false` 可关闭描述并保留文字
- 字段类型错误、分类含换行等控制字符时返回 `invalid_article`。版本不匹配时返回 `conflict`，保留本地草稿并提示同步
- 草稿读写、离线恢复和切换站点均需保留三个字段。旧草稿缺少字段时从对应文章的最新快照补齐，避免覆盖 Mac 上已有设置
- 整站发布仍使用 `publish` 的 `mode: 'site'`，只发布已保存到 Mac 的内容。分类随文章保存，无单独分类管理命令，也不使用 `tagRevision`

## 主题字段

`post.category` 是分类名称，未分类时为空字符串。主题可用 `<%= post.category %>` 显示。公开页面的 `site.categories` 仅统计已发布且未在列表中隐藏的文章。分类不改变文章 URL。v0.1.9 的四款内置主题通过 `templates/categories.ejs` 生成分类索引，索引保留页内锚点，点击分类标题或文章分类标记可访问独立分页。默认路径为 `categories/`。遇到同名文章、归档、标签或静态首页，渲染器会用 `site.categoryIndexPath` 指定可用目录（例如 `categories-2`）。主题使用站点域名和该目录构建链接，支持子路径部署。

主题自定义开关 `showPostCategory`、`showCategoryNavigation` 默认开启，`showUncategorized` 默认关闭。首页分类筛选随 `enableSearch` 启用。分类和标签即使同名也独立匹配，草稿和隐藏文章不进入分类索引及搜索。

### 原生分类详情页

四款默认主题分别使用 `templates/category.ejs` 和 `templates/categories.ejs` 生成分类详情和索引。分类详情页优先使用 `templates/category.ejs`，缺失时回退到 `templates/category/index.ejs`。`category.ejs` 不作为普通自定义页面生成。分类索引 `templates/categories.ejs` 可独立使用，仅有索引时不生成详情页。主程序保持 `site.categories` 字符串数组，另提供 `site.categoryDetails`（每项含 name、slug、link、count、icon 和可选的 description）和公开已分类文章的 `post.categoryLink`。详情模板可读取 `category`、`categoryPageUrl`、`posts`、`pagination.prev` 和 `pagination.next`，分页大小沿用每页文章数。

默认目录为 `category/<slug>/`，后续页为 `page/2/` 等。通过分类菜单或 Remote 新建分类时，留空 URL 会生成 10 位随机十六进制短地址。仅从 Markdown 识别的新分类使用可重复计算的 10 位短地址，旧索引中已有的未登记分类沿用原有的 20 位地址。重命名保留原 URL、图标和描述，有文章引用时 URL 锁定。名称或手填 URL 重复时须重新填写。已有路径占用时根目录自动避让为 `category-2` 等，请使用生成器提供的链接。自动 Sitemap 包含这些分页，手动 Sitemap 保持优先。

桌面端可从独立分类菜单或文章筛选管理分类。手动保存的名称和 slug 位于站点 config/posts.json 的 arm64Categories 字段。全站计数包括草稿和隐藏文章，操作不受搜索和其他筛选限制。重命名时不能使用已有分类名称。删除分类后文章保留。网页端继续沿用原有批量操作。

### 索引兼容约定

生成页面前提供 `site.categoriesLink` 时，分类菜单使用该索引地址，渲染器跳过主题的 `categories.ejs` 自定义页，避免覆盖原生索引。分类详情链接优先使用 `post.categoryLink`，也可从 `site.categories` 中的 `{ name, link }` 读取。使用完整 HTTP(S) 地址或含部署子路径的站点根相对地址。缺少详情地址时使用索引锚点。现有字符串数组和 Remote 协议保持不变。

自定义描述启用且非空时，`post.description` 已进行 HTML 转义，文章详情页的 `<meta name="description">` 使用该值。文章摘要、列表、Feed 和站点级描述保持原有逻辑。
