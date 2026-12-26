# Sağlıklı Barkod — Besin Değeri Analizi ve Karar Destek Sistemi

> **Barkod Tabanlı Besin Değeri Analizi ve Karar Destek Algoritması ile En Sağlıklı
> Ürünü Öneren Mobil Yazılım Geliştirilmesi**
> TÜBİTAK 2204-A Lise Öğrencileri Araştırma Projeleri Yarışması • Yazılım Alanı • 2026
> Muhammed Enes CAN (Proje Öğrencisi) • Semih TOPAL (Danışman Öğretmen) — Muş Merkez

Araştırma makalesindeki sistem, **çalışır bir web uygulamasına** dönüştürülmüştür.
Uygulama telefon ve masaüstü tarayıcılarda çalışır; kamera ile gerçek zamanlı barkod
(EAN-13) okuma, besin değeri analizi, 0–100 sağlık skoru ve aynı kategorideki en sağlıklı
3 alternatifi önerme özelliklerini içerir.

---

## Çalıştırma

```bash
python server.py            # http://localhost:8000
```

Tarayıcıda `http://localhost:8000` adresini açın.

> **Neden sunucu?** Kamera erişimi tarayıcı güvenlik kuralları gereği yalnızca
> `https://` veya `http://localhost` üzerinden verilir. Alternatif olarak dosyayı
> doğrudan açmak (`index.html`) da çalışır — yalnızca kamera özelliği bu durumda
> devre dışı kalır, barkod elle girilir.

### Telefonla deneme

1. `python server.py` bilgisayarda çalışsın.
2. Telefon ve bilgisayar aynı Wi-Fi ağında olsun.
3. `ipconfig` ile bilgisayarın yerel IP’sini bulun (örn. `192.168.1.24`).
4. Telefonda `http://192.168.1.24:8000` adresini açın.
5. “Kamerayı Başlat” ile barkodu çerçeveleyin.

---

## Özellikler

| Özellik | Açıklama |
|---|---|
| **Gerçek zamanlı barkod okuma** | `BarcodeDetector` API (Chrome/Edge/Android) ile EAN-13/8, UPC; desteklenmeyen tarayıcılarda otomatik ZXing yüklemesi, o da olmazsa elle giriş |
| **Veri kaynakları** | Önce **Open Food Facts API** (JSON, 5 sn zaman aşımı), bulunamazsa **yerel bulut veri tabanı** (50 örnek ürün) |
| **Sağlık skoru** | Makaledeki formül: `S = 100 − (w₁·Pşeker + w₂·PdoymuşYağ + w₃·Ptuz + w₄·Penerji) + (w₅·Plif + w₆·Pprotein)`, 0–100 |
| **Tarama ekranı** | Diğer bölümlerden **daha uzun** ve yeşil tonlu kamera alanı; durum rozeti de yeşildir |
| **Alternatif öneri** | Aynı kategoride, taranan üründen daha yüksek skorlu ilk 3 ürün (yüksekten düşüğe) |
| **DSÖ referansları** | Besin değerleri günlük referansın yüzdesi olarak gösterilir |
| **Ürün kataloğu** | Open Food Facts’ten çekilen **2.100’den fazla gerçek ürün** + makaledeki 50 örnek ürün; arama, kategori ve kaynak filtresiyle |
| **İçindekiler** | Ürün detayının **en altında** **“İçindekiler”** kutusu: her madde başında yuvarlak nokta olan çipler; İngilizce içerikler `js/tr_terms.js` sözlüğüyle **Türkçeye (TDK)** çevrilir. Tüm içerikler **yerel `js/ingredients.js`** dosyasından gelir (1155 ürün, ağ gerekmez); dosyada olmayan yeni barkodlar için OFF’dan otomatik çekilir, başarısız olursa **“Tekrar dene”** düğmesi çıkar. Zararlı içerikler (trans yağ, koruyucu, yapay renk/aroma vb.) skordan ek puan düşer |
| **Filtreler** | Kategori seçimi tüm filtre satırlarını tek tuşla toplar/gizler; **alt kategori çipleri** (Süt, Peynir, Yoğurt, Ayran & Kefir…), **sıralama** (Skor ↓ / ↑ / A→Z) ve **kaynak** (🇹🇷 Türk markaları varsayılan — 869 barkodlu veya Türkçe ad/markalı ürünler) |
| **Kamera** | Sayfa açılırken **otomatik başlar**; “Kamerayı Başlat/Durdur” düğmesi elle kontrol için durur. Elle barkod girişi kartı **her zaman gizlidir** ve yalnızca “Barkodu Elle Gir” düğmesine basılınca açılır |
| **Alt menü** | Ürünler / Sepet / Tara (tam ortada) / Bulgular / Hesap — simgeli, ekranın altında sabit |
| **Hesap** | Alt menüdeki **Hesap** sekmesinde e-posta + şifre ile **Google giriş (demo)**; oturum tarayıcıda saklanır, çıkış yapılabilir |
| **Açık / koyu mod** | Sağ üstteki ay-güneş düğmesiyle geçiş; sistem tercihini izler, seçim tarayıcıda saklanır. Gündüz modu **yeşil**, koyu mod **mavi** temaya dayanır |
| **Sepet ve satın alma** | Analiz edilen ürüne **“Satın Al”** ile sepete ekleme; sepette adet artırma–azaltma, ürün çıkarma ve **toplam kalori, yağ, doymuş yağ, şeker, tuz, lif, protein + ortalama skor** özeti (tarayıcıda saklanır) |
| **Bulgular** | Makale Tablo 2, uygulamanın kendi hesapladığı kategori ortalamaları, öne çıkan bulgular ve **Algoritma** bölümü (formül, katsayılar, skor bantları, DSÖ referansları, sistem mimarisi) tek sekmede |

---

## Algoritma

### Bileşen puanları (100 g / 100 ml bazında)

| Bileşen | Yön | Katsayı | Eşik |
|---|---|---|---|
| Şeker (gıda) | − | 0,98 | 5 → 30 g/100 g |
| Şeker (içecek) | − | 0,98 | 3 → 15 g/100 ml |
| Doymuş yağ | − | 0,55 | 0 → 10 g/100 g |
| Tuz | − | 0,69 | 0 → 3 g/100 g |
| Enerji | − | 0,27 | 100 → 500 kcal |
| Diyet lifi | + | 0,25 | 0 → 10 g/100 g |
| Protein | + | 0,30 | 0 → 25 g/100 g |

`P_x = 100 × min(1, değer / eşik)`; şeker için `5 g` altındaki değer
**cezalandırılmaz** (DSÖ’nün “serbest şeker” tanımı gereği sütteki laktoz serbest
şeker sayılmaz). İçecekler sıvı şeker nedeniyle daha katı eşiğe sahiptir
(Nutri-Score’daki yaklaşım).

### Skor bantları

| Aralık | Bant |
|---|---|
| 90–100 | Çok İyi |
| 75–89 | İyi |
| 50–74 | Orta |
| 25–49 | Zayıf |
| 0–24 | Çok Zayıf |

Katsayılar, makaledeki Tablo 2 kategori ortalamalarına en yakından gelecek şekilde
(`dev/build_db.py`) ayarlanmıştır; sağduyu kontrolleriyle (ör. cips < 55, süt > 75)
beraber sınırlandırılmıştır.

---

## Dosya yapısı

```
saglikli-barkod/
├── index.html            # Arayüz (5 sekme: Tara, Ürünler, Sepet, Bulgular + Algoritma, Hesap)
├── css/style.css         # Stilller
├── js/
│   ├── config.js         # Katsayılar, eşikler, kategoriler  ← build_db.py üretir
│   ├── products.js       # Makaledeki 50 örnek ürün         ← build_db.py üretir
│   ├── catalog.js        # Geniş katalog (gerçek ürünler)   ← fetch_catalog.py + add_water.py üretir
│   ├── ingredients.js    # Tüm ürünlerin içindekileri       ← fetch_ingredients.py üretir
│   ├── summary.js        # Kategori özetleri                 ← build_db.py üretir
│   ├── scoring.js        # Sağlık skoru algoritması (JS)
│   └── app.js            # Arayüz, kamera, API entegrasyonu
├── dev/
│   ├── build_db.py       # Veri tabanı üretimi + katsayı ayarı
│   ├── fetch_catalog.py  # Open Food Facts'ten gerçek ürün çekme
│   ├── add_water.py      # Su ürünlerini kataloğa ekleme (0 kcal kabulü)
│   ├── fetch_ingredients.py  # İçindekileri indirip ingredients.js üretir
│   ├── dump_scores.py    # Skor dökümü (kontrol aracı)
│   └── make_cert.py      # Yerel HTTPS sertifikası
├── server.py             # Yerel test sunucusu
└── README.md
```

İki ayrı veri kaynağı vardır:

- **Makale örneklemi (50 ürün)** — `js/products.js`. Bulgular sekmesindeki
  Tablo 2 karşılaştırmasının temelidir; elle tanımlanmış, sentetik barkodludur.
- **Geniş katalog (2.164 ürün)** — 2.114 gerçek Open Food Facts ürünü
  (`js/catalog.js`; bunların 75’i **Türk su ürünleri**, `dev/add_water.py` ile
  eklendi) + yukarıdaki 50 ürün. Gerçek barkodları vardır ve
  taranınca bulunurlar; varsayılan olarak **Türkçe/ Türk markalı ürünler**
  (`869…` barkodlu) gösterilir, “Tümü” ile tümüne geçilir.

“Ürünler” sekmesindeki **Türk markaları / Tümü** filtresi bu ikisini ayırır;
makale ürünlerinin yanında `Makale` rozeti görünür. Her satırda bir **adet
sayacı** (`− 0 ＋`) vardır: **＋** tuşu adedi 1 artırır (yoksa ürünü sepete
ekler), **−** tuşu azaltır; sayı sepetteki gerçek adedi gösterir, 0 iken
**−** pasif olur.

Veri tabanını yeniden üretmek için:

```bash
python dev/build_db.py        # makaledeki 50 ürün + katsayılar
python dev/fetch_catalog.py   # Open Food Facts'ten gerçek ürünler (internet gerekir)
python dev/add_water.py       # su ürünlerini kataloğa ekler (ayrı betik: 0 kcal kabul eder)
python dev/fetch_ingredients.py  # tüm ürünlerin içindekilerini indirip ingredients.js üretir
python dev/dump_scores.py     # tüm ürünlerin skorunu listeler
```

---

## Yerel veri tabanı — kategori ortalamaları

Uygulamanın kendi algoritmasıyla hesapladığı değerler (makale Tablo 2’deki
saha testi sonuçlarıyla aynı sıralamayı vermektedir):

| Kategori | n | Uygulama ort. | Makale Tablo 2 |
|---|---|---|---|
| Süt ve Süt Ürünleri | 10 | 79,4 | 74,5 |
| Tahıl ve Kahvaltılık Gevrekler | 10 | 57,6 | 61,2 |
| Hazır Soslar ve Konserveler | 10 | 49,1 | 53,8 |
| Gazlı ve Meyveli İçecekler | 10 | 39,2 | 32,0 |
| Paketli Atıştırmalıklar | 10 | 22,6 | 28,4 |
| **Genel ortalama** | **50** | **49,6** | **49,9** |

---

## Veri kaynakları

- **Open Food Facts** — https://world.openfoodfacts.org (açık veri tabanı, API v2)
- **Yerel veri tabanı** — projede tanımlı 50 paketli ürünün 100 g/ml besin değerleri
- **DSÖ (WHO)** — Healthy diet: Fact Sheet No. 394 (2020) günlük referans değerleri

> Bu uygulama bilgilendirme amaçlıdır; tıbbi tavsiye yerine geçmez.
