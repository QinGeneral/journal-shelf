"""Add verified back issues from immutable archive snapshots to the base catalog."""
from collections import defaultdict
from pathlib import PurePosixPath
import re
from urllib.parse import quote

# Archives are read by Git tree, without cloning their unrelated GB-scale holdings.
ARCHIVES = {
    "archive20": ("all-ebooks/the-economist-ebooks", "1e06e6ff8d070a1fc1a4dd4245dac177409ee8f1", "2020–2021 外刊归档"),
    "archive22": ("ChemJY/awesome-english-ebooks", "9c168fbc61a9d4e5f8ec4fb4a7e8dbe6be4196d9", "2022–2023 外刊归档"),
    "archive24": ("TrumanXia/awesome-english-ebooks", "ea86900b2c1385332c68513329dd834c48182755", "2022–2024 外刊归档"),
    "archive25": ("billwangwz/awesome-english-ebooks", "2a057d43099b50888307a926f4767f344cf410a8", "2025 外刊归档"),
    "teearly": ("bhlysyno/the-economist-ebooks", "34150a91a3b5fe80f22bf1d54a7df7e632cd6a10", "经济学人早期 EPUB 归档"),
    "atmonthly": ("Monkfishare/The_Atlantic", "ac3a45b1cc680332c22247781416abf23d29364c", "The Atlantic 月刊归档"),
    "nyweekly": ("Monkfishare/New_Yorker", "08df3cd2a8b6187efd2dbd43caadd6e7d2dde462", "The New Yorker 周刊归档"),
}
FOLDERS = {"01_economist": "economist", "02_new_yorker": "newyorker", "04_atlantic": "atlantic",
           "05_wired": "wired", "10_bloomberg_businessweek": "bloomberg", "AT": "atlantic", "NY": "newyorker"}
MONTHLY = {"atlantic", "wired"}
DATE = re.compile(r"(?<!\d)(20\d\d)[._-](\d\d)(?:[._-](\d\d))?(?!\d)")
# Alternate archive dates verified from the EPUB contents, illustrations, PDF
# metadata, or publisher's combined-issue listing. Prefer the files under the
# chosen date. An alternate still supplies a format missing from that issue.
SAME_ISSUE = {
    "atlantic": {
        "2021-02": "2021-01", "2022-02": "2022-01", "2023-02": "2023-01",
        "2023-08": "2023-07", "2024-02": "2024-01", "2026-10": "2026-11",
    },
    "economist": {
        "2018-12-29": "2020-01-18", "2019-12-28": "2020-01-18", "2020-01-19": "2020-01-18",
        "2020-06-15": "2020-06-12", "2020-12-17": "2020-12-19",
        "2022-08-06": "2022-07-30", "2022-12-31": "2022-12-24", "2023-08-05": "2023-07-29",
    },
    "newyorker": {
        "2020-06-13": "2020-06-06", "2020-07-11": "2020-07-04", "2020-08-23": "2020-08-21",
        "2021-02-15": "2021-02-22", "2021-04-20": "2021-04-19", "2021-04-26": "2021-05-03",
        "2022-01-10": "2022-01-03", "2022-02-21": "2022-02-14", "2022-05-02": "2022-04-25",
        "2022-07-18": "2022-07-11", "2023-01-09": "2023-01-02", "2023-02-13": "2023-02-20",
        "2023-05-01": "2023-04-24", "2024-01-08": "2024-01-01", "2024-02-19": "2024-02-12",
        "2024-04-29": "2024-04-22", "2025-02-24": "2025-02-17",
    },
}

HISTORY = [
    ("16331", "1914-12-26", "第一卷第二期", "https://github.com/GITenberg/New-York-Times-Current-History--The-European-War-from-the-Beginning-to-March-1915-Vol-1-No.-2__16331/releases/tag/0.1.0"),
    ("16702", "1915-01-09", "1915 年 1 月 9 日号", "https://github.com/GITenberg/The-New-York-Times-Current-History-of-the-European-War-Vol.-1-January-9-1915What-Americans-Sa__16702/releases/tag/0.1.0"),
    ("16363", "1915-01-23", "第一卷第四期", "https://github.com/GITenberg/The-New-York-Times-Current-History-of-the-European-War-Vol-1-Issue-4-January-23-1915_16363/releases/tag/0.1.0"),
    ("18880", "1915-02", "1915 年 2 月号", "https://github.com/GITenberg/The-New-York-Times-Current-History--the-European-War-February-1915_18880/releases/tag/0.1.0"),
    ("20521", "1915-03", "1915 年 3 月号", "https://github.com/GITenberg/The-New-York-Times-Current-History-A-Monthly-Magazine--13-The-European-War-March-1915_20521/releases/tag/0.1.0"),
    ("15478", "1915-04", "第二卷第一期", "https://github.com/GITenberg/New-York-Times-Current-History--The-European-War-Vol-2-No.-1-April-1915April-September-1915_15478/releases/tag/0.1.0"),
    ("15479", "1915-05", "第二卷第二期", "https://github.com/GITenberg/New-York-Times-Current-History--The-European-War-Vol-2-No.-2-May-1915April-September-1915_15479/releases/tag/0.1.0"),
    ("15480", "1915-06", "第二卷第三期", "https://github.com/GITenberg/New-York-Times-Current-History--The-European-War-Vol-2-No.-3-June-1915April-September-1915_15480/releases/tag/0.1.0"),
    ("26377", "1915-07", "第二卷第四期", "https://github.com/GITenberg/New-York-Times-Current-History--The-European-War-Vol-2-No.-4-July-1915April-September-1915_26377/releases/tag/0.1.0"),
    ("22460", "1915-08", "第二卷第五期", "https://github.com/GITenberg/New-York-Times-Current-History--The-European-War-Vol-2-No.-5-August-1915_22460/releases/tag/0.1.0"),
    ("45785", "1918-07", "第八卷第二部分第一期", "https://github.com/GITenberg/New-York-Times-Current-History--The-European-War-Vol.-8-Pt.-2-No.-1-July-1918_45785/releases/tag/0.1.0"),
]


def extend(issues, sources, tree_at, blob_by_url):
    """Preserve existing IDs, file URLs and editions. Add only missing issue/format pairs."""
    indexed = defaultdict(list)
    by_id = {i["id"]: i for i in issues}
    source_ids = {s["id"] for s in sources}
    existing_files = {url for issue in issues for url in issue["files"].values()}
    occupied_blobs = {blob_by_url[url] for url in existing_files if url in blob_by_url}

    def issue_key(pub, date, language):
        return pub, date[:7] if pub in MONTHLY else date, language

    for issue in issues:
        if issue["files"]:
            pub, date, lang = issue_key(issue["pub"], issue["date"], issue["lang"])
            if lang == "英文":
                date = SAME_ISSUE.get(pub, {}).get(date, date)
            indexed[pub, date, lang].append(issue)

    def source(key, title, url, note, revision=None):
        if key in source_ids:
            return
        entry = dict(id=key, title=title, url=url, note=note)
        if revision:
            entry["revision"] = revision
        sources.append(entry)
        source_ids.add(key)

    def add(key, pub, date, title, lang, source_id, url, files):
        if key in by_id:
            return by_id[key]
        issue = dict(id=key, pub=pub, date=date, title=title, lang=lang,
                     source=source_id, url=url, files=files)
        issues.append(issue)
        by_id[key] = issue
        return issue

    candidates, alternates = [], []
    for key, (repo, revision, _) in ARCHIVES.items():
        for entry in tree_at(repo, revision):
            path = PurePosixPath(entry["path"])
            fmt = path.suffix.lower().lstrip(".")
            if entry["type"] != "blob" or fmt not in {"pdf", "epub"} or entry["size"] < 1024:
                continue
            pub = "economist" if key == "teearly" and path.parts[0].startswith("te_") else FOLDERS.get(path.parts[0])
            stamp = DATE.search(path.name)
            if not pub or not stamp or (not stamp[3] and pub not in MONTHLY):
                continue
            # These WIRED feeds export rolling collections of mostly the same articles.
            # Only the separately archived print PDFs are identifiable magazine issues.
            if pub == "wired" and path.parts[:2] != ("05_wired", "2020"):
                continue
            date = "-".join(v for v in stamp.groups() if v)
            if pub in MONTHLY:
                date = date[:7]
            actual_date = SAME_ISSUE.get(pub, {}).get(date, date)
            target = candidates if date == actual_date else alternates
            target.append((key, pub, actual_date, fmt, quote(str(path)), entry["sha"]))

    used_sources = set()
    for key, pub, date, fmt, file_path, blob in candidates + alternates:
        repo, revision, _ = ARCHIVES[key]
        rows = indexed[issue_key(pub, date, "英文")]
        link = f"https://raw.githubusercontent.com/{repo}/{revision}/{file_path}"
        if link in existing_files:
            occupied_blobs.add(blob)
            continue
        if any(fmt in i["files"] for i in rows) or blob in occupied_blobs:
            continue
        if not rows:
            label = "Bloomberg Businessweek · 英文原刊" if pub == "bloomberg" else "英文归档"
            rows.append(add(f"backfile-{pub}-{date}", pub, date, label, "英文", key,
                            f"https://github.com/{repo}/blob/{revision}/{file_path}", {}))
        rows[0]["files"][fmt] = link
        occupied_blobs.add(blob)
        used_sources.add(key)
    for key, (repo, revision, title) in ARCHIVES.items():
        if key in used_sources:
            source(key, title, "https://github.com/" + repo, "按期号和格式补缺，阅读时加载固定提交中的文件。", revision)

    source("gitenberg-history", "GITenberg · 纽约时报《时事史》", "https://github.com/GITenberg",
           "历史月刊的 GitHub Release 原始 EPUB，各期保留版本链接及书内署名。")
    for number, date, label, release in HISTORY:
        add("pg" + number, "nyt", date, "《时事史》欧洲战争 · " + label, "英文", "gitenberg-history",
            release, {"epub": "books/nyt-current-history-" + number + ".epub"})

    for date in ("1916-07", "1993-10"):
        url = "https://s3.amazonaws.com/files.technologyreview.com/p/pub/magazine/archive/MIT-Technology-Review-" + date + ".pdf"
        add("mit-" + date, "mit", date, "MIT Technology Review · 历史期刊", "英文", "mitpdf", url, {"pdf": url})

    repo, sha = "FCCTT/fullcirclectt", "7dfa3a068e619bae3a4829fa0bf5db4f8139a0b4"
    source("fccn", "Full Circle 中文翻译组", "https://github.com/" + repo,
           "中文译组归档中的排版 PDF，版本见各期文件。", sha)
    for number, date, path in [
        (32, "2009-12", "issue32_zh-CN/tests/issue32_zh-CN.pdf"),
        (33, "2010-01", "issue33-zh-CN/tests/issue33-zh-CN.pdf"),
        (34, "2010-02", "issue34_zh-CN/test_pdf/issue34_zh-CN.pdf"),
    ]:
        add(f"fullcircle-cn-{number}", "fullcircle", date, f"第 {number} 期 · 中文译组排版稿", "中文", "fccn",
            f"https://github.com/{repo}/blob/{sha}/{path}", {"pdf": f"https://raw.githubusercontent.com/{repo}/{sha}/{path}"})

    repo, sha = "0xjoseangel/DANGER-THEORY-DT-", "fbb7cba118f3e4013fff73fc168fd0233870cabb"
    source("ftscans", "欧洲汇率机制历史档案 · 金融时报选页", "https://github.com/" + repo,
           "来自档案目录的原报扫描选页。直接读取 Git LFS 中的 PDF。", sha)
    for date, title, filename in [
        ("1992-04-03", "英国大选", "1992-04-3 Labour's fear of the dreaded D-word.pdf"),
        ("1992-06-22", "国际资本市场", "1992-06-22 Irish referundum sparks rally.pdf"),
    ]:
        path = quote("archivos_AlainNaef/archives/Financial Times/" + filename)
        add("ft-pages-" + date, "ft", date, "历史报纸选页 · " + title, "英文", "ftscans",
            f"https://github.com/{repo}/blob/{sha}/{path}", {"pdf": f"https://media.githubusercontent.com/media/{repo}/{sha}/{path}"})
