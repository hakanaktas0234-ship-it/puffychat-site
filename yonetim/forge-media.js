'use strict';
window.PuffyForgeMedia = function (dialog, client, current) {
  const worker = '37c2e64e-6042-41fb-a180-a0382c8bb3be';
  const box = document.createElement('section');
  box.innerHTML = '<h3>Forge Medya</h3>' +
    '<p>Panel kapalıyken de yeni profil fotoğrafları, sabit oda temaları ve Shorts için otomatik onaya izin verir. Yalnız tamamen siyah, boş veya içeriği seçilemeyecek kadar bulanık yeni sabit profil fotoğrafları reddedilebilir. Mevcut fotoğraf korunur. Mali işlem yapılamaz.</p>' +
    '<p role="status" aria-live="polite">Yetki kontrol ediliyor…</p>' +
    '<button type="button" data-grant disabled>24 saat etkinleştir</button> ' +
    '<button type="button" data-month disabled>30 gün etkinleştir</button> ' +
    '<button type="button" data-stop disabled>Yetkiyi kapat</button> ' +
    '<button type="button" data-check disabled>Durumu yenile</button>';
  dialog.querySelector('[data-mfa-approvals]').before(box);
  const note = box.querySelector('[role=status]');
  const grant = box.querySelector('[data-grant]');
  const month = box.querySelector('[data-month]');
  const stop = box.querySelector('[data-stop]');
  const check = box.querySelector('[data-check]');
  let busy = false;
  async function run(change) {
    if (busy || !current()) return;
    if (change && !window.confirm(change === 'month'
      ? 'Mevcut izin varsa yerine şimdi başlayacak 30 günlük otomatik onay ve sınırlı profil fotoğrafı ret iznini açmak istiyor musun?'
      : change === 'grant'
      ? 'Forge Medya için 24 saatlik otomatik onay ve sınırlı profil fotoğrafı ret iznini açmak istiyor musun?'
      : 'Forge Medya yetkisini şimdi kapatmak istiyor musun?')) return;
    busy = month.disabled = grant.disabled = stop.disabled = check.disabled = true;
    note.textContent = 'Yetki kontrol ediliyor…';
    try {
      if (change) {
        const response = await client.rpc(change === 'month' ? 'yonetim_forge_media_lease_30d' : 'yonetim_forge_media_lease', {p_worker:change === 'stop' ? null : worker});
        if (!current()) return;
        if (response.error) throw response.error;
        if (change !== 'stop' ? !response.data?.id : response.data?.revoked !== true) throw new Error();
      }
      const {data,error} = await client.rpc('forge_media_status');
      if (!current()) return;
      if (error) throw error;
      if (typeof data?.active !== 'boolean' || (data.active && !Number.isFinite(Date.parse(data.expires)))) throw new Error();
      note.textContent = data.active
        ? 'Yetki açık · Bitiş ' + new Date(data.expires).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}) + ' (Türkiye saati)'
        : 'Yetki kapalı';
      if (change && data.active !== (change !== 'stop')) throw new Error();
      month.disabled = false;
      month.textContent = data.active ? 'Bugünden itibaren 30 gün yenile' : '30 gün etkinleştir';
      grant.disabled = data.active;
      stop.disabled = !data.active;
    } catch (error) {
      if (current()) note.textContent = /MFA|REAUTH/.test(error?.message || '')
        ? 'İki adımlı doğrulamayı yenile ve durumu kontrol et.'
        : 'Yetki doğrulanamadı. Tekrar işlem yapmadan önce durumu yenile.';
    } finally {
      busy = false;
      if (current()) check.disabled = false;
    }
  }
  month.onclick = () => run('month');
  grant.onclick = () => run('grant');
  stop.onclick = () => run('stop');
  check.onclick = () => run();
  return run();
};
