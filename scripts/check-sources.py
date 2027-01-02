"""Check local source anchors without copying the book into the site."""
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path


def clean(text):
    return " ".join(unicodedata.normalize("NFC", text).split())


pdf = sys.argv[1]
info = subprocess.check_output(["pdfinfo", pdf], text=True)
assert re.search(r"Pages:\s+739\b", info), "Check the edition and page numbering"
raw = subprocess.check_output(
    ["pdftotext", "-layout", "-f", "1", "-l", "5", pdf, "-"], text=True
)
pages = {i: clean(t) for i, t in enumerate(raw.split("\f"), 1)}
base = Path(__file__).resolve().parents[1]
c = json.loads((base / "static/js/adventure/laclong.json").read_text(encoding="utf8"))
anchors = [
    ("[1b] Tên húy là Lộc Tục",),
    ("cai quản phương Nam", "nước Xích Quỷ"),
    ("[2a] Tên húy là Sùng Lãm",),
    ("Sùng Lãm, con của Kinh Dương Vương",),
    ("con gái của Đế Lai là Âu Cơ",),
    ("trăm con trai (tục truyền sinh trăm trứng)",),
    ("Ta là giống rồng, nàng là giống tiên",),
    ("50 con theo mẹ về núi",),
    ("50 con theo cha về ở miền Nam", "bản chép là về Nam Hải"),
    ("phong cho con trưởng làm Hùng Vương",),
    ("Sử thần Ngô Sĩ Liên nói", "cơ nghiệp của nước Việt", "[2b]"),
    ("[3a]", "đóng đô ở Phong Châu", "quốc hiệu là Văn Lang"),
]
for i, phrases in enumerate(anchors, 1):
    record = c["facts"][f"KT{i:02}"]
    leaf = "[1b]" if i < 3 else "[2a]" if i <= 10 else "[2a]–[2b]" if i == 11 else "[3a]"
    assert record["page"] == (3 if i < 3 else 4) and record["leaf"] == leaf
    for phrase in phrases:
        assert phrase in pages[record["page"]], (record["id"], phrase)
    assert all(record[k] for k in ("review", "book", "volume", "section", "chapter", "type", "part"))
assert "niên đại suy đoán" in pages[3] and "chú thích 7" in c["facts"]["DATE"]["leaf"]
assert c["facts"]["KT13"]["type"] == "Diễn giải giáo dục"
assert c["facts"]["GAME"]["page"] is None
for q in c["questions"].values():
    assert q["source"] in c["facts"] and 0 <= q["correct"] < len(q["choices"]), q["id"]
print("PASS KT01–KT12 source anchors, KT13 classification, dates and all question links")
