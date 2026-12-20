'use strict';
(function (root) {
  function formatRemaining(totalSeconds) {
    const secs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const days = Math.floor(secs / 86400);
    const hours = Math.floor((secs % 86400) / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const remSecs = secs % 60;
    if (days > 0) {
      return `${days} gün ${hours} sa ${mins} dk`;
    }
    return `${hours} sa ${mins} dk ${remSecs} sn`;
  }

  function PuffyForgeComplaint(dialog, client, current) {
    const box = document.createElement('section');
    box.dataset.forgeComplaint = '1';
    box.innerHTML =
      '<h3>Şikâyet Çözüm Servisi</h3>' +
      '<p>Telegram şikâyet çözüm DM’leri ve zamanlayıcıları için kısıtlı servis hesabına süreli yetki verir. Yetki süresi dolduğunda veya iptal edildiğinde açık kayıtlar otomatik olarak admin takip akışına döner. Forge Medya yetkilerinden bağımsızdır.</p>' +
      '<p role="status" aria-live="polite">Yetki kontrol ediliyor…</p>' +
      '<p data-remaining class="meta"></p>' +
      '<button type="button" data-grant-24h disabled>24 saat etkinleştir</button> ' +
      '<button type="button" data-grant-30d disabled>30 gün etkinleştir</button> ' +
      '<button type="button" data-stop class="danger" disabled>Anında iptal et</button> ' +
      '<button type="button" data-check disabled>Durumu yenile</button>';

    const anchor = dialog.querySelector('[data-mfa-approvals]');
    if (anchor) anchor.before(box);
    else dialog.append(box);

    const note = box.querySelector('[role=status]');
    const remEl = box.querySelector('[data-remaining]');
    const grant24 = box.querySelector('[data-grant-24h]');
    const grant30 = box.querySelector('[data-grant-30d]');
    const stop = box.querySelector('[data-stop]');
    const check = box.querySelector('[data-check]');

    let busy = false;
    let countdownTimer = null;

    function clearCountdown() {
      if (countdownTimer) {
        clearInterval(countdownTimer);
        countdownTimer = null;
      }
    }

    function startCountdown(initialRemainingSeconds) {
      clearCountdown();
      const baseMs = Date.now();
      const startSecs = Math.max(0, Math.floor(Number(initialRemainingSeconds) || 0));
      const updateText = () => {
        if (!current()) {
          clearCountdown();
          return;
        }
        const elapsed = Math.floor((Date.now() - baseMs) / 1000);
        const left = Math.max(0, startSecs - elapsed);
        remEl.textContent = left > 0
          ? 'Kalan süre: ' + formatRemaining(left)
          : 'Yetki süresi doldu (admin takip akışı devrede).';
        if (left <= 0) {
          clearCountdown();
          grant24.disabled = false;
          grant30.disabled = false;
          stop.disabled = true;
        }
      };
      updateText();
      if (startSecs > 0 && typeof setInterval === 'function') {
        countdownTimer = setInterval(updateText, 1000);
      }
    }

    function mapError(error) {
      const msg = String(error?.message || error || '');
      if (/MFA|REAUTH|FRESH_MFA/.test(msg)) {
        return 'İki adımlı doğrulamayı yenile ve durumu kontrol et.';
      }
      if (/SERVICE_IDENTITY_NOT_PROVISIONED/.test(msg)) {
        return 'Şikâyet servis kimliği henüz oluşturulmamış.';
      }
      return 'Yetki doğrulanamadı. Tekrar işlem yapmadan önce durumu yenile.';
    }

    async function run(action) {
      if (busy || !current()) return;
      if (action) {
        const promptText = action === 'etkinlestir_24s'
          ? 'Şikâyet Çözüm Servisi için 24 saatlik kısıtlı yetkiyi açmak istiyor musun?'
          : action === 'etkinlestir_30g'
          ? 'Şikâyet Çözüm Servisi için 30 günlük kısıtlı yetkiyi açmak istiyor musun?'
          : 'Şikâyet Çözüm Servisi yetkisini anında iptal etmek istiyor musun? Bekleyen kayıtlar admin takibine devredilir.';
        if (typeof root.confirm === 'function' && !root.confirm(promptText)) return;
      }

      busy = grant24.disabled = grant30.disabled = stop.disabled = check.disabled = true;
      note.textContent = 'Yetki kontrol ediliyor…';
      try {
        if (action) {
          const response = await client.rpc('yonetim_forge_sikayet_servis_yonet', { p_islem: action });
          if (!current()) return;
          if (response.error) throw response.error;
          if (action === 'kapat' ? response.data?.revoked !== true : !response.data?.id) {
            throw new Error('INVALID_LEASE_RESPONSE');
          }
        }
        const { data, error } = await client.rpc('forge_sikayet_servis_durumu');
        if (!current()) return;
        if (error) throw error;
        if (typeof data?.active !== 'boolean' || (data.active && !Number.isFinite(Date.parse(data.expires)))) {
          throw new Error('INVALID_STATUS_RESPONSE');
        }
        if (data.active) {
          note.textContent =
            'Yetki açık · Bitiş ' +
            new Date(data.expires).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) +
            ' (Türkiye saati)';
          const rem = data.remaining_seconds != null
            ? Number(data.remaining_seconds)
            : Math.max(0, Math.floor((Date.parse(data.expires) - (Date.parse(data.server_now) || Date.now())) / 1000));
          startCountdown(rem);
          grant24.disabled = false;
          grant30.disabled = false;
          stop.disabled = false;
        } else {
          clearCountdown();
          if (data.provisioned === false) {
            note.textContent = 'Yetki kapalı · Servis kimliği henüz oluşturulmamış';
            remEl.textContent = '';
            grant24.disabled = true;
            grant30.disabled = true;
          } else {
            note.textContent = 'Yetki kapalı';
            remEl.textContent = 'Otomatik admin takip akışı aktif.';
            grant24.disabled = false;
            grant30.disabled = false;
          }
          stop.disabled = true;
        }
      } catch (error) {
        clearCountdown();
        if (current()) {
          note.textContent = mapError(error);
          remEl.textContent = '';
        }
      } finally {
        busy = false;
        if (current()) check.disabled = false;
      }
    }

    grant24.onclick = () => run('etkinlestir_24s');
    grant30.onclick = () => run('etkinlestir_30g');
    stop.onclick = () => run('kapat');
    check.onclick = () => run();
    return run();
  }

  PuffyForgeComplaint.formatRemaining = formatRemaining;
  root.PuffyForgeComplaint = PuffyForgeComplaint;
  if (typeof module !== 'undefined') module.exports = PuffyForgeComplaint;
})(typeof window === 'undefined' ? globalThis : window);
