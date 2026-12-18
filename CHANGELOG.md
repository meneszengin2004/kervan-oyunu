# Değişiklik Günlüğü (Changelog)

Bu dosya **Kervan: Selçuklu Tüccarı (1229)** projesindeki başlıca iyileştirmeleri Keep a Changelog biçiminde özetler.

## [0.1.0] - 2026-12-18

### Eklenenler
- **Birim Testleri & Ekonomi Denetimi:** Rota bulma (`routing`), pazar simülasyonu (`marketSimulation`), günlük/yıllık ilerleyiş (`dayProgression`), filo (`fleetSimulation`), finans/diplomasi (`financeSystem`), yatırım (`investments`) ve başlangıç ekonomisi kilitlenme denetimi (`balanceAudit`) için kapsamlı `node:test` testleri eklendi.
- **Uçtan Uca Duman Testi (E2E) & CI:** Yerleşik Playwright tabanlı E2E duman testi (`tests/e2e/smoke.mjs` / `npm run test:e2e`) ve `.github/workflows/ci.yml` sürekli entegrasyon akışı eklendi.
- **Rehberi Atla Akışı:** Açılış/rehber ekranına tek tıkla **"Rehberi Atla →"** düğmesi ve `Esc` kısayolu eklendi; gereksiz alt pencereler temizlenerek doğrudan aktif oyuna geçiş sağlandı.
- **Kayıt Sürümü Güncelleme Bildirimi:** Eski şemadan (`schemaVersion` öncesi veya v7) yüklenen ya da içe aktarılan kayıtlar yeni sürüme geçirildiğinde Türkçe bilgilendirme bildirimi gösterilir hale getirildi.
- **Canlı Deniz Ticareti:** Haritada aktif `SEA_E` deniz hatları ve oyuncu filosuyla senkronize hareketli gemi katmanı eklendi; `prefers-reduced-motion` desteği sağlandı.

### İyileştirilenler
- **Modüler Mimari & Tip Güvenliği:** `runtime.ts`, `overlay.ts` ve `layers.ts` sorumluluk alanlarına göre bölündü; `@ts-nocheck` direktifleri ve `window.*` global sızıntıları kaldırılarak tam katı TypeScript (`noImplicitAny`) uyumu sağlandı.
- **Güvenlik & Olay Yönetimi:** Şablon içi satır içi olay yöneticileri merkezi delegasyona taşındı, `innerHTML` yazımları kaçış denetiminden geçirildi ve stiller modüler CSS dosyalarına (`src/styles/`) ayrıldı.
- **Harita & Mobil Okunabilirlik:** Kıbrıs (`Nikosia`) ada poligonu eklendi, düşük/orta yakınlaştırmada şehir halkaları sadeleştirildi, mobil dar ekranlarda araç çubuğu kompaktlaştırıldı ve yüksek DPR ekran ölçeklemesi sabitlendi.
- **Depo Hijyeni & Yapılandırma:** Kullanılmayan bağımlılık ve görsel artıkları temizlendi, tekil HTML çıktısı `.gitignore` kapsamına alındı ve çıktı dosya adı dinamik olarak `package.json` sürümüne bağlandı.
