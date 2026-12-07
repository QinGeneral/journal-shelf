"""Hide duplicate reader editions from the shelf while retaining their original routes."""
from collections import defaultdict

# The translated archive dates these issues a day before the cover date.
SAME_ISSUE = {
    "translated-economist-2026-08-21-issue": "2026-08-22",
    "translated-economist-2026-08-21-digest": "2026-08-22",
    "translated-economist-2026-09-11-issue": "2026-09-12",
    "translated-economist-2026-09-11-digest": "2026-09-12",
}
# The August and September WIRED exports have identical article headings and
# long-form body text, even though their catalogue dates and cover lines differ.
SAME_CONTENT = {
    "english-wired-2026-08-02-issue": "english-wired-2026-09-02-issue",
}
# The Economist Archive has higher-resolution illustrations in the English
# EPUBs checked against the main English archive and the samples.
ENGLISH_SOURCES = {"weekly": 3, "english": 2, "public-samples": 1}


def preferred_edition(issue):
    source = issue["source"]
    return (
        issue.get("edition") != "中文简报",
        ENGLISH_SOURCES.get(source, 0) if issue["lang"] == "英文" else source == "public-samples",
        len(issue["files"]),
        issue["id"],
    )


def mark_duplicate_editions(issues):
    groups = defaultdict(list)
    by_id = {issue["id"]: issue for issue in issues}
    for issue in issues:
        issue.pop("duplicateOf", None)
        issue.pop("formatEditions", None)
        if not issue["files"]:
            continue
        canonical = by_id.get(SAME_CONTENT.get(issue["id"]), issue)
        date = SAME_ISSUE.get(issue["id"], canonical["date"])
        groups[issue["pub"], date, issue["lang"], canonical["title"]].append(issue)

    for group in groups.values():
        primary, *duplicates = sorted(group, key=preferred_edition, reverse=True)
        available = set(primary["files"])
        for issue in duplicates:
            issue["duplicateOf"] = primary["id"]
            for fmt in issue["files"]:
                if fmt not in available:
                    # Keep the original route and its annotations for this file.
                    primary.setdefault("formatEditions", {})[fmt] = issue["id"]
                    available.add(fmt)
