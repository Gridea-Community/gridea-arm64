---
title: 'CodeMirror 6 全量特殊语法与摘要截断验证'
date: 2026-12-27 18:30:00
tags:
  - Gridea
  - Compatibility
published: true
hideInList: false
feature:
isTop: true
customMeta: keep-unknown-frontmatter-intact
---
这是 `<!-- more -->` 分隔符**之前**的首页摘要导语：在博客首页列表应当只显示这一段摘要，而不应该把分隔符后面的章节泄露到首页摘要里。

<!-- more -->

[[toc]]

## 行内扩展与中文标点

包含 **bold**、*italic*、~~strike~~、==高亮标记==、化学式 H~2~O、上标 x^2^，以及中文**「加粗」**和*《斜体》*。

这里有 HTML 缩写说明、脚注引用[^1]、表情符号 :smile: :heart: 和实体符号 &copy;。

*[HTML]: Hyper Text Markup Language

[^1]: 这是底部脚注的说明文本。

## 任务列表与表格

- [x] 已完成任务
- [ ] 待验证任务

| 引擎 | 摘要分隔符 | 21 项特殊语法 |
| --- | --- | --- |
| CodeMirror 6 | 原样保留 | 100% 无损 |

## 图片尺寸与数学公式

![示例封面](https://example.invalid/cover.png =300x200)

[![徽章链接](https://example.invalid/badge.png)](https://example.invalid)

行内公式 $x^2 + y^2 = z^2$ 与块级公式：

$$
\frac{a}{b} + \sqrt{c}
$$

## 代码块与原始 HTML

~~~js
const summaryMarker = '<!-- more -->'
~~~

```ts
export const lossless: boolean = true
```

<div class="custom-note">保留原始 HTML 块（不应被剥离）</div>
