"""Refresh the committed catalogue and the shallow Git submodule pointers using gh."""
import json
import re
import subprocess
import time
from pathlib import Path
from urllib.parse import quote
from backfiles import extend
from issue_titles import apply_titles
from issue_duplicates import mark_duplicate_editions
from preview_editions import extend as add_preview_editions

ROOT = Path(__file__).resolve().parents[1]
REPOS = {
    "english": ("hehonghui/awesome-english-ebooks", "英文外刊书库", "英文 EPUB 与 PDF，按刊名和期号索引。"),
    "bilingual": ("catpanda/economist-trans", "经济学人 · 双语版", "2024 年的中英对照 EPUB，中文由 GPT-4 翻译。"),
    "translated": ("sorrow233/economist-zh-archive", "经济学人 · 中文译刊", "整期 AI 中文译文和简报分开收录。"),
    "weekly": ("Monkfishare/The_Economist", "The Economist Archive", "英文周刊的另一份独立归档。"),
    "ft": ("FTChinese/ebook-new", "FT 中文网专题", "FT 中文网的历史 HTML 专题。"),
    "atn": ("Cerpint4xt/All_the_News_2_0_Component_One", "All the News 2.0", "2016–2020 年文章语料，按月提供 CSV 压缩包。"),
    "bloom": ("philipperemy/financial-news-dataset", "Financial News Dataset", "彭博与路透的历史新闻数据，含标题和文章样本。"),
    "nytcn": ("mahavivo/nytimes-chn", "纽约时报中文网双语语料项目", "项目说明与源码可查看，作者已标注原语料包下载链接失效。"),
}
PUBS = [
    ("economist", "经济学人", "The Economist", "E", "#984434"),
    ("atlantic", "大西洋月刊", "The Atlantic Monthly", "A", "#30495c"),
    ("mit", "麻省理工科技评论", "MIT Technology Review", "T", "#42604f"),
    ("ft", "金融时报", "Financial Times", "FT", "#956145"),
    ("bloomberg", "彭博", "Bloomberg", "B", "#4a5069"),
    ("nyt", "纽约时报", "The New York Times", "N", "#333b44"),
    ("newyorker", "纽约客", "The New Yorker", "NY", "#69583c"),
    ("wired", "连线", "WIRED", "W", "#465d61"),
    ("fullcircle", "Full Circle", "Full Circle Magazine", "FC", "#8d5434"),
]
publications = [dict(zip(("id", "name", "en", "mark", "color"), row)) for row in PUBS]
issues, sources, pins = [], [], {}
blob_by_url = {}
local_files = {
    "pg8498": ("atlantic","1857-11","创刊号 · 第一卷第一期",8498,{"epub":"atlantic-1857-11.epub"}),
    "pg10138": ("atlantic","1857-12","第一卷第二期",10138,{"epub":"atlantic-1857-12.epub"}),
    "pg13635": ("nyt","1915","《时事史》欧洲战争 · 第一卷第一期",13635,{"epub":"nyt-current-history-1.epub"}),
}
def add(key, pub, date, title, lang, source, url, files=None):
    issues.append(dict(id=key, pub=pub, date=date, title=title, lang=lang, source=source,
                       url=url, files=files or {}))

def api(path):
    for attempt in range(3):
        result = subprocess.run(["gh", "api", path], cwd=ROOT, capture_output=True)
        if result.returncode == 0:
            return json.loads(result.stdout)
        if attempt == 2:
            raise RuntimeError(result.stderr.decode())
        time.sleep(2 ** attempt)

def github_source(key, repo, title, note):
    sha = api(f"repos/{repo}/commits/HEAD")["sha"]
    url = f"https://github.com/{repo}"
    pins[key] = (repo, sha)
    sources.append(dict(id=key, title=title, url=url, note=note, revision=sha))
    return url, sha

def tree_at(repo, sha):
    tree = api(f"repos/{repo}/git/trees/{sha}?recursive=1")
    if tree.get("truncated"):
        raise ValueError(f"Incomplete tree for {repo}")
    return tree["tree"]

def index_files(key, repo, url, sha):
    grouped = {}
    for entry in tree_at(repo, sha):
        path = entry["path"]
        ext = path.rsplit(".", 1)[-1].lower()
        if entry["type"] != "blob" or ext not in ("epub", "pdf"):
            continue
        blob_by_url[f"https://raw.githubusercontent.com/{repo}/{sha}/{quote(path)}"] = entry["sha"]
        dates = re.findall(r"(?<!\d)(20\d\d)[.\-_](\d\d)[.\-_](\d\d)", path)
        annual = re.search(r"World_Ahead/TE_the-world-ahead-(\d{4})", path)
        if not dates and not annual:
            continue
        day = annual.group(1) if annual else "-".join(dates[-1])
        if key == "english":
            pub = {"01_economist":"economist", "02_new_yorker":"newyorker",
                   "04_atlantic":"atlantic","05_wired":"wired"}.get(path.split("/")[0])
        else:
            pub = "economist"
        if not pub or (key == "weekly" and not (path.startswith("TE/") or annual)):
            continue
        if key == "translated" and not path.startswith("issues/"):
            continue
        kind = "digest" if key == "translated" and "/digest." in path else "issue"
        if annual:
            kind = "annual"
        group = (pub, day, kind)
        record = grouped.setdefault(group, {})
        # Multiple files of the same format (e.g. audio variants) never overwrite silently.
        if ext in record:
            continue
        record[ext] = path
    for (pub, day, kind), records in sorted(grouped.items()):
        lang = {"bilingual":"中英双语","translated":"中文"}.get(key, "英文")
        label = {"weekly":"英文周刊", "english":"英文原刊","bilingual":"中英对照",
                 "translated":"中文简报" if kind == "digest" else "中文全译本"}[key]
        if kind == "annual":
            label = "The World Ahead · 年度展望"
        path = next(iter(records.values()))
        add(f"{key}-{pub}-{day}-{kind}",pub,day,label,lang,key,
            f"{url}/blob/{sha}/{quote(path)}",
            {fmt:f"https://raw.githubusercontent.com/{repo}/{sha}/{quote(p)}" for fmt,p in records.items()})

for key, (repo, title, note) in REPOS.items():
    base, sha = github_source(key, repo, title, note)
    if key in ("english","weekly","translated","bilingual"):
        index_files(key,repo,base,sha)
    if key == "ft":
        for year,slug,title in [("2015","annual2015","年度特别报道"),("","teawithft","FT 中文网访谈专题")]:
            add(slug,"ft",year,title,"中文",key,f"{base}/blob/{sha}/app/{slug}.html")
    if key == "atn":
        add("nyt-corpus","nyt","2016–2020","英文新闻语料 · 按月 CSV","英文",key,base+"/releases")
    if key == "nytcn":
        add("nyt-cn-project","nyt","2012–2019","双语语料项目说明 · 原下载链接失效","中英双语",key,base)
    if key == "bloom":
        add("bloom-news","bloomberg","2006–2013","彭博财经新闻 · 文章数据集","英文",key,
            "https://huggingface.co/datasets/danidanou/Bloomberg_Financial_News")

sources.extend([
    dict(id="gutenberg",title="Project Gutenberg",url="https://www.gutenberg.org/",note="原始 EPUB 随仓库发布，保留原书及其许可。"),
    dict(id="fullcircle",title="Full Circle Magazine",url="https://fullcirclemagazine.org/",note="收录官方第 109 期 PDF，作者署名及 CC BY-SA 3.0 许可见刊内。"),
    dict(id="mitdata",title="MIT Technology Review 选篇",url="https://huggingface.co/datasets/siavava/ai-tech-articles",note="可预览的历史文章语料。"),
    dict(id="mitpdf",title="MIT Technology Review 出版档案",url="https://www.technologyreview.com/magazine/archive/",note="PDF 由出版方托管。"),
])
for key, (pub,day,title,number,files) in local_files.items():
    add(key,pub,day,title,"英文","gutenberg",f"https://www.gutenberg.org/ebooks/{number}",
        {fmt:"books/"+filename for fmt,filename in files.items()})
add("fullcircle-109","fullcircle","2016-05","第 109 期","英文","fullcircle",
    "https://dl.fullcirclemagazine.org/issue109_en.pdf",{"pdf":"books/full-circle-109.pdf"})
add("mit-2005-04","mit","2005-04","2005 年 4 月刊","英文","mitpdf",
    "https://s3.amazonaws.com/files.technologyreview.com/p/pub/magazine/archive/MIT-Technology-Review-2005-04.pdf",
    {"pdf":"https://s3.amazonaws.com/files.technologyreview.com/p/pub/magazine/archive/MIT-Technology-Review-2005-04.pdf"})
add("mit-corpus","mit","","历史科技文章 · 英文语料","英文","mitdata",sources[-2]["url"])
extend(issues, sources, tree_at, blob_by_url)
add_preview_editions(publications, sources, issues)
apply_titles(publications, issues)
mark_duplicate_editions(issues)
if len(set(i["id"] for i in issues)) != len(issues):
    raise ValueError("Duplicate issue IDs")
for issue in issues:
    for url in issue["files"].values():
        if not url.startswith("https://") and not (ROOT/"public"/url).is_file():
            raise ValueError(f"Missing site file {url}")
catalog = dict(publications=publications, sources=sources, issues=issues)
modules = []
for key, (repo, sha) in pins.items():
    path = f"upstream/{key}"
    (ROOT/path).mkdir(parents=True, exist_ok=True)
    modules.append(f'[submodule "{key}"]\n\tpath = {path}\n\turl = https://github.com/{repo}.git\n\tshallow = true\n')
    subprocess.run(["git","update-index","--add","--cacheinfo",f"160000,{sha},{path}"], cwd=ROOT, check=True)
(ROOT/".gitmodules").write_text("".join(modules))
(ROOT/"public"/"catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=1)+"\n")
print(f"{len(publications)} publications, {len(issues)} entries, {len(sources)} sources, {len(pins)} submodules")
