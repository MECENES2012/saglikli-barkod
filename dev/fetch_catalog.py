# -*- coding: utf-8 -*-
"""
Open Food Facts'ten gerçek Türk ürünlerini çekip geniş katalog üretir.

Makaledeki 50 örnek ürün (js/products.js) AYRI durur ve değişmez;
bu betik js/catalog.js dosyasını yazar.

Çalıştırma:  python dev/fetch_catalog.py
             python dev/fetch_catalog.py --per-cat 60
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "saglikli-barkod/1.0 (TUBITAK 2204-A research project)"
API = "https://world.openfoodfacts.org/api/v2/search"

# 5 makale kategorisi -> OFF kategori etiketleri (birden fazla olabilir)
CAT_TAGS = {
    "sut": ["en:milks", "en:dairies", "en:yogurts", "en:cheeses",
            "en:fermented-milk-products", "en:butter", "en:cream",
            "en:plain-yogurts", "en:white-cheeses", "en:yellow-cheeses",
            "en:cow-milks", "en:drinking-yogurts", "en:fromage-blanc"],
    "tahil": ["en:breads", "en:breakfast-cereals", "en:mueslis",
              "en:pastas", "en:cereals", "en:flours", "en:wheat-breads",
              "en:whole-grain-breads", "en:cereal-flakes", "en:noodles",
              "en:dried-pastas", "en:rusks", "en:crackers"],
    "atistirmalik": ["en:chocolates", "en:chocolate-bars", "en:biscuits",
                     "en:snacks", "en:candies", "en:wafers", "en:nuts",
                     "en:chips-and-crisps", "en:dried-fruits",
                     "en:milk-chocolates", "en:dark-chocolates",
                     "en:cookies", "en:crackers", "en:popcorns",
                     "en:cooked-eggs", "en:cereal-bars"],
    "icecek": ["en:sodas", "en:juices", "en:teas", "en:energy-drinks",
               "en:soft-drinks", "en:waters", "en:colas", "en:iced-teas",
               "en:fruit-juices", "en:nectars", "en:lemonades",
               "en:flavored-waters", "en:plant-based-beverages"],
    "sos": ["en:sauces", "en:canned-foods", "en:olives", "en:tomato-products",
            "en:fish-cans", "en:mayonnaises", "en:ketchups", "en:mustards",
            "en:vegetable-cans", "en:pickles", "en:tomato-sauces",
            "en:cooked-tunas", "en:legumes", "en:soups"],
}

# Anahtar kelime -> kategori (app.js'teki detectCategory ile aynı mantık)
KEYWORDS = {
    "sut": ["sut", "yogurt", "peynir", "ayran", "kefir", "labne", "kaymak",
            "tereyag", "milk", "yogurt", "cheese", "dairy", "butter", "creme"],
    "sos": ["ketcap", "ketchup", "mayonez", "mayonnaise", "hardal", "mustard",
            "konserve", "konserv", "zeytin", "olive", "ton balig", "tuna",
            "salca", "sauce", "sos"],
    "icecek": ["icecek", "kola", "cola", "gazoz", "limonata", "meyve suyu",
               "meyveli", "soda", "energy drink", "enerji icecegi", "nectar",
               "juice", "beverage", "cay", "tea", "soda"],
    "atistirmalik": ["cips", "chips", "cikolata", "chocolate", "biskuvi",
                     "biscuit", "gofret", "jelibon", "jelly", "badem",
                     "findik", "kuruyemis", "snack", "cookie", "kek",
                     "cake", "popcorn", "kraker", "wafer", "caramel"],
    "tahil": ["ekmek", "gevrek", "muesli", "muzli", "yulaf", "makarna",
              "pasta", "tahil", "cereal", "bread", "oat", "granola", "noodle"],
}

REQUIRED = ("energy-kcal_100g", "sugars_100g", "saturated-fat_100g", "salt_100g")
OPTIONAL = ("fiber_100g", "proteins_100g")

MAX_PER_CAT = int(sys.argv[sys.argv.index("--per-cat") + 1]) \
    if "--per-cat" in sys.argv else 200
MAX_PAGES = int(sys.argv[sys.argv.index("--pages") + 1]) \
    if "--pages" in sys.argv else 8
# Hız sınırı agressif ise --sleep 3 gibi büyük değer verin (503 azalır)
SLEEP = float(sys.argv[sys.argv.index("--sleep") + 1]) \
    if "--sleep" in sys.argv else 0.6


def http_get(url, timeout=30):
    """429/503 için kısa beklemeyle, 3 kez dener (hız sınırında boşa zaman kaybetmez)."""
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and attempt < 2:
                time.sleep(3 + 4 * attempt)   # 3, 7 sn
                continue
            print("  ! HTTP %s" % e.code, flush=True)
            return None
        except Exception as e:
            if attempt == 2:
                print("  ! istek başarısız:", e, flush=True)
                return None
            time.sleep(2 * (attempt + 1))
    return None


def save(all_p):
    """Katalogu anında yazar (yarıda kalırsa ilerleme kaybolmaz)."""
    out_path = os.path.join(BASE, "js", "catalog.js")
    tmp = out_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write("// Geniş ürün kataloğu - Open Food Facts'ten çekilmiştir (gerçek ürünler)\n")
        f.write("// Oluşturucu: dev/fetch_catalog.py  |  Makaledeki 50 ürün js/products.js'dedir\n")
        f.write("window.CATALOG_PRODUCTS = ")
        f.write(json.dumps(list(all_p.values()), ensure_ascii=False, indent=1))
        f.write(";\n")
    os.replace(tmp, out_path)
    return out_path


def load_existing():
    """Önceki çalıştırmadan kalan katalogu okur (birleştirme için)."""
    path = os.path.join(BASE, "js", "catalog.js")
    if not os.path.exists(path):
        return {}
    try:
        with open(path, encoding="utf-8") as f:
            txt = f.read()
        payload = txt[txt.index("["):txt.rindex("]") + 1]
        out = {}
        for p in json.loads(payload):
            # eski sürümdeki gereksiz alanları at
            out[p["code"]] = {k: v for k, v in p.items()
                              if k in ("code", "name", "brand", "quantity",
                                       "kcal", "sugar", "satFat", "salt",
                                       "fiber", "protein", "fat", "category")}
        return out
    except Exception:
        return {}


def check_digit(first12):
    s = sum((1 if i % 2 == 0 else 3) * int(d) for i, d in enumerate(first12))
    return (10 - s % 10) % 10


def valid_barcode(code):
    code = str(code or "").strip()
    if len(code) != 13 or not code.isdigit():
        return False
    return check_digit(code[:12]) == int(code[12])


def normalize(p):
    """OFF ürününü 100 g/ml bazlı ham veriye çevirir. Geçersizse None."""
    if not valid_barcode(p.get("code")):
        return None
    name = (p.get("product_name_tr") or p.get("product_name") or "").strip()
    if len(name) < 3:
        return None

    n = p.get("nutriments") or {}
    try:
        kcal = float(n.get("energy-kcal_100g"))
    except (TypeError, ValueError):
        # kJ olarak verilmişse çevir
        try:
            kcal = float(n.get("energy_100g")) / 4.184
        except (TypeError, ValueError):
            return None

    def num(key, default=None):
        try:
            return float(n.get(key))
        except (TypeError, ValueError):
            return default

    sugar = num("sugars_100g")
    sat = num("saturated-fat_100g")
    salt = num("salt_100g")
    if None in (sugar, sat, salt):
        return None
    # Tuz yerine sodyum verilmişse çevir (mg -> g)
    if salt == 0 and n.get("sodium_100g") is not None:
        salt = float(n.get("sodium_100g") or 0) * 2.5

    fiber = num("fiber_100g", 0.0) or 0.0
    prot = num("proteins_100g", 0.0) or 0.0
    fat = num("fat_100g", 0.0) or 0.0

    # Anlamsız değerleri temizle
    vals = [kcal, sugar, sat, salt, fiber, prot, fat]
    if any(v < 0 or v > 100 for v in vals):
        return None
    if kcal > 900 or sugar > 100 or sat > 100 or salt > 100:
        return None
    if kcal == 0 and prot == 0:
        return None

    brand = (p.get("brands") or "").split(",")[0].strip()
    qty = (p.get("quantity") or "").strip()

    # `categories`/`tags` yalnızca filtrelemede kullanılır, dosyada tutulmaz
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
        "_hay": (p.get("categories") or "") + " " +
                " ".join(p.get("categories_tags") or []),
    }


def detect_category(text):
    t = (text or "").lower()
    best, best_n = None, 0
    for cat in ["sut", "sos", "icecek", "atistirmalik", "tahil"]:
        n = sum(1 for kw in KEYWORDS[cat] if kw in t)
        if n > best_n:
            best, best_n = cat, n
    return best


def fetch_category(cat, tags, existing=(), checkpoint=None):
    # existing: bu kategoride zaten duran kodlar; `out` yalnızca YENİ ürünleri sayar
    seen, out = set(existing), []
    # --turkey verilirse Türk ürünleri önce çekilir (kullanıcı için öncelikli)
    country = ["en:turkey"] if "--turkey" in sys.argv else []
    combos = [(c, t) for c in (country + [None]) for t in tags]
    for ccode, tag in combos:
        if len(out) >= MAX_PER_CAT:
            break
        page = 1
        while len(out) < MAX_PER_CAT and page <= MAX_PAGES:
            params = {
                "categories_tags": tag,
                "fields": "code,product_name,product_name_tr,brands,quantity,"
                          "categories,categories_tags,nutriments",
                "page_size": 100,
                "page": page,
            }
            if ccode:
                params["countries_tags"] = ccode
            q = urllib.parse.urlencode(params)
            data = http_get(API + "?" + q)
            page += 1
            if not data:
                break
            products = data.get("products") or []
            if not products:
                break
            for raw in products:
                if len(out) >= MAX_PER_CAT:
                    break
                p = normalize(raw)
                if not p or p["code"] in seen:
                    continue
                # Kategori doğrulaması: OFF etiketi VE anahtar kelime
                hay = (p["name"] + " " + p["brand"] + " " + p.pop("_hay", "")).lower()
                if detect_category(hay) != cat:
                    continue
                seen.add(p["code"])
                out.append(p)
            if checkpoint:
                checkpoint(out)   # sayfa sayfa kaydet (yarım kalırsa kaybolmaz)
            print("    %-14s %s s%d -> %d ürün" % (cat, tag, page - 1, len(out)),
                  flush=True)
            time.sleep(SLEEP)   # hız sınırına saygı
    return out


def main():
    only = None
    if "--only" in sys.argv:
        only = sys.argv[sys.argv.index("--only") + 1].split(",")

    all_p = load_existing()
    print("Önceki katalog: %d ürün\n" % len(all_p), flush=True)
    print("Open Food Facts'ten gerçek ürünler çekiliyor…\n", flush=True)
    for cat, tags in CAT_TAGS.items():
        if only and cat not in only:
            continue
        before = len([p for p in all_p.values() if p["category"] == cat])
        if before >= MAX_PER_CAT:
            print("  %-16s atlandı (zaten dolu: %d)" % (cat, before), flush=True)
            continue
        existing = [c for c, p in all_p.items() if p["category"] == cat]

        def checkpoint(items, _cat=cat):
            # her sayfadan sonra diske yaz: zaman aşımında ilerleme kaybolmasın
            for p in items:
                p["category"] = _cat
                all_p[p["code"]] = p
            save(all_p)

        items = fetch_category(cat, tags, existing, checkpoint)
        for p in items:
            p["category"] = cat
            all_p[p["code"]] = p
        save(all_p)   # her kategoriden sonra kaydet
        print("  %-16s +%d  (toplam %d)" % (cat, len(items), len(all_p)),
              flush=True)

    total = len(all_p)
    print("\nToplam (tekil barkod): %d" % total, flush=True)
    if total < 50:
        print("UYARI: Çok az ürün çekildi, ağ bağlantısını kontrol edin.",
              flush=True)
        sys.exit(1)

    out_path = save(all_p)
    print("yazıldı: js/catalog.js  (%d ürün, %.0f KB)"
          % (total, os.path.getsize(out_path) / 1024), flush=True)


if __name__ == "__main__":
    main()
