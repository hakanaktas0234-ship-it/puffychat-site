'use strict';
window.PuffyForgeMedia = function (dialog, client, current) {
  const worker = '37c2e64e-6042-41fb-a180-a0382c8bb3be';
  const box = document.createElement('section');
  box.innerHTML = '<h3>Forge Medya</h3>' +
    '<p>Panel kapalıyken de yeni profil fotoğrafları, sabit oda temaları ve Shorts için otomatik onaya 24 saat izin verir. Ret ve mali işlemler bu izne dahil değildir.</p>' +
    '<p role="status" aria-live="polite">Yetki kontrol ediliyor…</p>' +
    '<button type="button" data-grant disabled>24 saat etkinleştir</button> ' +
    '<button type="button" data-stop disabled>Yetkiyi kapat</button> ' +
    '<button type="button" data-check disabled>Durumu yenile</button>';
  dialog.querySelector('[data-mfa-approvals]').before(box);
  const note = box.querySelector('[role=status]');
  const grant = box.querySelector('[data-grant]');
  const stop = box.querySelector('[data-stop]');
  const check = box.querySelector('[data-check]');
  let busy = false;
  async function run(change) {
    if (busy || !current()) return;
    if (change && !window.confirm(change === 'grant'
      ? 'Forge Medya için 24 saatlik otomatik onay iznini açmak istiyor musun?'
      : 'Forge Medya yetkisini şimdi kapatmak istiyor musun?')) return;
    busy = grant.disabled = stop.disabled = check.disabled = true;
    note.textContent = 'Yetki kontrol ediliyor…';
    try {
      if (change) {
        const response = await client.rpc('yonetim_forge_media_lease', {p_worker:change === 'grant' ? worker : null});
        if (!current()) return;
        if (response.error) throw response.error;
        if (change === 'grant' ? !response.data?.id : response.data?.revoked !== true) throw new Error();
      }
      const {data,error} = await client.rpc('forge_media_status');
      if (!current()) return;
      if (error) throw error;
      if (typeof data?.active !== 'boolean' || (data.active && !Number.isFinite(Date.parse(data.expires)))) throw new Error();
      note.textContent = data.active
        ? 'Yetki açık · Bitiş ' + new Date(data.expires).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}) + ' (Türkiye saati)'
        : 'Yetki kapalı';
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
  grant.onclick = () => run('grant');
  stop.onclick = () => run('stop');
  check.onclick = () => run();
  return run();
};
