(function (root) {
  'use strict';

  const defaultEsc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[ch]));

  function isNonTerminalText(text) {
    const raw = String(text || '');
    if (raw.includes('?')) return true;
    const norm = raw
      .replace(/[İI]/g, (ch) => (ch === 'İ' ? 'i' : 'i'))
      .replace(/[ĞÜŞÖÇ]/g, (ch) => ({ Ğ: 'ğ', Ü: 'ü', Ş: 'ş', Ö: 'ö', Ç: 'ç' }[ch] || ch))
      .toLowerCase();
    return /(paylasabilir misiniz|gonderebilir misiniz|iletir misiniz|telefon modeli|cihaz modeli|hangi surum|yuklu puffy surumu|ekran goruntusu|ne oluyor|bilgi bekleniyor|eksik bilgi|inceleme baslatildi|inceleniyor|kontrol edilip kisa sure icinde|donus saglanacaktir|geri donus bekleniyor|kullanici bilgilendirildi|📌)/.test(
      norm
    );
  }

  /**
   * Panel ve Telegram aynı merkezi RPC'yi (`yonetim_sikayet_cozum_bildir`) kullanır.
   * Varsayılan 'sorun_giderildi' YOKTUR: cozum_turu açıkça seçilmelidir.
   */
  async function submitPanelResolution(sb, payload) {
    if (!sb || typeof sb.rpc !== 'function') {
      throw new Error('RPC_UNAVAILABLE');
    }
    const p = payload || {};
    const kind = String(p.cozum_turu || '').trim();
    if (!kind) {
      throw new Error('EXPLICIT_RESOLUTION_KIND_REQUIRED');
    }
    if (kind !== 'sorun_giderildi' && kind !== 'incelendi') {
      throw new Error('NON_TERMINAL_STAGE_NO_RESOLUTION_DM');
    }
    const customMsg = p.ozel_mesaj != null ? String(p.ozel_mesaj).trim() : '';
    if (customMsg && isNonTerminalText(customMsg)) {
      throw new Error('NON_TERMINAL_STAGE_NO_RESOLUTION_DM');
    }
    if (!p.user_id || !p.dis_kayit_id) {
      throw new Error('INVALID_RECIPIENT');
    }
    const { data, error } = await sb.rpc('yonetim_sikayet_cozum_bildir', {
      p_kaynak_kanal: p.kaynak_kanal || 'destek',
      p_dis_kayit_id: String(p.dis_kayit_id),
      p_user_id: p.user_id,
      p_cozum_turu: kind,
      p_konu_ozeti: String(p.konu_ozeti || ''),
      p_ozel_mesaj: customMsg || null,
      p_destek_talep_id: p.destek_talep_id || null,
      p_sikayet_no: p.sikayet_no || null,
    });
    if (error) throw error;
    return data;
  }

  /**
   * 4+1 durumu birbirinden ayrı tutar:
   * - Şikâyet sonuçlandı (incelendi vs sorun giderildi)
   * - Sistem DM kaydı (dm_kaydedildi / kullanici_bilgilendirildi)
   * - Push gönderimi (push_durumu: kuyruga_alindi | fcm_kabul_edildi | cihaza_teslim_edildi | basarisiz)
   * - Mesaj okunması (mesaj_okundu)
   * - Kullanıcı çözümü doğrulaması (kullanici_teyidi)
   */
  function renderStatusBadges(row, escFn) {
    const esc = escFn || defaultEsc;
    const badges = [];
    const r = row || {};

    if (r.islem_aktor_turu === 'otomasyon_servisi') {
      badges.push('<span class="etiket">🤖 Otomatik Köprü Servisi</span>');
    } else if (r.islem_aktor_turu === 'yonetici') {
      badges.push(`<span class="etiket">👤 ${esc(r.aktor_etiket || 'Yönetici')}</span>`);
    }

    if (r.cozum_turu === 'sorun_giderildi') {
      badges.push('<span class="etiket">🛠️ Sorun giderildi</span>');
    } else {
      badges.push('<span class="etiket">📋 Şikâyet sonuçlandı (İncelendi)</span>');
    }

    if (r.dm_durumu === 'basarisiz' || r.manuel_takip_gerekli) {
      badges.push('<span class="etiket kirmizi">🟠 Sistem DM başarısız — Manuel takip gerekli</span>');
    } else if (r.dm_kaydedildi || r.kullanici_bilgilendirildi) {
      badges.push('<span class="etiket yesil">🟢 Kullanıcı bilgilendirildi</span>');
    }

    if (r.push_durumu === 'cihaza_teslim_edildi') {
      badges.push('<span class="etiket yesil">📲 Cihaza teslim edildi</span>');
    } else if (r.push_durumu === 'fcm_kabul_edildi' || r.push_durumu === 'gonderildi') {
      badges.push('<span class="etiket">📡 FCM kabul etti (Cihaz teslimi bekleniyor)</span>');
    } else if (r.push_durumu === 'kuyruga_alindi') {
      badges.push('<span class="etiket">⏳ Push kuyruğa alındı</span>');
    } else if (r.push_durumu === 'basarisiz' || r.push_durumu === 'hata') {
      badges.push('<span class="etiket kirmizi">⚠️ Push başarısız</span>');
    } else if (r.dm_kaydedildi || r.kullanici_bilgilendirildi) {
      badges.push('<span class="etiket">⏳ Push bekleniyor</span>');
    }

    if (r.mesaj_okundu) {
      badges.push('<span class="etiket mavi">🔵 Mesaj okundu</span>');
    }

    if (r.kullanici_teyidi === 'dogrulandi') {
      badges.push('<span class="etiket yesil">✅ Kullanıcı çözümü doğruladı</span>');
    } else if (r.kullanici_teyidi === 'devam_ediyor') {
      badges.push('<span class="etiket kirmizi">🔴 Sorun devam ediyor</span>');
    } else if (r.kullanici_teyidi === 'bekleniyor') {
      badges.push('<span class="etiket sari">🟠 Geri dönüş bekleniyor</span>');
    } else if (r.kullanici_teyidi === 'teyitsiz_arsiv') {
      badges.push('<span class="etiket">🗄️ Teyitsiz arşivlendi (48s)</span>');
    }

    if (r.oncelikli || Number(r.reopen_count || 0) >= 2) {
      const no = Number(r.reopen_count || 2);
      badges.push(
        `<span class="etiket kirmizi">🚨 Öncelikli İnceleme (${esc(no)}. yeniden açılış)</span>`
      );
    }

    return badges.join(' ');
  }

  function renderTrackerPanel(data, currentFilter, escFn) {
    const esc = escFn || defaultEsc;
    const sayac = (data && data.sayac) || {};
    const rows = Array.isArray(data && data.rows) ? data.rows : [];
    const filtreler = [
      ['tumu', 'Tümü'],
      ['manuel_takip', `⚠️ Manuel Takip (${Number(sayac.dm_basarisiz || 0)})`],
      ['bekleniyor', `🟠 Geri dönüş bekleniyor (${Number(sayac.bekleniyor || 0)})`],
      ['devam_ediyor', `🔴 Sorun devam ediyor (${Number(sayac.devam_ediyor || 0)})`],
      ['oncelikli', `🚨 Öncelikli (${Number(sayac.oncelikli || 0)})`],
      ['dogrulandi', `✅ Doğrulandı (${Number(sayac.dogrulandi || 0)})`],
      ['okundu', `🔵 Okundu (${Number(sayac.okundu || 0)})`],
      ['teyitsiz_arsiv', `🗄️ Teyitsiz Arşiv (${Number(sayac.teyitsiz_arsiv || 0)})`],
    ];

    const pushBasarisizSayi = Number(sayac.push_basarisiz ?? sayac.push_hata ?? 0);
    const fcmKabulSayi = Number(sayac.push_fcm_kabul ?? 0);
    const cihazTeslimSayi = Number(sayac.push_cihaza_teslim ?? sayac.push_gonderildi ?? 0);
    const summary = `<div class="metrics" style="margin:8px 0 12px">
      <div class="metric"><b>${Number(sayac.bilgilendirildi || 0)}</b><span>🟢 DM kaydı</span></div>
      <div class="metric"><b>${Number(sayac.push_kuyrukta || 0)}</b><span>⏳ Push kuyrukta</span></div>
      <div class="metric"><b>${fcmKabulSayi}</b><span>📡 FCM kabul</span></div>
      <div class="metric"><b>${cihazTeslimSayi}</b><span>📲 Cihaza teslim</span></div>
      <div class="metric"><b>${pushBasarisizSayi}</b><span>⚠️ Push başarısız</span></div>
      <div class="metric"><b>${Number(sayac.dm_basarisiz || 0)}</b><span>🟠 DM manuel takip</span></div>
      <div class="metric"><b>${Number(sayac.okundu || 0)}</b><span>🔵 Mesaj okundu</span></div>
      <div class="metric"><b>${Number(sayac.dogrulandi || 0)}</b><span>✅ Çözüm doğrulandı</span></div>
      <div class="metric"><b>${Number(sayac.devam_ediyor || 0)}</b><span>🔴 Sorun devam ediyor</span></div>
      <div class="metric"><b>${Number(sayac.bekleniyor || 0)}</b><span>🟠 Geri dönüş bekleniyor</span></div>
    </div>`;

    const tabs = `<div class="queue-tabs" style="margin-bottom:10px">${filtreler
      .map(
        ([k, lbl]) =>
          `<button type="button" data-cozum-filtre="${esc(k)}" class="${
            currentFilter === k ? 'primary' : ''
          }">${esc(lbl)}</button>`
      )
      .join('')}</div>`;

    const list = rows.length
      ? rows
          .map((x) => {
            const historyCount = Array.isArray(x.gecmis) ? x.gecmis.length : 0;
            return `<article class="panel" style="margin-bottom:10px">
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px">${renderStatusBadges(x, esc)}</div>
              <div><b>${esc(x.nickname || 'Kullanıcı')}</b> <small>#${esc(x.display_id ?? '—')}</small> · <small>${esc(x.kaynak_kanal || '')} (${esc(x.dis_kayit_id || '')})</small></div>
              ${x.konu_ozeti ? `<p style="margin:4px 0">${esc(x.konu_ozeti)}</p>` : ''}
              ${x.dm_hata ? `<p class="meta" style="margin:4px 0">DM hatası: ${esc(x.dm_hata)}</p>` : ''}
              ${x.kullanici_notu ? `<p class="meta" style="margin:4px 0">Kullanıcı notu: “${esc(x.kullanici_notu)}”</p>` : ''}
              ${x.push_hata ? `<p class="meta" style="margin:4px 0">Push uyarısı: ${esc(x.push_hata)}</p>` : ''}
              <small>Revizyon: ${esc(x.revision || 1)} · Yeniden açılış: ${esc(x.reopen_count || 0)} · Korunan geçmiş: ${esc(historyCount)}</small>
            </article>`;
          })
          .join('')
      : '<div class="empty-state">Bu filtrede sistem çözüm kaydı henüz yok.</div>';

    return `<section class="panel" style="margin-bottom:16px">
      <h2>Doğrudan Sistem DM Çözüm & Teyit Takibi</h2>
      ${summary}
      ${tabs}
      <div>${list}</div>
    </section>`;
  }

  async function mountTracker(ctx, container, initialFilter) {
    if (!ctx || !container) return;
    let currentFilter = initialFilter || 'tumu';
    const esc = ctx.esc || defaultEsc;

    async function load() {
      container.innerHTML = '<div class="bos">Çözüm teyitleri yükleniyor…</div>';
      try {
        const data = await ctx.rpc('yonetim_sikayet_cozum_durumlari', {
          p_filtre: currentFilter,
          p_limit: 50,
          p_offset: 0,
        });
        container.innerHTML = renderTrackerPanel(data, currentFilter, esc);
        container.querySelectorAll('[data-cozum-filtre]').forEach((btn) => {
          btn.onclick = () => {
            currentFilter = btn.dataset.cozumFiltre || 'tumu';
            load();
          };
        });
      } catch (err) {
        const msg = String((err && err.message) || err || '');
        if (msg.includes('yonetim_sikayet_cozum_durumlari') || msg.includes('404')) {
          container.innerHTML =
            '<section class="panel" style="margin-bottom:16px"><h2>Doğrudan Sistem DM Çözüm & Teyit Takibi</h2><p class="meta">Canlı veritabanı güncellemesi bekleniyor.</p></section>';
          return;
        }
        container.innerHTML = `<section class="panel"><p role="alert">${esc(
          ctx.errorText ? ctx.errorText(err) : 'Çözüm durumları alınamadı.'
        )}</p></section>`;
      }
    }

    await load();
  }

  const api = {
    isNonTerminalText,
    submitPanelResolution,
    renderStatusBadges,
    renderTrackerPanel,
    mountTracker,
  };

  root.PuffySikayetCozumTakip = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window === 'undefined' ? globalThis : window);
