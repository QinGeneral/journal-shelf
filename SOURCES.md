# 来源与许可

## 随站分发的文件

- [The Atlantic Monthly，1857 年 11 月](https://www.gutenberg.org/ebooks/8498) 与 [1857 年 12 月](https://www.gutenberg.org/ebooks/10138)。作者为各期撰稿人。数字版由 Project Gutenberg 及其志愿者制作。保留原始 EPUB、书内致谢和完整 [Project Gutenberg License](https://www.gutenberg.org/policy/license.html)。
- 《New York Times Current History》是纽约时报出版的历史期刊。站内保存[第一卷第一期](https://www.gutenberg.org/ebooks/13635)和另外 11 期的原始 EPUB，保留 Project Gutenberg 志愿者署名和书内许可。各期的来源页可查看对应的 GITenberg 发布版本，例如 [1915 年 2 月号](https://github.com/GITenberg/The-New-York-Times-Current-History--the-European-War-February-1915_18880/releases/tag/0.1.0)。
- [Full Circle Magazine 第 109 期](https://dl.fullcirclemagazine.org/issue109_en.pdf)，2016 年 5 月。原文件保留各篇作者署名，文章以 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) 发布。出版方为 [Full Circle Magazine](https://fullcirclemagazine.org/)。此处提供原始 PDF，封面和刊内素材均保留原有署名。
- 首页静物插画由 AI 生成，用于表现历史期刊的装帧。期刊正文来自上列版本。

### 外刊公开试读

本批次收录了「外刊公开试读」目录提供的 54 个 EPUB 原件，共 15 种刊物、18 期。英文、中文和中英双语版分别保存在[试读文件目录](public/books/samples)。书架沿用来源标注的期号和语种，各条目的「来源」链接对应[试读站](https://mag.viatl.de/)的刊物、期号和版本。原刊及译文保留文件内署名。

## 上游项目与数据集

书架按刊物、期号和语种合并重复版本。《经济学人》英文版优先采用插图更清晰的周刊归档，中文优先展示有分章和插图的版本。《纽约客》英文重复期保留插图更清晰且同时提供 EPUB 和 PDF 的版本。同一期的另一种文件格式可从同一条目打开。旧版文件和原阅读链接用于打开既有划线、笔记和阅读进度。

[数据源目录](public/catalog.json)记录项目地址和逐期文件位置。主要 GitHub 项目由[子模块清单](.gitmodules)锁定版本，补充的历史期刊归档由[补录脚本](scripts/backfiles.py)锁定到指定提交。补录脚本按刊名、期号、语言和文件格式比对，并用 Git 文件哈希识别不同归档中的相同文件。已收录的一期如缺少另一种格式，直接补在原条目上。

英文归档采用来源文件标注的日期，部分 EPUB 是按期整理的文章合集。对于异名重打包和跨期合刊，补录脚本使用已按章节目录、插图或出版方期号核对的日期对应表。例如，《纽约客》的 [2021 年 4 月 26 日与 5 月 3 日](https://www.newyorker.com/magazine/2021/04/26)合为一期。《连线》只补录独立归档的 2020 年 PDF。

书架的期名取自所收版本的封面主标题、刊内标明的特刊名或出版档案。中文译名供检索使用。普通期和暂未核实主题的期号按刊名和归档日期显示。少数归档沿用了相邻期的封面，日期仍以所收文件为准。《经济学人》中文简报及全译本的归档日期可能比英文版早一天，跨日期对应已用中英文目录的篇名核对。

[期名表](scripts/issue_titles.csv)按刊物和日期维护。封面题名可在条目的「来源」或所收文件中核对，另外采用的出版档案、期号索引或对应英文版列在「期名出处」。试读、全译本和简报等版本信息随期名独立展示。

书架图标使用馆藏中最新可读期号的封面。年度特刊按出版或 EPUB 标注的日期排序。期号卡片的缩略图取自对应 EPUB 的封面、PDF 的实际封面页或报纸选页。中文简报和全译本共用已核对的当期原刊封面，FT 中文网访谈专题使用原网页封面插图。没有可核实封面的网页或数据集显示文字卡片。

缩略图保存在 [public/covers](public/covers)，通过[封面索引](src/issue-covers.json)关联原条目。新增一期后，可用 `python3 scripts/issue_cover.py 条目ID 文件路径` 登记封面。脚本使用 Pillow 生成 WebP，PDF 还需 Poppler 的 `pdftoppm`，可用 `--page 页码` 指定封面页。

除上列站内文件外，阅读器从上游获取 EPUB 和 PDF。彭博条目含《Bloomberg Businessweek》英文原刊，金融时报 1992 年的两条记录各为两页历史选页。MIT 历史期刊 PDF 由出版方托管，Full Circle 的中文 PDF 来自翻译组的排版归档。FT 中文专题和财经、科技文章数据集保留为外部资料入口。原出版物的权利归其权利人，上游软件许可证按各项目声明适用。

阅读器使用 [PDF.js](https://github.com/mozilla/pdf.js)（Apache-2.0）和 [epub.js](https://github.com/futurepress/epub.js)（BSD-2-Clause）。
