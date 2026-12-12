# Port Royal (altıgen) — layout (v1)

Kaynak: CS:S haritası **ze_Pirates_Port_Royal_v3_6** (GameBanana). Haritanın `.bsp` dosyası indirildi,
içindeki radar (overview) görüntüsü ve tüm trigger/mesaj entity'leri çıkarıldı. Bölgeler, savunma
noktaları ve süreler haritanın kendi oyun içi mesajlarından alındı (örn. `DEFEND VILLAGE 40 SEC`).

- `layout.png` – şematik altıgen tahta
- `layout_radar.jpg` – aynı altıgenler orijinal radarın üstünde (birebirlik kontrolü)
- `layout.json` – her altıgen: `t` (land/sea), `region`, radar koordinatı; `specials`, `ships`
- `hexmask.py`, `layout.py` – radardan altıgen üretme scriptleri (`python3 hexmask.py 8 hex_8b.png 0.28`, `python3 layout.py <cikti> 8 <radar klasoru>`)

Izgara: sivri tepeli altıgen, odd-r offset, anahtar `"col,row"`. 1 altıgen ≈ 8 radar px ≈ 266 Hammer birimi (v0: 11 px). Toplam 1043 kara, 129 deniz altıgeni.
Zar: insan **d12**, zombi **d20**.

## Bölgeler ve bağlantılar (haritadaki gibi)
- **Liman Evi (başlangıç)** → **Park ve Gölet** → park kapısı (20 sn) → **Ana Cadde**
- Ana Cadde kuzey ucu: **Mahzen (25 sn)** → **Kuzey Limanı** (Barbossa, gemi 35 sn) → **Kuzeydoğu Sahil Yolu** (15 sn)
- Ana Cadde yan kapısı → **Konaklar**
- Ana Cadde güneyi → **Köy (40 sn)** → **Çeşmeli Meydan** (meydan 15 sn, kapılar 25 sn, atlar 10 sn)
- Meydan batısı → **Batı Caddesi** → **Batı Kalesi** (4 top, hapishane, Black Pearl 45 sn) → **Güney İskelesi**
- Meydan doğusu → **Doğu Yolu** → **Köprü** → **Doğu Plajı** (gemi)
- Gemi bağlantıları (haritadaki ışınlanmalar):
  Black Pearl → **Ada** (sığınak 25 sn) · Doğu gemisi → **Korsan Mağarası / Hazine Odası** (20 sn) ·
  Kuzey gemisi → **Kraken Denizi / Hazine Mağarası** (sandık)

Bu dosyalar henüz oyuna bağlı değil; Harita 1 ve Harita 2 kuralları aynen duruyor.

## Bölüm 1 (oyuna girecek ilk versiyon) — `stage1.png`, `stage1_radar.jpg`, `stage1.json`
Haritanın LEVEL 1 akışı (`saving_relay1` ile açılan tetikleyiciler) birebir alındı. Diğer bölümler,
boss'lar, gemiler ve yan bölgeler (Kuzey Limanı, Konaklar, Doğu Yolu, iskele, adalar) tahtada yok.
Tek yol, başı ve sonu belli; dar koridorlar 1 halka genişletildi. 414 altıgen, en kısa yol 55 adım.

1. Başlangıç: Liman Evi (doğuş odası)
2. Park kapısı — 20 sn
3. Köy — 40 sn savunma
4. Ahırlar Meydanı: atlar — 10 sn
5. Batı Kalesi: 4 topu ateşle (kapı 18 sn'de kapanır)
6. Hapishane — 25 sn (Jack'i kurtar)
7. Black Pearl — 45 sn savunma → BİTİŞ

`python3 stage1.py <cikti klasoru> <radar klasoru>`

### Bölüm 1 tahta tasarımı — `stage1_board.jpg` (+ `stage1_board.json`)
Tasarım haritanın kendi geometrisinden üretildi:
- Zemin malzemeleri BSP'deki yukarı bakan yüzlerin dokularından: çim (park), parke taşı (cadde/köy),
  taş döşeme (Liman Evi, kale), ahşap (gemi, kapı, hapishane), deniz, çatılar (ahşap kiremit).
- Radarda "meydan" gibi görünen koyu blok aslında çatı; gerçek yol aradaki sokaklar. Tahta buna göre düzeltildi.
- Ağaç, palmiye, fıçı, sandık, top, meşale, saman, kütük, sandal konumları BSP static prop'larından.
- Black Pearl gövdesi BSP'deki güverte konumuna, iskele Jack'in path_track yoluna (y=474) oturuyor.
- Bu bölümde kapalı olan yan sokaklar soluk/gri.
- `stage1_board.json`: altıgen merkezini (`rx`,`ry` radar px) resim pikseline çeviren dönüşüm.

Yeniden üretmek: `python3 masks.py 5` → `python3 stage1.py <cikti> <radar>` → `python3 art1.py <radar>/ stage1.json <cikti>`
