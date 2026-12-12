# Port Royal (altıgen) — ilk layout (v0)

Kaynak: CS:S haritası **ze_Pirates_Port_Royal_v3_6** (GameBanana). Haritanın `.bsp` dosyası indirildi,
içindeki radar (overview) görüntüsü ve tüm trigger/mesaj entity'leri çıkarıldı. Bölgeler, savunma
noktaları ve süreler haritanın kendi oyun içi mesajlarından alındı (örn. `DEFEND VILLAGE 40 SEC`).

- `layout.png` – şematik altıgen tahta
- `layout_radar.jpg` – aynı altıgenler orijinal radarın üstünde (birebirlik kontrolü)
- `layout.json` – her altıgen: `t` (land/sea), `region`, radar koordinatı; `specials`, `ships`
- `hexmask.py`, `layout.py` – radardan altıgen üretme scriptleri

Izgara: sivri tepeli altıgen, odd-r offset, anahtar `"col,row"`. 1 altıgen ≈ 11 radar px ≈ 366 Hammer birimi.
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
