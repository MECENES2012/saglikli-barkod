# -*- coding: utf-8 -*-
"""
Tüm ürünler için İÇİNDEKİLER metnini Open Food Facts'ten çekip
js/ingredients.js dosyasını üretir.

Neden?
  Tarayıcıdan tek tek istek atmak hız sınırına (429/503) takılıyor ve
  "İçindekiler indirilemiyor" hatası çıkıyordu. Metinler bir kez indirilip
  yerel dosyaya yazılır; uygulama açılışta hepsini belleğe alır,
  ağ olmadan gösterir.

Kapsam:
  - js/catalog.js  -> 2.100+ gerçek ürün (OFF'dan çekilir)
  - js/products.js -> makaledeki 50 sentetik ürün (OFF'da yoktur,
                      bu yüzden aşağıdaki PAPER_INGREDIENTS sözlüğü kullanılır;
                      products.js DOSYASI HİÇ DEĞİŞTİRİLMEZ)

Çalıştırma:
  python dev/fetch_ingredients.py
  python dev/fetch_ingredients.py --workers 4 --sleep 0.2
Kesinti olursa dev/ingredients_state.json kontrol noktasından devam eder.
"""
import io
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "saglikli-barkod/1.0 (TUBITAK 2204-A research project)"
PRODUCT_URL = "https://world.openfoodfacts.org/api/v2/product/%s.json?fields=code,ingredients_text,ingredients_text_tr,ingredients_text_en"

WORKERS = int(sys.argv[sys.argv.index("--workers") + 1]) if "--workers" in sys.argv else 4
SLEEP = float(sys.argv[sys.argv.index("--sleep") + 1]) if "--sleep" in sys.argv else 0.2
STATE = os.path.join(BASE, "dev", "ingredients_state.json")
OUT = os.path.join(BASE, "js", "ingredients.js")

# ---------------------------------------------------------------- makale 50 --
# js/products.js değişmez; içerikleri burada tanımlanır.
PAPER_INGREDIENTS = {
    # --- süt / süt ürünleri ---
    "8690504100010": "Pastörize inek sütü",
    "8690504100027": "Pastörize inek sütü",
    "8690504100034": "Pastörize inek sütü, yoğurt kültürü (Lactobacillus bulgaricus, Streptococcus thermophilus)",
    "8690504100041": "Pastörize inek sütü, yoğurt kültürü, şeker, çilek (%8), meyve konsantresi, aroma verici",
    "8690504100058": "Pastörize inek sütü, kefir mantarı (kefir graneleri)",
    "8690504100065": "Yoğurt, su, tuz",
    "8690504100072": "Pastörize inek sütü, tuz, kültür, kalsiyum klorür",
    "8690504100089": "Pastörize inek sütü, tuz, kültür, maya (rennet)",
    "8690504100096": "Pastörize inek sütü, laktaz enzimi",
    "8690504100102": "Pastörize inek sütü, şeker, kakao, aroma verici",
    # --- tahıllar ---
    "8690632100012": "Mısır, şeker, malt aroması, tuz, vitaminler (C, B1, B3, B6, B9), demir",
    "8690632100029": "Yulaf (%100)",
    "8690632100036": "Yulaf (%55), şeker, ayçiçek yağı, kuru üzüm (%15), pirinç gevreği, bal, tuz, aroma verici",
    "8690632100043": "Mısır, şeker, kakao (%4), ayçiçek yağı, tuz, aroma verici, vitaminler",
    "8690632100050": "Yulaf (%60), buğday gevreği, kuru üzüm, fındık, şeker, bal, tuz",
    "8690632100067": "Tam buğday unu (%100), su, tuz, maya",
    "8690632100074": "Buğday unu, şeker, malt aroması, tuz, vitaminler",
    "8690632100081": "Mısır, şeker, kakao, tuz, aroma verici, vitaminler",
    "8690632100098": "Yulaf (%45), şeker, kuru üzüm (%20), ayçiçek yağı, bal, aroma verici",
    "8690632100104": "Tam buğday unu (%100), su",
    # --- atıştırmalık ---
    "8690637100017": "Patates, ayçiçek yağı, tuz",
    "8690637100024": "Mısır, ayçiçek yağı, tuz, şeker, aroma verici (çedar peyniri)",
    "8690637100031": "Şeker, süt tozu, kakao yağı, kakao kütlesi, ayçiçek yağı, emülgatör (soya lesitini), aroma verici",
    "8690637100048": "Kakao kütlesi, şeker, kakao yağı, emülgatör (soya lesitini), aroma verici",
    "8690637100055": "Buğday unu, şeker, ayçiçek yağı, tahıl (%20), tuz, kabartma tozu, aroma verici",
    "8690637100062": "Buğday unu, şeker, ayçiçek yağı, kakao, süt tozu, tuz, aroma verici",
    "8690637100079": "Badem (%98), tuz",
    "8690637100086": "Mısır, ayçiçek yağı, tuz",
    "8690637100093": "Buğday unu, ayçiçek yağı, tuz, maya, şeker",
    "8690637100109": "Şeker, şeker şurubu, jelatin, asitlik düzenleyici (sitrik asit), aroma verici, renk vericiler, glazing ajanı",
    # --- içecekler ---
    "8690521100017": "Su, şeker, karbondioksit, karamel renk verici, asitlik düzenleyici (fosforik asit), doğal aroma vericiler, kafein",
    "8690521100024": "Su, şeker, karbondioksit, asitlik düzenleyici (sitrik asit), aroma verici",
    "8690521100031": "Su, şeker, limon suyu konsantresi, asitlik düzenleyici (sitrik asit), aroma verici, C vitamini",
    "8690521100048": "Su, şeker, şeftali suyu konsantresi (%10), asitlik düzenleyici, aroma verici, C vitamini",
    "8690521100055": "Su, şeker, portakal suyu (%25), asitlik düzenleyici (sitrik asit), C vitamini, aroma verici",
    "8690521100062": "Su, şeker, şeftali suyu konsantresi, çay ekstraktı, asitlik düzenleyici, aroma verici",
    "8690521100079": "Su, şeker, glukoz, kafein, taurin, inositol, vitaminler (B3, B5, B6, B12), aroma verici, asitlik düzenleyici",
    "8690521100086": "Su, şeker, karbondioksit, portakal aroma verici, asitlik düzenleyici (sitrik asit)",
    "8690521100093": "Su, şeker, karbondioksit, karamel renk verici, asitlik düzenleyici (fosforik asit), doğal aroma vericiler, kafein",
    "8690521100109": "Su, şeker, karbondioksit, meyve konsantresi, asitlik düzenleyici, aroma verici",
    # --- soslalar / konserveler ---
    "8690574100019": "Domates (%100)",
    "8690574100026": "Su, domates salçası (%28), şeker, tuz, asitlik düzenleyici (sitrik asit), aroma verici, baharatlar",
    "8690574100033": "Ayçiçek yağı (%70), su, yumurta, tuz, şeker, asitlik düzenleyici (sitrik asit), aroma verici, hardal",
    "8690574100040": "Su, hardal tohumu (%30), tuz, asitlik düzenleyici (sitrik asit), baharatlar, aroma verici",
    "8690574100057": "Siyah zeytin, su, tuz, asitlik düzenleyici (laktik asit)",
    "8690574100064": "Ton balığı (%65), su, tuz",
    "8690574100071": "Mısır, su, tuz",
    "8690574100088": "Bezelye, su, tuz",
    "8690574100095": "Su, soya fasulyesi (%24), buğday, tuz, koruyucu (sodyum benzoat)",
    "8690574100101": "Su, şeker, domates salçası, sirke, tuz, aroma verici, baharatlar, kalınlaştırıcı (ksantan gamı)",
}

_lock = threading.Lock()
_done = [0]


# ------------------------------------------------------------------ yardımcı --
def http_json(url, timeout=25):
    """429/503 için beklemeyle 3 deneme."""
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and attempt < 2:
                time.sleep(4 + 5 * attempt)
                continue
            return None
        except Exception:
            if attempt == 2:
                return None
            time.sleep(2 * (attempt + 1))
    return None


def read_js_array(path, key_field):
    """catalog.js / products.js içindeki diziyi okur."""
    with io.open(path, encoding="utf-8") as f:
        txt = f.read()
    return json.loads(txt[txt.index("["):txt.rindex("]") + 1])


def load_state():
    if os.path.exists(STATE):
        with io.open(STATE, encoding="utf-8") as f:
            return json.load(f)
    return {}


def save_state(state):
    tmp = STATE + ".tmp"
    with io.open(tmp, "w", encoding="utf-8") as f:
        json.dump(state, f, ensure_ascii=False)
    os.replace(tmp, STATE)


def fetch_one(code, state):
    """Tek barkodun içeriğini çözer; None = henüz karar verilmedi."""
    data = http_json(PRODUCT_URL % urllib.parse.quote(code))
    if data is None:                     # ağ hatası -> sonra tekrar dene
        return None
    p = data.get("product") or {}
    txt = str(p.get("ingredients_text_tr") or p.get("ingredients_text") or
              p.get("ingredients_text_en") or "").strip()
    if txt:
        return txt
    # OFF kaydı yok ya da içerik yok: makale ürünleri için yerel metin
    if code in PAPER_INGREDIENTS:
        return PAPER_INGREDIENTS[code]
    return ""                            # kesin cevap: içerik yok


def write_output(state):
    """js/ingredients.js üretir (yalnızca dolu metinler)."""
    out = {k: v for k, v in state.items() if v}
    tmp = OUT + ".tmp"
    with io.open(tmp, "w", encoding="utf-8") as f:
        f.write("// Ürün içerikleri (içindekiler) - bir kez indirildi, yerel olarak okunur\n")
        f.write("// Üretici: dev/fetch_ingredients.py  |  Kaynak: Open Food Facts + makale tanımları\n")
        f.write("// Uygulama açılışında window.INGREDIENTS belleğe alınır; ağ isteği yapılmaz.\n")
        f.write("window.INGREDIENTS = ")
        f.write(json.dumps(out, ensure_ascii=False, indent=0, sort_keys=True))
        f.write(";\n")
    os.replace(tmp, OUT)
    return len(out), os.path.getsize(OUT)


def main():
    catalog = read_js_array(os.path.join(BASE, "js", "catalog.js"), "code")
    paper = read_js_array(os.path.join(BASE, "js", "products.js"), "barcode")

    codes = []
    seen = set()
    for p in catalog:
        c = str(p.get("code") or "").strip()
        if c and c not in seen:
            seen.add(c)
            codes.append(c)
    for p in paper:
        c = str(p.get("barcode") or "").strip()
        if c and c not in seen:
            seen.add(c)
            codes.append(c)

    state = load_state()
    todo = [c for c in codes if c not in state]
    print("Toplam %d ürün, %d zaten indirilmiş, %d çekilecek\n"
          % (len(codes), len(codes) - len(todo), len(todo)), flush=True)

    # Makale ürünlerinin içeriğini her koşulda yerel tanımdan yaz
    for c, txt in PAPER_INGREDIENTS.items():
        if c not in state or not state[c]:
            state[c] = txt

    if not todo:
        n, size = write_output(state)
        print("Yeni istek gerekmedi -> %d içerik, %.0f KB" % (n, size / 1024), flush=True)
        return

    def worker(code):
        txt = fetch_one(code, state)
        time.sleep(SLEEP)
        with _lock:
            _done[0] += 1
            if txt is not None:
                state[code] = txt
            if _done[0] % 100 == 0:
                save_state(state)
                print("  %d/%d işlendi (son: %s -> %s)"
                      % (_done[0], len(todo), code,
                         "var" if txt else ("yok" if txt is not None else "hata")),
                      flush=True)
        return code

    t0 = time.time()
    fails = 0
    with ThreadPoolExecutor(max_workers=WORKERS) as ex:
        futs = {ex.submit(worker, c): c for c in todo}
        for fut in as_completed(futs):
            try:
                fut.result()
            except Exception as e:
                fails += 1
                print("  ! %s -> %s" % (futs[fut], e), flush=True)

    save_state(state)
    n, size = write_output(state)
    eksik = [c for c in codes if not state.get(c)]
    print("\nBitti: %d saniye, %d hata" % (int(time.time() - t0), fails), flush=True)
    print("js/ingredients.js -> %d içerik, %.0f KB" % (n, size / 1024), flush=True)
    print("İçeriği olmayan ürün: %d" % len(eksik), flush=True)
    if eksik:
        print("  örnek:", ", ".join(eksik[:10]), flush=True)


if __name__ == "__main__":
    main()
