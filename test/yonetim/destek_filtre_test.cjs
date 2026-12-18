const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
test('Öncelikli kutu ve taslak koruması',async()=>{
 const window={},calls=[],location={hash:'#destek'},nodes={};
 const root={querySelector:k=>nodes[k]??={},querySelectorAll:()=>[],replaceChildren(){}};
 const document={createElement:()=>({}),querySelector:k=>k==='#s-destek'?root:null,querySelectorAll:()=>[]};
 vm.runInNewContext(fs.readFileSync('yonetim/destek.js','utf8'),{window,document,location,URLSearchParams,clearTimeout,setTimeout:f=>f()});
 window.PuffyDestek.init({caps:{admin:true},sb:{rpc:async(k,p)=>{calls.push([k,p]);return {data:{sayac:{acik:25},gruplar:{destek:1,incele:3,basvuru:2},rows:[{id:1,grup:'incele',konu:'<x>'}]}}}}});
 window.PuffyDestek.route('destek');await new Promise(setImmediate);
 assert.equal(calls[0][1].p_grup,'aktif');
 assert.match(nodes['[data-groups]'].innerHTML,/Öncelikli \(6\)/);
 assert.match(nodes['[data-liste]'].innerHTML,/&lt;x&gt;/);
 location.hash='#destek?id=1';window.PuffyDestek.refresh();assert.equal(calls.length,1);
});
