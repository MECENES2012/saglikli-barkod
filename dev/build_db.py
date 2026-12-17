# -*- coding: utf-8 -*-
"""
TÜBİTAK 2204-A projesinin web uygulaması için:
  1) Makaledeki 5 kategoride 50 paketli ürünün örnek yerel veri tabanını üretir.
  2) Makaledeki Sağlık Skoru formülünün katsayılarını, Tablo 2'deki
     kategori ortalamalarına en yakından olacak şekilde ayarlar.
  3) js/config.js ve js/products.js dosyalarını yazar.

Çalıştırma:  python dev/build_db.py
"""
import json
import os

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Makale - Tablo 2 hedef kategori ortalamaları
TARGETS = {
    "sut": 74.5,
    "tahil": 61.2,
    "atistirmalik": 28.4,
    "icecek": 32.0,
    "sos": 53.8,
}

CATEGORIES = {
    "sut": "Süt ve Süt Ürünleri",
    "tahil": "Tahıl ve Kahvaltılık Gevrekler",
    "atistirmalik": "Paketli Atıştırmalıklar",
    "icecek": "Gazlı ve Meyveli İçecekler",
    "sos": "Hazır Soslar ve Konserveler",
}

# Her ürün: (ad, marka, kategori, kcal, şeker(g), doymuş yağ(g), tuz(g),
#             diyet lifi(g), protein(g), toplam yağ(g), miktar)
# Değerler 100 gram / 100 mililitre bazındadır (makaledeki gibi).
PRODUCTS_RAW = [
    # --- Süt ve Süt Ürünleri ---
    ("Tam Yağlı Süt", "Sütaş", "sut", 62, 4.7, 1.9, 0.10, 0.0, 3.2, 3.5, "1 L"),
    ("Yarım Yağlı Süt", "Sütaş", "sut", 46, 5.0, 1.0, 0.10, 0.0, 3.4, 1.5, "1 L"),
    ("Sade Yoğurt", "Sütaş", "sut", 72, 4.5, 1.9, 0.12, 0.0, 3.5, 3.5, "1 kg"),
    ("Çilekli Meyveli Yoğurt", "Sütaş", "sut", 98, 12.5, 1.5, 0.12, 0.3, 3.0, 2.5, "400 g"),
    ("Sade Kefir", "Sütaş", "sut", 63, 4.7, 1.0, 0.12, 0.0, 3.3, 3.5, "1 L"),
    ("Ayran", "Sütaş", "sut", 38, 3.5, 0.6, 0.40, 0.0, 2.9, 1.8, "300 ml"),
    ("Az Yağlı Süzme Peynir", "Eski Gıda", "sut", 98, 3.0, 1.5, 0.50, 0.0, 11.0, 5.0, "250 g"),
    ("Taze Beyaz Peynir", "Sütaş", "sut", 210, 3.0, 6.0, 4.50, 0.0, 14.0, 17.0, "500 g"),
    ("Laktozsuz Süt", "Sütaş", "sut", 62, 0.0, 1.9, 0.10, 0.0, 3.2, 3.5, "1 L"),
    ("Çikolatalı Süt", "Sütaş", "sut", 96, 10.5, 1.0, 0.15, 0.0, 3.0, 2.5, "250 ml"),

    # --- Tahıl ve Kahvaltılık Gevrekler ---
    ("Mısır Gevreği", "Kellogg's", "tahil", 378, 8.0, 0.5, 1.20, 3.0, 7.5, 1.0, "375 g"),
    ("Yulaf Ezmesi", "Quaker", "tahil", 379, 1.0, 0.7, 0.02, 10.0, 13.0, 7.0, "500 g"),
    ("Kuru Üzümlü Granola", "Nestlé", "tahil", 459, 16.0, 4.0, 0.30, 7.0, 10.0, 16.0, "400 g"),
    ("Çikolatalı Kahvaltı Gevreği", "Kellogg's", "tahil", 395, 14.0, 3.5, 0.80, 4.0, 7.0, 5.0, "300 g"),
    ("Klasik Müsli", "Dr. Oetker", "tahil", 360, 12.0, 1.5, 0.20, 6.0, 9.0, 4.0, "450 g"),
    ("Tam Buğday Ekmeği", "Eti", "tahil", 250, 4.0, 0.7, 1.00, 6.0, 9.0, 3.5, "400 g"),
    ("Buğday Gevreği", "Kellogg's", "tahil", 360, 6.0, 0.4, 0.90, 6.0, 11.0, 1.5, "420 g"),
    ("Kakaolu Mısır Gevreği", "Ülker", "tahil", 400, 16.0, 3.0, 1.00, 3.0, 6.0, 4.0, "300 g"),
    ("Yulaf Bar (Kuru Üzümlü)", "Eti", "tahil", 420, 20.0, 5.0, 0.30, 5.0, 8.0, 14.0, "6x35 g"),
    ("Tam Buğday Makarna (Kuru)", "Barilla", "tahil", 350, 3.0, 0.5, 0.02, 10.0, 14.0, 1.5, "500 g"),

    # --- Paketli Atıştırmalıklar ---
    ("Tuzlu Patates Cipsi", "Lay's", "atistirmalik", 536, 0.5, 3.2, 1.30, 4.0, 6.0, 33.0, "100 g"),
    ("Çıtır Mısır Cipsi", "Doritos", "atistirmalik", 480, 2.0, 4.0, 1.50, 3.0, 6.0, 24.0, "150 g"),
    ("Sütlü Çikolata", "Ülker", "atistirmalik", 550, 55.0, 21.0, 0.25, 2.0, 6.0, 35.0, "80 g"),
    ("%70 Bitter Çikolata", "Ülker", "atistirmalik", 546, 30.0, 21.0, 0.10, 11.0, 7.5, 31.0, "70 g"),
    ("Tahıllı Bisküvi", "Eti", "atistirmalik", 480, 30.0, 14.0, 1.00, 2.0, 6.0, 21.0, "150 g"),
    ("Çikolatalı Gofret", "Ülker", "atistirmalik", 540, 35.0, 18.0, 0.60, 3.0, 7.0, 30.0, "12x27 g"),
    ("Kavrulmuş Tuzlu Badem", "Tadım", "atistirmalik", 579, 4.0, 4.0, 0.50, 12.0, 21.0, 50.0, "150 g"),
    ("Tuzlu Patlamış Mısır", "Popcorn", "atistirmalik", 480, 1.0, 3.0, 0.80, 5.0, 7.0, 22.0, "300 g"),
    ("Tuzlu Çıtır Kraker", "Ülker", "atistirmalik", 500, 5.0, 10.0, 2.00, 2.0, 7.0, 26.0, "200 g"),
    ("Meyveli Jelibon", "Haribo", "atistirmalik", 350, 70.0, 0.0, 0.10, 0.0, 4.0, 0.0, "450 g"),

    # --- Gazlı ve Meyveli İçecekler ---
    ("Kola", "Coca-Cola", "icecek", 42, 10.6, 0.0, 0.02, 0.0, 0.0, 0.0, "330 ml"),
    ("Gazoz", "Şirin", "icecek", 44, 11.0, 0.0, 0.01, 0.0, 0.0, 0.0, "330 ml"),
    ("Limonata", "Cappy", "icecek", 45, 11.0, 0.0, 0.02, 0.0, 0.0, 0.0, "1 L"),
    ("Şeftalili Meyveli İçecek", "Cappy", "icecek", 44, 10.5, 0.0, 0.03, 0.0, 0.0, 0.0, "1 L"),
    ("Portakallı Nektar", "Cappy", "icecek", 54, 12.5, 0.0, 0.01, 0.8, 0.5, 0.0, "1 L"),
    ("Şeftalili Buzlu Çay", "Lipton", "icecek", 30, 7.2, 0.0, 0.03, 0.0, 0.0, 0.0, "330 ml"),
    ("Enerji İçeceği", "Red Bull", "icecek", 112, 11.0, 0.0, 0.04, 0.0, 0.0, 0.0, "250 ml"),
    ("Portakallı Gazoz", "Şirin", "icecek", 45, 11.5, 0.0, 0.02, 0.0, 0.0, 0.0, "330 ml"),
    ("Kola", "Pepsi", "icecek", 42, 10.6, 0.0, 0.03, 0.0, 0.0, 0.0, "330 ml"),
    ("Meyveli Soda", "Sırma", "icecek", 35, 8.5, 0.0, 0.02, 0.0, 0.0, 0.0, "250 ml"),

    # --- Hazır Soslar ve Konserveler ---
    ("Domates Salçası", "Tat", "sos", 74, 5.0, 0.1, 2.50, 3.0, 4.0, 0.5, "700 g"),
    ("Ketçap", "Ülker", "sos", 112, 22.0, 0.1, 2.60, 1.0, 1.0, 0.5, "600 g"),
    ("Mayonez", "Torku", "sos", 680, 3.0, 4.5, 1.20, 0.0, 1.0, 72.0, "400 g"),
    ("Hardal", "Ülker", "sos", 60, 4.0, 0.1, 2.50, 2.0, 4.0, 4.0, "200 g"),
    ("Siyah Zeytin (Konserve)", "Dimes", "sos", 145, 0.5, 1.5, 5.00, 4.0, 1.0, 15.0, "300 g"),
    ("Ton Balığı (Suda)", "Dardanel", "sos", 116, 0.0, 1.0, 1.00, 0.0, 26.0, 1.0, "2x160 g"),
    ("Mısır Konservesi", "Dimes", "sos", 86, 3.0, 0.2, 0.60, 2.5, 3.0, 1.0, "400 g"),
    ("Bezelye Konservesi", "Dimes", "sos", 55, 2.5, 0.1, 0.60, 3.5, 3.5, 0.5, "400 g"),
    ("Soya Sosu", "Kikkoman", "sos", 60, 4.0, 0.1, 10.00, 1.0, 6.0, 0.5, "250 ml"),
    ("Barbekü Sos", "Bizim", "sos", 120, 25.0, 0.1, 2.20, 1.0, 1.0, 0.5, "300 ml"),
]

# --------------------------------------------------------------------------
# Sağlık Skoru:  S = 100 - (w1·Pşeker + w2·PdoymuşYağ + w3·Ptuz + w4·Penerji)
#                          + (w5·Plif + w6·Pprotein)      [0..100]
#
# P değerleri 100 g/ml bazında DSÖ (WHO) referans eşiklerine göre 0-100'e
# normalize edilir:
#   * şeker: 100 g/ml'de şekerLow altındaki değer cezalandırılmaz (DSÖ'nün
#     "serbest şeker" tanımı gereği sütteki laktoz serbest şeker sayılmaz),
#     sugarHigh'da 100 puana ulaşır. İçecekler sıvı şeker nedeniyle daha katı
#     değerlendirilir (Nutri-Score'daki gibi) - günlük referans 50 g.
#   * doymuş yağ: 10 g/100 g -> 100 puan (DSÖ günlük ~20 g'in yarısı)
#   * tuz:       3 g/100 g  -> 100 puan (DSÖ günlük 5 g'in %60'ı)
#   * enerji:    100 kcal -> 0 puan, 500 kcal -> 100 puan (doğrusal)
#   * lif:       10 g/100 g -> 100 puan (ödül)  - DSÖ günlük 25 g
#   * protein:   25 g/100 g -> 100 puan (ödül)  - DSÖ günlük 50 g
# --------------------------------------------------------------------------
SCALES = {
    "sugarLow": 5.0,        # gıda: 100 g'de 5 g altı şeker cezalandırılmaz
    "sugarHigh": 30.0,      # gıda: 100 g'de 30 g şeker -> 100 puan
    "drinkSugarLow": 3.0,   # içecek: 100 ml'de 3 g altı şeker cezalandırılmaz
    "drinkSugarHigh": 15.0, # içecek: 100 ml'de 15 g şeker -> 100 puan
    "satFat": 10.0,         # 100 g'de 10 g doymuş yağ -> 100 puan
    "salt": 3.0,            # 100 g'de 3 g tuz -> 100 puan
    "energyLow": 100,       # 100 kcal/100 g -> 0 puan
    "energyHigh": 500,      # 500 kcal/100 g -> 100 puan
    "fiber": 10.0,          # 100 g'de 10 g lif -> 100 puan
    "protein": 25.0,        # 100 g'de 25 g protein -> 100 puan
}


def clamp(x, lo=0.0, hi=100.0):
    return max(lo, min(hi, x))


def parts(p):
    """(şeker, doymuş yağ, tuz, enerji, lif, protein) 0-100 bileşen puanları."""
    cat, kcal, sug, sat, salt, fib, prot = p[2], p[3], p[4], p[5], p[6], p[7], p[8]
    if cat == "icecek":
        low, high = SCALES["drinkSugarLow"], SCALES["drinkSugarHigh"]
    else:
        low, high = SCALES["sugarLow"], SCALES["sugarHigh"]
    return (
        100.0 * clamp((sug - low) / (high - low)),
        100.0 * min(1.0, sat / SCALES["satFat"]),
        100.0 * min(1.0, salt / SCALES["salt"]),
        clamp((kcal - SCALES["energyLow"]) /
              (SCALES["energyHigh"] - SCALES["energyLow"]) * 100.0),
        100.0 * min(1.0, fib / SCALES["fiber"]),
        100.0 * min(1.0, prot / SCALES["protein"]),
    )


def score(p, w):
    ps = parts(p)
    neg = w[0] * ps[0] + w[1] * ps[1] + w[2] * ps[2] + w[3] * ps[3]
    pos = w[4] * ps[4] + w[5] * ps[5]
    return clamp(100.0 - neg + pos)


def category_avg(w):
    sums, counts = {}, {}
    for p in PRODUCTS_RAW:
        sums[p[2]] = sums.get(p[2], 0.0) + score(p, w)
        counts[p[2]] = counts.get(p[2], 0) + 1
    return {k: sums[k] / counts[k] for k in sums}


BOUNDS = [
    (0.85, 1.35),   # şeker
    (0.55, 0.95),   # doymuş yağ
    (0.55, 0.95),   # tuz
    (0.22, 0.42),   # enerji
    (0.18, 0.35),   # lif
    (0.22, 0.40),   # protein
]

# Sağduyu kısıtları: ürün başına izlenen skor aralıkları (makalenin bulgularıyla
# uyumlu olması için). İhlal edilirse amaç fonksiyonuna ağır ceza eklenir.
SANITY = {
    "Tam Yağlı Süt": (75, 100),
    "Yarım Yağlı Süt": (75, 100),
    "Sade Yoğurt": (75, 100),
    "Çilekli Meyveli Yoğurt": (45, 80),
    "Sade Kefir": (75, 100),
    "Ayran": (75, 100),
    "Az Yağlı Süzme Peynir": (70, 100),
    "Taze Beyaz Peynir": (0, 45),
    "Laktozsuz Süt": (75, 100),
    "Çikolatalı Süt": (50, 80),
    "Mısır Gevreği": (40, 80),
    "Yulaf Ezmesi": (85, 100),
    "Kuru Üzümlü Granola": (20, 65),
    "Çikolatalı Kahvaltı Gevreği": (10, 60),
    "Klasik Müsli": (45, 85),
    "Tam Buğday Ekmeği": (65, 100),
    "Buğday Gevreği": (65, 100),
    "Kakaolu Mısır Gevreği": (0, 55),
    "Yulaf Bar (Kuru Üzümlü)": (0, 60),
    "Tam Buğday Makarna (Kuru)": (85, 100),
    "Tuzlu Patates Cipsi": (10, 55),
    "Çıtır Mısır Cipsi": (5, 50),
    "Sütlü Çikolata": (0, 30),
    "%70 Bitter Çikolata": (0, 40),
    "Tahıllı Bisküvi": (0, 45),
    "Çikolatalı Gofret": (0, 45),
    "Kavrulmuş Tuzlu Badem": (55, 90),
    "Tuzlu Patlamış Mısır": (30, 70),
    "Tuzlu Çıtır Kraker": (0, 45),
    "Meyveli Jelibon": (0, 30),
    "Kola": (20, 55),
    "Gazoz": (15, 55),
    "Limonata": (15, 55),
    "Şeftalili Meyveli İçecek": (20, 60),
    "Portakallı Nektar": (25, 70),
    "Şeftalili Buzlu Çay": (45, 85),
    "Enerji İçeceği": (10, 55),
    "Portakallı Gazoz": (10, 55),
    "Meyveli Soda": (35, 75),
    "Domates Salçası": (30, 75),
    "Ketçap": (0, 35),
    "Mayonez": (0, 35),
    "Hardal": (40, 85),
    "Siyah Zeytin (Konserve)": (15, 55),
    "Ton Balığı (Suda)": (80, 100),
    "Mısır Konservesi": (80, 100),
    "Bezelye Konservesi": (85, 100),
    "Soya Sosu": (0, 40),
    "Barbekü Sos": (0, 40),
}

# Makaledeki kategori sıralaması: süt > tahıl > sos > içecek > atıştırmalık
ORDER = ["sut", "tahil", "sos", "icecek", "atistirmalik"]


def error(w):
    avg = category_avg(w)
    e = sum((avg[k] - TARGETS[k]) ** 2 for k in TARGETS)
    # sağduyu ihlalleri
    for p in PRODUCTS_RAW:
        lim = SANITY.get(p[0])
        if lim is None:
            continue
        lo, hi = lim
        s = score(p, w)
        if s < lo:
            e += 600 * (lo - s) ** 2
        elif s > hi:
            e += 600 * (s - hi) ** 2
    # kategori sıralaması ihlalleri
    for i in range(len(ORDER) - 1):
        gap = avg[ORDER[i]] - avg[ORDER[i + 1]]
        if gap < 6:
            e += 300 * (6 - gap) ** 2
    return e


def tune():
    best = [1.00, 0.70, 0.70, 0.30, 0.25, 0.30]
    best_err = error(best)
    step = 0.15
    while step > 0.003:
        improved = False
        for i in range(len(best)):
            for delta in (step, -step):
                cand = best[:]
                cand[i] = max(BOUNDS[i][0], min(BOUNDS[i][1], cand[i] + delta))
                e = error(cand)
                if e < best_err - 1e-9:
                    best, best_err = cand, e
                    improved = True
        if not improved:
            step *= 0.6
    return best, best_err


def main():
    w, err = tune()
    avg = category_avg(w)
    print("Ağırlıklar (w1..w6):", [round(x, 3) for x in w])
    print("Hata (SSE):", round(err, 2))
    print()
    print(f"{'Kategori':34} {'Hedef':>7} {'Model':>7} {'Fark':>7}")
    for k in TARGETS:
        print(f"{CATEGORIES[k]:34} {TARGETS[k]:7.1f} {avg[k]:7.1f} {avg[k]-TARGETS[k]:+7.1f}")
    gen_t = sum(TARGETS.values()) / len(TARGETS)
    gen_m = sum(avg.values()) / len(avg)
    print(f"{'GENEL ORTALAMA':34} {gen_t:7.1f} {gen_m:7.1f} {gen_m-gen_t:+7.1f}")

    # Sağduyu kontrolü (algoritmanın hikâyesi doğru mu?)
    print("\nKontrol puanları (ihlaller ve örnekler):")
    key = {"Tam Yağlı Süt", "Kola", "Tuzlu Patates Cipsi", "Yulaf Ezmesi",
           "Ton Balığı (Suda)", "Sütlü Çikolata", "Sade Yoğurt", "Mayonez"}
    for p in PRODUCTS_RAW:
        lo, hi = SANITY.get(p[0], (0, 100))
        s = score(p, w)
        ihlal = not (lo <= s <= hi)
        if ihlal or p[0] in key:
            mark = "İHLAL" if ihlal else "  ok "
            print(f"  [{mark}] {p[0]:26} {s:5.1f}  (beklenen {lo}-{hi})")

    # ---- Barkod üretimi (geçerli EAN-13 sağlama biti) ----
    def check_digit(first12):
        s = sum((1 if i % 2 == 0 else 3) * int(d) for i, d in enumerate(first12))
        return (10 - s % 10) % 10

    prefix = {
        "sut": "8690504",
        "tahil": "8690632",
        "atistirmalik": "8690637",
        "icecek": "8690521",
        "sos": "8690574",
    }
    counters = {k: 10000 for k in prefix}

    products = []
    for idx, p in enumerate(PRODUCTS_RAW):
        name, brand, cat, kcal, sug, sat, salt, fib, prot, fat, qty = p
        counters[cat] += 1
        first12 = prefix[cat] + str(counters[cat])   # 7 + 5 = 12 hane
        barcode = first12 + str(check_digit(first12))
        w_parts = parts(p)
        products.append({
            "barcode": barcode,
            "name": name,
            "brand": brand,
            "category": cat,
            "quantity": qty,
            "per100": {
                "energy": kcal,
                "fat": fat,
                "satFat": sat,
                "sugar": sug,
                "salt": salt,
                "fiber": fib,
                "protein": prot,
            },
            "score": round(score(p, w), 1),
            "components": {
                "sugar": round(w_parts[0], 1),
                "satFat": round(w_parts[1], 1),
                "salt": round(w_parts[2], 1),
                "energy": round(w_parts[3], 1),
                "fiber": round(w_parts[4], 1),
                "protein": round(w_parts[5], 1),
            },
            "source": "local",
        })

    config = {
        "algorithm": "S = 100 - (w1·Pşeker + w2·PdoymuşYağ + w3·Ptuz + w4·Penerji) + (w5·Plif + w6·Pprotein)",
        "scales": SCALES,
        "weights": {
            "sugar": round(w[0], 3),
            "satFat": round(w[1], 3),
            "salt": round(w[2], 3),
            "energy": round(w[3], 3),
            "fiber": round(w[4], 3),
            "protein": round(w[5], 3),
        },
        "dailyRefs": {
            "energy": 2000, "sugar": 50, "satFat": 20, "salt": 5,
            "fiber": 25, "protein": 50,
        },
        "bands": [
            {"min": 90, "label": "Çok İyi", "key": "excellent"},
            {"min": 75, "label": "İyi", "key": "good"},
            {"min": 50, "label": "Orta", "key": "medium"},
            {"min": 25, "label": "Zayıf", "key": "poor"},
            {"min": 0, "label": "Çok Zayıf", "key": "bad"},
        ],
        "categories": CATEGORIES,
        "targets": TARGETS,
    }

    os.makedirs(os.path.join(BASE, "js"), exist_ok=True)
    with open(os.path.join(BASE, "js", "config.js"), "w", encoding="utf-8") as f:
        f.write("// Bu dosya dev/build_db.py tarafından üretilmiştir. Elle değiştirmeyin.\n")
        f.write("window.SCORE_CONFIG = ")
        f.write(json.dumps(config, ensure_ascii=False, indent=2))
        f.write(";\n")

    with open(os.path.join(BASE, "js", "products.js"), "w", encoding="utf-8") as f:
        f.write("// Yerel örnek veri tabanı - 50 paketli ürün (makaledeki test örnekleminin karşılığı)\n")
        f.write("// Bu dosya dev/build_db.py tarafından üretilmiştir.\n")
        f.write("window.LOCAL_PRODUCTS = ")
        f.write(json.dumps(products, ensure_ascii=False, indent=2))
        f.write(";\n")

    # Tablo 2 benzeri özet (app.js'in Bulgular ekranı için)
    summary = []
    for k in TARGETS:
        items = [x for x in products if x["category"] == k]
        summary.append({
            "category": k,
            "n": len(items),
            "avgScore": round(sum(x["score"] for x in items) / len(items), 1),
        })
    with open(os.path.join(BASE, "js", "summary.js"), "w", encoding="utf-8") as f:
        f.write("// Yerel veri tabanından hesaplanan özet (dev/build_db.py ile üretilir)\n")
        f.write("window.LOCAL_SUMMARY = ")
        f.write(json.dumps(summary, ensure_ascii=False, indent=2))
        f.write(";\n")

    print("\nyazıldı: js/config.js, js/products.js, js/summary.js")


if __name__ == "__main__":
    main()
