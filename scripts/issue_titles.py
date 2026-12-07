"""Apply reviewed cover lines and publisher issue names to shelf records."""
import csv
import re
from pathlib import Path

TITLE_FILE = Path(__file__).with_name("issue_titles.csv")
GENERIC = {
    "英文归档", "英文原刊", "英文周刊", "中英对照", "中文简报", "中文全译本",
    "Bloomberg Businessweek · 英文原刊", "MIT Technology Review · 历史期刊",
}


def dated_title(name, date):
    parts = re.fullmatch(r"(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?", date)
    if parts:
        year, month, day = parts.groups()
        date = f"{year} 年"
        if month:
            date += f" {int(month)} 月"
        if day:
            date += f" {int(day)} 日"
        date += "号"
    return f"《{name}》{date}"


def apply_titles(publications, issues):
    names = {p["id"]: p["name"] for p in publications}
    with TITLE_FILE.open(encoding="utf-8", newline="") as stream:
        titles = {}
        for row in csv.DictReader(stream):
            key = (row["publication"], row["date"])
            if key in titles or not row["original"].strip():
                raise ValueError(f"Invalid issue title for {key}")
            titles[key] = row

    for issue in issues:
        pub, date, previous = issue["pub"], issue["date"], issue["title"]
        row = titles.get((pub, date))
        sample_label = issue["lang"] + "试读本"
        generic = previous in GENERIC
        if issue["source"] == "public-samples" and previous.endswith(sample_label):
            heading = previous.removesuffix(sample_label).removesuffix(" · ")
            issue["edition"] = "试读本"
            if heading == "9/10 月合刊":
                issue["edition"] = heading + " · 试读本"
                heading = ""
            if heading:
                issue["title"] = heading
            else:
                generic = True
        elif previous in {"中文简报", "中文全译本"}:
            issue["edition"] = previous
        elif pub == "fullcircle" and previous.startswith("第"):
            issue["edition"] = previous

        if row:
            issue["title"] = " · ".join(filter(None, (row["original"], row["translation"])))
            if row["reference"]:
                issue["titleSource"] = row["reference"]
            issue.pop("titleKind", None)
        elif generic:
            issue["title"] = dated_title(names[pub], date)
            issue["titleKind"] = "dated"
