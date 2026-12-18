const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm'), crypto=require('node:crypto');
const read=name=>fs.readFileSync(__dirname+'/../../yonetim/'+name,'utf8');
test('Panel sahibi kontrolü ve güncel betik bütünlüğü',()=>{
 const html=read('index.html');
 assert.match(html,/if\(panelCaps.owner\)\{\s+const version=puffyPanelOturum.epoch;\s+window.PuffyForgeMedia/);
 for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))
   assert.ok(html.includes("'sha256-"+crypto.createHash('sha256').update(script).digest('base64')+"'"));
});
async function fixture(){
 const el={},box={querySelector:k=>el[k]??={}};
 const window={confirm:()=>true};
 vm.runInNewContext(read('forge-media.js'),{window,document:{createElement:()=>box}});
 const calls=[];
 let active=false;
 const client={rpc:async(name,args)=>{
   calls.push(name);
   if(name==='forge_media_status')return {data:{active,expires:'2026-12-20T00:00:00Z'}};
   assert.ok(['yonetim_forge_media_lease','yonetim_forge_media_lease_30d'].includes(name));
   active=args.p_worker!==null;
   return {data:active?{id:'ok'}:{revoked:true}};
 }};
 await window.PuffyForgeMedia({querySelector:()=>({before(){}})},client,()=>true);
 return {window,client,calls,month:el['[data-month]'],grant:el['[data-grant]'],stop:el['[data-stop]'],check:el['[data-check]']};
}
test('Açılış salt okunur, açık izin ve iptal sunucudan doğrulanır',async()=>{
 const {calls,grant,stop}=await fixture();
 assert.deepEqual(calls,['forge_media_status']);
 await grant.onclick();assert.equal(stop.disabled,false);assert.equal(grant.disabled,true);
 await stop.onclick();assert.equal(stop.disabled,true);assert.equal(grant.disabled,false);
 assert.equal(calls.length,5);
});
test('Vazgeçme ve bağlantı kaybında yetki tekrarlanmaz',async()=>{
 const {window,client,calls,grant,stop,check}=await fixture();
 window.confirm=()=>false;await grant.onclick();assert.equal(calls.length,1);
 window.confirm=()=>true;client.rpc=async()=>{throw Error('offline')};
 await grant.onclick();assert.ok(stop.disabled && grant.disabled && !check.disabled);
});

test('30 gün yalnız açık seçimle başlar, aynı iptal ile kapanır', async()=>{
 const {window,month,grant,calls,stop}=await fixture();
 await grant.onclick();
 assert.equal(calls[1],'yonetim_forge_media_lease');
 assert.equal(month.disabled,false);
 window.confirm=()=>false;
 await month.onclick();
 assert.equal(calls.length,3);
 window.confirm=()=>true;
 await month.onclick();
 assert.equal(calls[3],'yonetim_forge_media_lease_30d');
 assert.equal(stop.disabled,false);
 await stop.onclick();
 assert.equal(stop.disabled,true);
});
