# Kervan: Selçuklu Tüccarı

1229 yılında geçen, Anadolu Selçuklu ve İpek Yolu çevresinde ticaret ve kervan yönetimi oyunu. Oyuncu şehir pazarlarında mal alıp satar, kara ve deniz seferleri planlar; lonca görevleri, atölyeler, hanlar ve yatırımlarla ticaret ağını büyütür.

## Gereksinimler

- Node.js ve npm
- Oyun, temel yerel geliştirme ve derleme için Gemini API anahtarı gerektirmez.

## Yerelde çalıştırma

```sh
npm install
npm run dev
```

Vite geliştirme sunucusu `http://localhost:3000` adresinde açılır.

## Komutlar

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Yerel geliştirme sunucusu |
| `npm run build` | Web dağıtım dosyalarını `dist/` içine derler |
| `npm run preview` | Üretim derlemesini yerelde önizler |
| `npm run build:html` | Çevrimdışı oynanabilir tekil HTML dosyasını `public/` içine üretir |
| `npm test` | Oyun mekaniği, ekonomi ve harita testlerini çalıştırır |
| `npm run lint` | TypeScript denetimini çalıştırır |
| `npm run clean` | Derleme çıktısını platformdan bağımsız biçimde temizler |

## Kod düzeni

- `src/App.tsx`: uygulama başlangıç bileşeni.
- `src/game/runtime.ts`: uygulama başlangıcı, ekran geçişleri, legacy UI eylemleri ve görünüm bağımlılıklarının orkestrasyonu.
- `src/game/mechanics.ts` ve `src/game/economy.ts`: saf oyun kuralları ve ekonomi hesapları.
- `src/game/saveValidation.ts`: kayıt zarfı doğrulaması, şema sürümü geçişi ve pazar geçmişi temizliği.
- `src/game/saveScheduler.ts`: ardışık kayıt yazımlarını birleştiren gecikmeli kalıcılık yardımcısı.
- `src/game/tradeAnalysis.ts`: bilinen pazar fiyatlarıyla mesafe başına kâr fırsatını sıralayan saf analiz.
- `src/game/routing.ts`: kara ve deniz yolculuklarının kullandığı ortak, doğrulamalı en kısa rota çekirdeği.
- `src/game/investments.ts`: ikta, liman, ambar ve ticari mülk işlemleri ile panelleri.
- `src/game/fleetSimulation.ts`: gemi rotası planlama, varış simülasyonu, filo eylemleri ve filo paneli.
- `src/game/financeSystem.ts`: diplomasi, sarraf kredisi, tefeci, vakıf ve bunların panelleri.
- `src/game/tradeActions.ts`: mal alım/satım ve sefer başlatma işlemleri.
- `src/game/marketSimulation.ts`: şehir stokları, temsilci otomasyonu ve kademeli pazar simülasyonu.
- `src/game/dayProgression.ts`: günlük gelir/bakım/zekât hesapları ve dünya olayı akışı.
- `src/game/loreData.ts`: karşılaşma metinleri ve ürünlerin ansiklopedik açıklamaları.
- `src/game/marketView.ts`: pazar çalışma alanının HTML görünümü; mevcut oyun anlık görüntüsü ve görünüm yardımcılarını runtime'dan alır.
- `src/game/screenViews.ts`: pazar/sefer sekme gövdesi ve sefer paneli HTML şablonları.
- `src/game/caravanView.ts`: otomatik kervan yönetimi paneli.
- `src/game/guildViews.ts`: lonca kontratları ve günlük/haftalık görev panelleri.
- `src/game/profileViews.ts`: hanedan, ayarlar ve başarımlar şablonları.
- `src/game/analyticsViews.ts`: tüccar karnesi ve gelişmiş ekonomi raporu.
- `src/game/contextViews.ts`: küresel olay, rakip, ansiklopedi, şehir bilgi, tarih ve vergi görünüm şablonları.
- `src/game/mapView.ts`: harita kabuğu, şehir/rota kartları ve katman kontrolleri.
- `src/game/html.ts`: HTML metin/öznitelik bağlamında kullanılacak metin kaçışı.
- `src/game/simulationClock.ts`: gecikme sonrası sabit adımlı simülasyonu zaman kaybetmeden parçalı ilerletme.
- `src/game/goods.ts`: ürün ağırlıkları, bozulma, nadirlik, alkol kısıtları ve pazar metadata'sı.
- `src/map/`: projeksiyon, harita çizimi, etiket yerleşimi ve hit-test kodu.
- `public/kervan-v*.html`: `npm run build:html` ile yerelde `package.json` sürümüne göre üretilen (Git tarafından izlenmeyen) tek dosyalı dağıtım.

Oyun kuralları ve pazar, kervan, lonca, hanedan, ayarlar, başarımlar, rapor ve harita görünümleri ayrı modüllerdedir; `runtime.ts` başlangıç, durum sahipliği ve ekran yönlendirme işlerini yürütür. Bazı eski durum eylemleri ve başlangıç formu yardımcıları runtime'da kalır. UI modülleri oyun durumunu kendileri sahiplenmez; gerekli durum ve render yardımcılarını runtime'dan okur.

## İlk oyun döngüsü

Başlangıç hedefleri oyuncuyu ilk mal alımı, şehirler arası sefer, satış, kâr ve otomatik kervan kurulumuna yönlendirir. Daha sonra lonca görevleri, üretim atölyeleri, mülkler ve hanedan ilerlemesi açılır. Harita üzerinden pazar ve rota seçilir; fiyatlar şehir stoğu, talep, mevsim ve olaylardan etkilenir.

## Test ve katkı

Oyun kuralları ve harita yardımcıları için testler `src/game/*.test.ts` ve `src/map/map.test.ts` altındadır. Oyun runtime’ı için otomasyon kapsamı henüz sınırlıdır; yeni davranışları mümkün olduğunca saf fonksiyonlarda tutup o katmanı test edin.
