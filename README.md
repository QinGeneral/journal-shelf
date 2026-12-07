# 刊架 / Folio

[打开期刊阅读室](https://qingeneral.github.io/journal-shelf/)

中文界面，可按刊名、年份、语言和文件格式筛选。进入刊物后按期号打开 EPUB 或 PDF。EPUB 和 PDF 均支持上下连续滚动，可从左侧目录跳转到 EPUB 章节或 PDF 页码（手机点左上角「目录」展开），并在本浏览器保存阅读位置。「打开本地文件」完全在浏览器中处理。

## 数据

阅读时选中文字，点「划线」或「记笔记」。同一位置重复划线会沿用已有记录，重新记笔记会打开原笔记。部分重合、扩大或缩小选区会分别保存。点原文中的马克笔笔迹即可删除对应记录，点在重合位置时可从列表中选一条删除。目录中的「本期笔记」也包含没有摘录的章节或页码笔记。

顶部「笔记」按期刊和期号汇总，支持回到原文、编辑、删除及导出全部笔记为 Markdown。笔记存放在当前浏览器的站点存储中，清除站点数据前可先导出。扫描 PDF 没有文字层时可以通过阅读器顶部的「记笔记」记录当前页。

- [书架目录](public/catalog.json)包含逐期元数据、文件位置、来源和固定版本。[Git 子模块](.gitmodules)记录主要来源，[历史期刊补录脚本](scripts/backfiles.py)记录补充归档的固定提交与已核对的合刊。GitHub Releases 中的数据集以发布页提供。
- [站内文件](public/books)包含 Gutenberg 历史期刊、Full Circle Magazine 和[外刊公开试读](public/books/samples)。试读合集中有 15 种刊物、18 期，每期都有英文、中文和中英双语 EPUB。在书架搜索「外刊公开试读」可筛出这批版本。其他上游期刊在打开时由浏览器读取原文件。
- 外部 HTML 专题和文章数据集在书架上标为「查看资料」。[来源与许可](SOURCES.md)说明每项内容如何使用。

## 本地运行

需要 Node.js 22 与 npm。

```sh
npm ci
npm run dev
```

`npm run build` 生成 `dist/`。推送到 main 后，GitHub Actions 会部署 GitHub Pages。构建与阅读站内期刊均无需拉取子模块。

要取得某个上游项目的实际文件，可以选择性初始化。例如中英对照版：

```sh
git submodule update --init --depth 1 upstream/bilingual
```

首次拉取上游项目可能涉及数 GB。维护者可在通过 GitHub CLI 登录后运行 `python3 scripts/catalog.py`，同时更新索引和子模块指向，并审核变动后提交。
