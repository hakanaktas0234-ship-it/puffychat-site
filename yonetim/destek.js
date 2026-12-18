/* #22 (2026-10-11): birleşik destek kutusu. Kanallar: puffychat.com destek formu, uygulama içi
   talep ve destek@puffychat.com e-postası (Apps Script köprüsü). Yanıt; e-postaya ve kullanıcı
   biliniyorsa uygulamada Puffy DM'ine gider. */
(function(root){
 'use strict';
 let ctx=null,serial=0,durumSec='acik',grupSec='aktif',offset=0,timer;
 const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const t=s=>{if(!s)return '—';try{return new Date(s).toLocaleString('tr-TR');}catch{return String(s);}};
 const kanalAdi={site:'puffychat.com formu',uygulama:'Uygulama',eposta:'E-posta'},durumAdi={acik:'Açık',yanitlandi:'Yanıtlandı',kapali:'Kapalı'};
 const rpc=async(n,a)=>{const {data,error}=await ctx.sb.rpc(n,a);if(error)throw error;return data;};
 const hata=e=>{const m=String(e?.message||e);return m.includes('MFA_REQUIRED')?'Güvenlik doğrulamanı yenilemek için yeniden giriş yap.':m.includes('NOT_AUTHORIZED')?'Bu işlem için yetkin yok.':m.includes('REQUEST_NOT_FOUND')?'Talep bulunamadı.':m.includes('INVALID_REQUEST')?'Mesaj 2–4000 karakter olmalı.':'İşlem tamamlanamadı.';};
 function init(c){stop();ctx=c;if(!c?.caps?.admin)return;const nav=document.createElement('div');nav.id='destek-nav';nav.innerHTML='<div class="nav-caption">Destek</div><a class="menu" href="#destek">Destek kutusu</a>';document.querySelector('#uyg nav')?.append(nav);if(!document.querySelector('#s-destek')){const s=document.createElement('section');s.id='s-destek';s.className='hidden';document.querySelector('.workspace')?.append(s);}}
 function stop(){clearTimeout(timer);durumSec='acik';grupSec='aktif';offset=0;serial++;ctx=null;document.querySelector('#destek-nav')?.remove();document.querySelector('#s-destek')?.replaceChildren();}
 function route(hash){const [ad,q]=hash.split('?');if(ad!=='destek')return false;if(!ctx?.caps?.admin){location.hash='ozet';return true;}document.querySelectorAll('.workspace > [id^="s-"]').forEach(e=>e.classList.toggle('hidden',e.id!=='s-destek'));const p=new URLSearchParams(q||'');p.get('kopru')?kopru():p.get('id')?dosya(p.get('id')):kutu();return true;}
 const groups={aktif:'Öncelikli',destek:'Müşteri desteği',basvuru:'Başvurular',kritik:'Kritik',incele:'İncelenecek',kurumsal:'Kurumsal',arsiv:'Otomatik iletiler',tumu:'Tümü'};
 function refresh(){
  clearTimeout(timer);
  timer=setTimeout(()=>{if(ctx?.caps.admin&&location.hash==='#destek'&&document.querySelector('#s-destek [data-liste]'))kutu(true);},250);
 }
 async function kutu(soft=false){const n=++serial,r=document.querySelector('#s-destek');
  if(!soft)r.innerHTML='<div class="page-title"><div><div class="eyebrow">Destek</div><h1>Destek kutusu</h1><p>puffychat.com formu, uygulama ve destek@puffychat.com tek yerde. Yanıtın kullanıcıya e-posta ve uygulamada Puffy mesajı olarak gider.</p></div><div>'+(ctx.caps.owner?'<a class="menu" href="#destek?kopru=1">E-posta köprüsü kurulumu</a>':'')+'</div></div><div class="queue-tabs">'+['acik','yanitlandi','kapali'].map(d=>'<button data-d="'+d+'" class="'+(durumSec===d?'primary':'')+'">'+durumAdi[d]+' <b data-say="'+d+'"></b></button>').join('')+'</div><div class="queue-tabs" data-groups></div><p>Öncelikli listede müşteri desteği, başvurular, kritik ve belirsiz iletiler yer alır. Gruplama talebin durumunu değiştirmez.</p><section class="panel" data-liste><div class="skeleton"></div></section>';
  r.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{durumSec=b.dataset.d;offset=0;kutu();});
  try{const d=await rpc('yonetim_destek_filtreli',{p_durum:durumSec,p_grup:grupSec,p_limit:25,p_offset:offset});if(n!==serial)return;
   if(offset&&!d.rows?.length){offset=0;return kutu();}
   const g={...d.gruplar,tumu:Number(d.sayac?.[durumSec])||0};
   g.aktif=['destek','kritik','basvuru','incele'].reduce((v,k)=>v+Number(g[k]||0),0);
   r.querySelector('[data-groups]').innerHTML=Object.entries(groups).map(([k,v])=>'<button data-g="'+k+'" aria-pressed="'+(k===grupSec)+'" class="'+(k===grupSec?'primary':'')+'">'+v+' ('+Number(g[k]||0)+')</button>').join('');
   r.querySelectorAll('[data-g]').forEach(b=>b.onclick=()=>{grupSec=b.dataset.g;offset=0;kutu();});
   for(const [k,v] of Object.entries(d.sayac||{})){const el=r.querySelector('[data-say="'+k+'"]');if(el)el.textContent='('+v+')';}
   r.querySelector('[data-liste]').innerHTML=(d.rows||[]).length?d.rows.map(x=>'<a class="approval-row" href="#destek?id='+esc(x.id)+'"><span><strong>'+esc(groups[x.grup]||groups.incele)+' · '+esc(x.no)+' · '+esc(x.konu)+'</strong><small>'+esc(x.kimden||'—')+' · '+esc(kanalAdi[x.kanal]||x.kanal)+' · son mesaj '+esc(t(x.son_mesaj_at))+(x.atanan_adi?' · '+esc(x.atanan_adi):' · Atanmadı')+'</small></span><span>Aç →</span></a>').join(''):'<div class="empty-state">Bu bölümde talep yok.</div>';
   if(d.total>25){
    r.querySelector('[data-liste]').innerHTML+='<button data-prev '+(!offset?'disabled':'')+'>Önceki</button> '+(offset+1)+'–'+(offset+d.rows.length)+' / '+Number(d.total)+' <button data-next '+(offset+25>=d.total?'disabled':'')+'>Sonraki</button>';
    r.querySelector('[data-prev]').onclick=()=>{offset-=25;kutu();};
    r.querySelector('[data-next]').onclick=()=>{offset+=25;kutu();};
   }
  }catch(e){if(n===serial)r.querySelector('[data-liste]').innerHTML='<p role="alert">'+esc(hata(e))+'</p>';}}
 async function dosya(id){const n=++serial,r=document.querySelector('#s-destek');
  r.innerHTML='<div class="page-title"><div><div class="eyebrow">Destek</div><h1>Talep</h1></div><div><a class="menu" href="#destek">← Kutu</a></div></div><section data-dosya><div class="skeleton"></div></section>';
  try{const d=await rpc('yonetim_destek_dosyasi',{p_id:id});if(n!==serial)return;const k=d.kullanici;
   const son=(d.giden_eposta||[]).slice(-1)[0];
   r.querySelector('[data-dosya]').innerHTML='<section class="panel"><h2>'+esc(d.no)+' · '+esc(d.konu)+'</h2><dl class="key-values"><div><dt>Kanal</dt><dd>'+esc(kanalAdi[d.kanal]||d.kanal)+'</dd></div><div><dt>Kimden</dt><dd>'+(k?'<a href="#kullanici/'+esc(k.user_id)+'">'+esc(k.ad)+' #'+esc(k.display_id)+'</a>':esc(d.ad||'—'))+(d.eposta?' · '+esc(d.eposta):'')+'</dd></div><div><dt>Durum</dt><dd>'+esc(durumAdi[d.durum]||d.durum)+'</dd></div><div><dt>Açılış</dt><dd>'+esc(t(d.tarih))+'</dd></div><div><dt>Sorumlu</dt><dd>'+esc(d.atanan_adi||'—')+'</dd></div>'+(son?'<div><dt>Son e-posta</dt><dd>'+esc(son.durum==='gonderildi'?'Gönderildi':son.durum==='hata'?'Gönderilemedi: '+(son.hata||''):'Kuyrukta (köprü 5 dk içinde gönderir)')+'</dd></div>':'')+'</dl></section>'+
    '<section class="panel destek-akis">'+(d.mesajlar||[]).map(m=>'<article class="destek-mesaj '+(m.yon==='giden'?'giden':'gelen')+'"><small>'+(m.yon==='giden'?'Puffy'+(m.yazan?' · '+esc(m.yazan):''):'Kullanıcı')+' · '+esc(t(m.tarih))+'</small><p>'+esc(m.govde).replace(/\n/g,'<br>')+'</p></article>').join('')+'</section>'+
    '<form class="panel" data-yanit><label>Yanıt<textarea name="m" required minlength="2" maxlength="4000" rows="6"></textarea></label><label class="notice-toggle"><input type="checkbox" name="kapat"> Yanıtla ve talebi kapat</label><p class="note">Yanıt '+(d.kanal==='uygulama'?'kullanıcıya uygulamada Puffy mesajı olarak':'e-postaya'+(k?' ve uygulamada Puffy mesajı olarak':''))+' gider.</p><p role="alert" class="dialog-error"></p><div class="dialog-actions">'+(d.durum!=='kapali'?'<button type="button" data-kapat>Yanıtsız kapat</button>':'<button type="button" data-ac>Yeniden aç</button>')+'<button class="primary">Gönder</button></div></form>';
   const f=r.querySelector('[data-yanit]');
   f.onsubmit=async e=>{e.preventDefault();const fd=new FormData(f);f.querySelectorAll('button').forEach(b=>b.disabled=true);try{await rpc('yonetim_destek_yanitla',{p_id:id,p_mesaj:String(fd.get('m')||''),p_kapat:fd.get('kapat')==='on'});dosya(id);}catch(err){f.querySelector('[role=alert]').textContent=hata(err);f.querySelectorAll('button').forEach(b=>b.disabled=false);}};
   const dur=async v=>{try{await rpc('yonetim_destek_durum',{p_id:id,p_durum:v});dosya(id);}catch(err){f.querySelector('[role=alert]').textContent=hata(err);}};
   f.querySelector('[data-kapat]')?.addEventListener('click',()=>dur('kapali'));f.querySelector('[data-ac]')?.addEventListener('click',()=>dur('acik'));
  }catch(e){if(n===serial)r.querySelector('[data-dosya]').innerHTML='<p role="alert">'+esc(hata(e))+'</p>';}}
 async function kopru(){const n=++serial,r=document.querySelector('#s-destek');
  r.innerHTML='<div class="page-title"><div><div class="eyebrow">Destek</div><h1>E-posta köprüsü kurulumu</h1><p>destek@puffychat.com postalarının panele düşmesi ve yanıtların o adresten gitmesi için bir kez yapılır.</p></div><div><a class="menu" href="#destek">← Kutu</a></div></div>'+
   '<section class="panel"><ol><li><b>hakan@puffychat.com</b> hesabıyla (destek@ bu hesabın takma adı) <b>script.google.com</b> → Yeni proje. Kurulu proje: “Puffy Destek Köprüsü”.</li><li>Depodaki <code>docs/destek_eposta_apps_script.gs</code> dosyasının tamamını yapıştır.</li><li>Proje ayarları → Komut dosyası özellikleri → <code>KOPRU_ANAHTARI</code> = aşağıdaki anahtar.</li><li><code>kur</code> fonksiyonunu bir kez çalıştır ve izinleri onayla.</li></ol><p class="note">Anahtar gizlidir; kimseyle paylaşma. Görüntülemen yönetim kaydına yazılır.</p><button data-goster class="primary">Anahtarı göster</button><div data-anahtar></div></section>';
  r.querySelector('[data-goster]').onclick=async()=>{try{const d=await rpc('yonetim_destek_kopru_anahtari');if(n!==serial)return;r.querySelector('[data-anahtar]').innerHTML='<dl class="key-values"><div><dt>KOPRU_ANAHTARI</dt><dd><code style="user-select:all">'+esc(d.anahtar)+'</code></dd></div><div><dt>Son gelen e-posta</dt><dd>'+esc(d.son_gelen?t(d.son_gelen):'Henüz yok')+'</dd></div><div><dt>Gönderilmeyi bekleyen</dt><dd>'+esc(d.bekleyen_giden)+'</dd></div></dl>';}catch(e){r.querySelector('[data-anahtar]').innerHTML='<p role="alert">'+esc(hata(e))+'</p>';}};}
 root.PuffyDestek={init,stop,route,refresh};
})(window);
