"""Add the site-hosted EPUBs from the 外刊公开试读 collection to the catalogue."""

SOURCE = "public-samples"
ORIGIN = "https://mag.viatl.de/"
EDITIONS = {"bi": "中英双语", "zh": "中文", "en": "英文"}

NEW_PUBLICATIONS = [
    ("barrons", "巴伦周刊", "Barron's", "B", "#40576a"),
    ("foreign-policy", "外交政策", "Foreign Policy", "FP", "#a14636"),
    ("hbr", "哈佛商业评论", "Harvard Business Review", "H", "#8d423b"),
    ("moneyweek", "财富周刊", "MoneyWeek", "MW", "#536649"),
    ("national-geographic", "国家地理", "National Geographic", "NG", "#866829"),
    ("new-scientist", "新科学家", "New Scientist", "NS", "#405f76"),
    ("pcworld", "电脑世界", "PCWorld", "PC", "#8c4b38"),
    ("scientific-american", "科学美国人", "Scientific American", "SA", "#475b74"),
    ("smithsonian", "史密森尼", "Smithsonian Magazine", "S", "#466e73"),
    ("time", "时代周刊", "TIME", "T", "#a03e39"),
]

# Shelf publication ID, source publication ID, and the supplied issue identifiers.
TITLES = [
    ("atlantic", "the-atlantic", ["2026-10"]),
    ("barrons", "barrons", ["2026-08-24", "2026-09-07"]),
    ("bloomberg", "bloomberg-businessweek", ["2026-10-01"]),
    ("economist", "the-economist", ["2026-08-22", "2026-09-12"]),
    ("foreign-policy", "foreign-policy", ["fall-2026"]),
    ("hbr", "harvard-business-review", ["2026-09-01"]),
    ("mit", "mit-technology-review", ["2026-09-01"]),
    ("moneyweek", "money-week", ["issue-1326"]),
    ("national-geographic", "national-geographic", ["2026-10"]),
    ("new-scientist", "new-scientist", ["2026-09-05", "2026-09-09"]),
    ("newyorker", "the-new-yorker", ["2026-08-24"]),
    ("pcworld", "pcworld", ["2026-09-01"]),
    ("scientific-american", "scientific-american", ["2026-10-01"]),
    ("smithsonian", "smithsonian", ["2026-09-01"]),
    ("time", "time", ["2026-09-07"]),
]

ISSUE_LABELS = {
    "fall-2026": "2026 年秋季",
    "issue-1326": "第 1326 期",
}
ISSUE_TITLES = {
    ("bloomberg", "2026-10-01"): "彭博商业周刊 · Bloomberg Businessweek",
    ("mit", "2026-09-01"): "The Kids Issue",
    ("smithsonian", "2026-09-01"): "9/10 月合刊",
}


def extend(publications, sources, issues):
    for pub, name, en, mark, color in NEW_PUBLICATIONS:
        publications.append(dict(id=pub, name=name, en=en, mark=mark, color=color))
    sources.append(dict(id=SOURCE, title="外刊公开试读", url=ORIGIN,
                        note="按期收录英文、中文和中英双语 EPUB，文件随书架保存。"))
    for pub, origin_id, numbers in TITLES:
        for number in numbers:
            for edition, lang in EDITIONS.items():
                label = ISSUE_TITLES.get((pub, number))
                title = " · ".join(filter(None, [label, lang + "试读本"]))
                issues.append(dict(
                    id=f"sample-{pub}-{number}-{edition}", pub=pub,
                    date=ISSUE_LABELS.get(number, number), title=title, lang=lang, source=SOURCE,
                    url=f"{ORIGIN}reader?book={origin_id}&issue={number}&edition={edition}",
                    files={"epub": f"books/samples/{pub}/{number}/{edition}.epub"},
                ))
