# -*- coding: utf-8 -*-
import io
import json
import sys

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")

BASE = r"C:\Users\by\Documents\Varsayılan Proje\saglikli-barkod"
src = open(BASE + r"\js\products.js", encoding="utf-8").read()
data = json.loads(src.split("=", 1)[1].rsplit(";", 1)[0])
for p in sorted(data, key=lambda x: -x["score"]):
    print("%5.1f  %-14s %-34s %s" % (p["score"], p["category"], p["name"][:34], p["barcode"]))
print("TOPLAM", len(data))
