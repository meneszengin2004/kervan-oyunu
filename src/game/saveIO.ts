import type { GameState } from "./types.ts";
import { isSaveEnvelope, migrateSaveSchema, SAVE_SCHEMA_VERSION } from "./saveValidation.ts";

export interface SaveIODependencies {
  storageKey: string;
  getState: () => GameState;
  setState: (next: GameState) => void;
  cityCount: number;
  goodCount: number;
  save: () => void;
  load: () => GameState;
  applyTheme: () => void;
  musSync: () => void;
  resetMapOnLoad: () => void;
  yr: () => number;
  setLog: (msg: string, tone?: string) => void;
  render: () => void;
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function needsSchemaMigration(rawParsed: unknown): boolean {
  if (!rawParsed || typeof rawParsed !== "object" || Array.isArray(rawParsed)) return false;
  const sv = (rawParsed as { schemaVersion?: unknown }).schemaVersion;
  return typeof sv !== "number" || !Number.isFinite(sv) || sv < SAVE_SCHEMA_VERSION;
}

export function createSaveIO(deps: SaveIODependencies) {
  function exportSave(): void {
    try {
      deps.save();
      const S = deps.getState();
      const raw = JSON.stringify(S);
      const blob = new Blob([raw], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `kervan_${deps.yr()}_nesil${S.gen || 1}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      deps.setLog("Kayıt dosyası indirildi.", "good");
    } catch (e: unknown) {
      deps.setLog("Dışa aktarma başarısız: " + errMsg(e), "bad");
    }
  }

  async function exportHtml(): Promise<void> {
    try {
      if (location.protocol === "file:") {
        deps.setLog("Zaten çevrimdışı tekil HTML dosyası üzerinden oynuyorsun.", "info");
        return;
      }
      const cleanUrl = location.href.split(/[?#]/)[0];
      let blob: Blob | null = null;
      try {
        const res = await fetch(cleanUrl, { cache: "no-store" });
        if (res.ok) {
          const html = await res.text();
          if (html && /<html[\s>]/i.test(html)) {
            blob = new Blob([html], { type: "text/html;charset=utf-8" });
          }
        }
      } catch {
        // Fallback to serialized outerHTML below
      }
      if (!blob) {
        blob = new Blob(["<!doctype html>\n" + document.documentElement.outerHTML], {
          type: "text/html;charset=utf-8",
        });
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "kervan-1229.html";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      deps.setLog("HTML oyun dosyası indirildi.", "good");
    } catch (e: unknown) {
      deps.setLog("HTML indirilemedi: " + errMsg(e), "bad");
    }
  }

  function importSave(input: HTMLInputElement | null): void {
    const f = input && input.files && input.files[0];
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) {
      deps.setLog("Kayıt dosyası 10 MB sınırını aşıyor.", "bad");
      return;
    }
    const r = new FileReader();
    r.onload = () => {
      try {
        const rawParsed: unknown = JSON.parse(String(r.result || ""));
        const migrated = needsSchemaMigration(rawParsed);
        const parsed = migrateSaveSchema(rawParsed);
        if (!isSaveEnvelope(parsed, deps.cityCount, deps.goodCount)) {
          throw new Error("Geçersiz veya desteklenmeyen kayıt dosyası");
        }
        localStorage.setItem(deps.storageKey, JSON.stringify(parsed));
        deps.setState(deps.load());
        deps.applyTheme();
        deps.musSync();
        deps.resetMapOnLoad();
        deps.setLog(
          migrated
            ? "Eski kayıt dosyası yeni sürüme güvenle güncellendi (Yıl " + deps.yr() + ")."
            : "Kayıt başarıyla yüklendi (Yıl " + deps.yr() + ").",
          "good",
        );
        deps.render();
      } catch (e: unknown) {
        deps.setLog("Kayıt yüklenemedi: " + errMsg(e), "bad");
      }
    };
    r.onerror = () => deps.setLog("Kayıt dosyası okunamadı.", "bad");
    r.readAsText(f);
  }

  function fallbackCopy(txt: string): void {
    const ta = document.createElement("textarea");
    ta.value = txt;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      deps.setLog("Kayıt kodu panoya kopyalandı.", "good");
    } catch {
      deps.setLog("Kopyalama başarısız.", "warn");
    }
    ta.remove();
    deps.render();
  }

  function copySaveCode(): void {
    try {
      deps.save();
      const raw = JSON.stringify(deps.getState());
      const code = btoa(unescape(encodeURIComponent(raw)));
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(code)
          .then(() => {
            deps.setLog("Kayıt kodu panoya kopyalandı (" + code.length + " karakter).", "good");
            deps.render();
          })
          .catch(() => fallbackCopy(code));
      } else {
        fallbackCopy(code);
      }
    } catch (e: unknown) {
      deps.setLog("Kod oluşturulamadı: " + errMsg(e), "bad");
      deps.render();
    }
  }

  function loadSaveCode(): void {
    const inp = document.getElementById("saveCodeInp") as HTMLInputElement | null;
    if (!inp || !inp.value.trim()) {
      deps.setLog("Önce kayıt kodunu yapıştır.", "warn");
      deps.render();
      return;
    }
    try {
      const code = inp.value.trim();
      if (code.length > 14 * 1024 * 1024) {
        throw new Error("Kayıt kodu 10 MB sınırını aşıyor");
      }
      const raw = decodeURIComponent(escape(atob(code)));
      const rawParsed: unknown = JSON.parse(raw);
      const migrated = needsSchemaMigration(rawParsed);
      const parsed = migrateSaveSchema(rawParsed);
      if (!isSaveEnvelope(parsed, deps.cityCount, deps.goodCount)) {
        throw new Error("Geçersiz veya desteklenmeyen kayıt kodu");
      }
      localStorage.setItem(deps.storageKey, JSON.stringify(parsed));
      deps.setState(deps.load());
      deps.applyTheme();
      deps.musSync();
      deps.resetMapOnLoad();
      deps.setLog(
        migrated
          ? "Eski kayıt kodu yeni sürüme güvenle güncellendi (Yıl " + deps.yr() + ")."
          : "Kayıt kodu başarıyla yüklendi (Yıl " + deps.yr() + ").",
        "good",
      );
      deps.render();
    } catch (e: unknown) {
      deps.setLog("Geçersiz kayıt kodu: " + errMsg(e), "bad");
      deps.render();
    }
  }

  return {
    exportSave,
    exportHtml,
    importSave,
    fallbackCopy,
    copySaveCode,
    loadSaveCode,
  };
}
