const CACHE="pel525-v105";
const FILES=["./","index.html","manifest.json","icon-180.png","icon-512.png",
"forms.html","home.html","atp.html","atpread.js","flow.js","office.html","instr.html","fill935.js","fiq.js","pplq.js","cplq.js","qbank.js","hm.js","sigpad.js","935.pdf","fill.js","docs.js","layout.js","pdf-lib.min.js","pdfread.js","pdf.min.js","pdf.worker.min.js","320A.pdf","320B.pdf","420A.pdf","1000.pdf","220A.pdf","521.pdf",
"https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.all(FILES.map(f=>c.add(f).catch(()=>{})))));self.skipWaiting();});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("pel525-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",e=>{if(e.request.method!=="GET")return;
 e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(CACHE).then(c=>c.put(e.request,cp)).catch(()=>{});return r;})
 .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(m=>m||caches.match("index.html"))));});
