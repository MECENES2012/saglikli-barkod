# -*- coding: utf-8 -*-
"""
Open Food Facts'ten SU (ve hafif içecek) ürünlerini çekip js/catalog.js'e ekler.

Neden ayrı betik?
  dev/fetch_catalog.py içindeki normalize() kuralı "kcal == 0 ve protein == 0"
  olan ürünleri atar — maden/kaynak suyu tam olarak bu durumdadır (0 kcal).
  Bu betik o kuralı gevşetir, sadece su ürünlerini alır ve mevcut kataloğa
  TEKrar etmeyecek şekilde birleştirir.

Çalıştırma:  python dev/add_water.py
             python dev/add_water.py --target 80 --pages 3
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "saglikli-barkod/1.0 (TUBITAK 2204-A research project)"
API = "https://world.openfoodfacts.org/api/v2/search"

TARGET = int(sys.argv[sys.argv.index("--target") + 1]) if "--target" in sys.argv else 60
PAGES = int(sys.argv[sys.argv.index("--pages") + 1]) if "--pages" in sys.argv else 3
SLEEP = float(sys.argv[sys.argv.index("--sleep") + 1]) if "--sleep" in sys.argv else 0.8

WATER_WORDS = ("water", "waters", "su", "suyu", "eau", "mineral", "kaynak suyu",
               "maden suyu", "doğal su", "sparkling", "still", "doğal kaynak")
TR_HINTS = ("türk", "turkiye", "türkiye", "erikli", "sırma", "sırm", "pınar", "pinar",
            "damla", "beypazar", "çamlıca", "camlica", "kuşadası", "kusadasi",
            "uludağ", "uludag", "kızılay", "kizilay", "hayat", "safa", "nestle",
            "sani", "yağmur", "yagmur", "kavaklı", "kavakli")


def http_get(url, timeout=30):
    """429/503 için beklemeyle 3 deneme (hız sınırında sabırlı)."""
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and attempt < 2:
                time.sleep(3 + 4 * attempt)
                continue
            print("  ! HTTP %s" % e.code, flush=True)
            return None
        except Exception as e:
            if attempt == 2:
                print("  ! istek başarısız:", e, flush=True)
                return None
            time.sleep(2 * (attempt + 1))
    return None


def check_digit(first12):
    s = sum((1 if i % 2 == 0 else 3) * int(d) for i, d in enumerate(first12))
    return (10 - s % 10) % 10


def valid_barcode(code):
    code = str(code or "").strip()
    if len(code) != 13 or not code.isdigit():
        return False
    return check_digit(code[:12]) == int(code[12])


def num(n, key, default=0.0):
    try:
        return float(n.get(key))
    except (TypeError, ValueError):
        return default


def normalize(p):
    """Su ürününü katalog kaydına çevirir. Değilse None."""
    if not valid_barcode(p.get("code")):
        return None
    name = (p.get("product_name_tr") or p.get("product_name") or "").strip()
    if len(name) < 3:
        return None

    cats = (p.get("categories") or "") + " " + " ".join(p.get("categories_tags") or [])
    hay = (name + " " + (p.get("brands") or "") + " " + cats).lower()
    if not any(w in hay for w in WATER_WORDS):
        return None

    n = p.get("nutriments") or {}
    try:
        kcal = float(n.get("energy-kcal_100g"))
    except (TypeError, ValueError):
        try:
            kcal = float(n.get("energy_100g")) / 4.184
        except (TypeError, ValueError):
            kcal = 0.0          # su çoğu kayıtta enerji girilmez -> 0

    sugar = num(n, "sugars_100g", 0.0)
    sat = num(n, "saturated-fat_100g", 0.0)
    salt = num(n, "salt_100g", None)
    if salt is None:
        salt = num(n, "sodium_100g", 0.0) * 2.5
    fiber = num(n, "fiber_100g", 0.0)
    prot = num(n, "proteins_100g", 0.0)
    fat = num(n, "fat_100g", 0.0)

    vals = [kcal, sugar, sat, salt, fiber, prot, fat]
    if any(v < 0 or v > 100 for v in vals):
        return None
    # Su/ıslak içecek dışına taşan kayıtları ele (gazlı su hafif şeker içerebilir)
    if kcal > 80 or sugar > 20 or fat > 5 or prot > 5:
        return None

    brand = (p.get("brands") or "").split(",")[0].strip()
    qty = (p.get("quantity") or "").strip()

    return {
        "code": str(p["code"]),
        "name": name,
        "brand": brand,
        "quantity": qty,
        "kcal": round(kcal, 1),
        "sugar": round(sugar, 1),
        "satFat": round(sat, 1),
        "salt": round(salt, 2),
        "fiber": round(fiber, 1),
        "protein": round(prot, 1),
        "fat": round(fat, 1),
        "category": "icecek",
        "_tr": str(p["code"]).startswith("869") or bool(re.search(r"[çğıöşüÇĞİÖŞÜ]", name + " " + brand))
               or any(h in hay for h in TR_HINTS),
    }


def load_existing():
    path = os.path.join(BASE, "js", "catalog.js")
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        txt = f.read()
    payload = txt[txt.index("["):txt.rindex("]") + 1]
    out = {}
    for p in json.loads(payload):
        out[p["code"]] = {k: v for k, v in p.items()
                          if k in ("code", "name", "brand", "quantity", "kcal",
                                   "sugar", "satFat", "salt", "fiber", "protein",
                                   "fat", "category")}
    return out


def save(all_p):
    out_path = os.path.join(BASE, "js", "catalog.js")
    tmp = out_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write("// Geniş ürün kataloğu - Open Food Facts'ten çekilmiştir (gerçek ürünler)\n")
        f.write("// Oluşturucu: dev/fetch_catalog.py + dev/add_water.py  |  "
                "Makaledeki 50 ürün js/products.js'dedir\n")
        f.write("window.CATALOG_PRODUCTS = ")
        f.write(json.dumps(list(all_p.values()), ensure_ascii=False, indent=1))
        f.write(";\n")
    os.replace(tmp, out_path)
    return out_path


def fetch_waters(ccode):
    """Bir ülke filtresiyle su ürünlerini sayfa sayfa çeker."""
    out = []
    for page in range(1, PAGES + 1):
        if len(out) >= TARGET:
            break
        params = {
            "categories_tags": "en:waters",
            "fields": "code,product_name,product_name_tr,brands,quantity,"
                      "categories,categories_tags,nutriments",
            "page_size": 100,
            "page": page,
            "sort_by": "popularity_key",
        }
        if ccode:
            params["countries_tags"] = ccode
        data = http_get(API + "?" + urllib.parse.urlencode(params))
        if not data:
            break
        products = data.get("products") or []
        if not products:
            break
        for raw in products:
            p = normalize(raw)
            if p:
                out.append(p)
        print("    %s sayfa %d -> toplam %d su ürünü" % (ccode or "tüm dünya", page, len(out)),
              flush=True)
        time.sleep(SLEEP)
    return out


def main():
    all_p = load_existing()
    before = len(all_p)
    print("Mevcut katalog: %d ürün\n" % before, flush=True)

    tr = fetch_waters("en:turkey")
    print("  Türkiye: %d" % len(tr), flush=True)

    world = []
    if len(tr) < TARGET:
        world = fetch_waters(None)
        print("  Dünya:   %d" % len(world), flush=True)

    # Türk ürünler önce gelsin, sonra dünya; tekrarsız
    ordered, seen = [], set(all_p.keys())
    pool = sorted(tr, key=lambda x: not x.get("_tr", False)) + \
        sorted(world, key=lambda x: not x.get("_tr", False))
    for p in pool:
        if p["code"] in seen:
            continue
        seen.add(p["code"])
        rec = {k: v for k, v in p.items() if k != "_tr"}   # yardımcı alan dosyaya girmez
        ordered.append(rec)
        all_p[rec["code"]] = rec

    out_path = save(all_p)
    print("\n+ %d su ürünü eklendi (toplam %d ürün, %.0f KB)"
          % (len(ordered), len(all_p), os.path.getsize(out_path) / 1024), flush=True)
    for p in ordered[:15]:
        print("   %-14s %-38s %s" % (p["code"], p["name"][:38], p["brand"]), flush=True)
    if len(ordered) > 15:
        print("   … ve %d ürün daha" % (len(ordered) - 15), flush=True)

    if not ordered:
        print("UYARI: hiç yeni su ürünü eklenemedi (ağ/APIO kısıtı olabilir).", flush=True)
        sys.exit(1)


if __name__ == "__main__":
    main()
