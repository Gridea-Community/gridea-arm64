# Gridea for ARM64 v0.1.9 · Remote 文章分类与自定义 SEO

## 网页端接入

沿用现有的 `POST /api/command`、浏览器授权、站点标识及文章版本校验。完成 `snapshot` 后用 `Array.isArray(snapshot.categories)` 判断当前 Mac 是否支持这组字段。空数组表示已支持、站点暂无分类。字段缺失时隐藏新控件，保留本机草稿中的新字段，并在切换站点或重新同步后重新判断。

`snapshot.categories` 是当前站点已使用的分类名称数组，包含草稿和列表中隐藏的文章，去重并排序。分类与标签互相独立。每篇文章可选择一个已有分类、输入一个新分类或留空。最后一篇使用某分类的文章移除该分类后，该名称也会从下次快照中消失。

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

`post.category` 是分类名称，未分类时为空字符串。主题可用 `<%= post.category %>` 显示。公开页面的 `site.categories` 仅统计已发布且未在列表中隐藏的文章。分类不改变文章 URL，也不自动创建分类归档页。

自定义描述启用且非空时，`post.description` 已进行 HTML 转义，文章详情页的 `<meta name="description">` 使用该值。文章摘要、列表、Feed 和站点级描述保持原有逻辑。
