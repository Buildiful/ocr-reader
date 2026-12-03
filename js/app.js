'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const ui = Object.fromEntries(['camera','upload','cameraFile','imageFile','cameraPanel','video','capture','closeCamera','language','previewPanel','preview','rotate','recognize','clearImage','status','progress','cancelScan','text','read','pause','stop','speechStatus','voice','rate','rateValue','voiceNote','copy','clearText'].map(id => [id,$(id)]));
  const track = name => window.BuildifulAnalytics?.track(name);
  const status = msg => { ui.status.textContent = msg; };
  const speechStatus = msg => { ui.speechStatus.textContent = msg; };
  const source = document.createElement('canvas');
  let hasImage = false, scan = null, worker = null, workerLang = '', libraryPromise, stream = null, cameraRequest = 0, imageRequest = 0;
  const synth = typeof window.SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : null;
  let voices = [], speaking = false, paused = false, speechId = 0, chunks = [], chunkIndex = 0, utterance = null, voiceForRead = null, rateForRead = 1, localeForRead = 'en';
  const locale = () => ui.language.selectedOptions[0].dataset.locale;
  function refresh() {
    const busy = !!scan;
    ui.cancelScan.hidden = !busy;
    ui.progress.hidden = !busy;
    ui.camera.disabled = ui.upload.disabled = ui.language.disabled = busy;
    ui.rotate.disabled = ui.recognize.disabled = ui.clearImage.disabled = busy || !hasImage;
    ui.read.disabled = !synth || !ui.text.value.trim() || speaking || busy;
    ui.pause.disabled = ui.stop.disabled = !speaking;
    ui.pause.textContent = paused ? 'Resume' : 'Pause';
    ui.copy.disabled = ui.clearText.disabled = !ui.text.value;
  }
  function loadLibrary() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (!libraryPromise) libraryPromise = new Promise((resolve,reject) => {
      const script = document.createElement('script');
      const fail = () => { clearTimeout(timer); script.remove(); libraryPromise = null; reject(new Error('OCR download failed')); };
      const timer = setTimeout(fail,30000);
      script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';
      script.onload = () => { clearTimeout(timer); if (window.Tesseract) resolve(window.Tesseract); else fail(); };
      script.onerror = fail;
      document.head.append(script);
    });
    return libraryPromise;
  }
  const retire = w => { if (w) Promise.resolve(w.terminate()).catch(() => {}); };
  function cancelScan(message = 'Scan cancelled.') {
    if (!scan) return;
    const current = scan; scan = null; clearTimeout(current.timer);
    if (worker === current.worker) { worker = null; workerLang = ''; }
    retire(current.worker); status(message); refresh();
  }
  function progress(m, current) {
    if (scan !== current) return;
    const phase = m.status || '';
    if (phase === 'recognizing text') {
      const pct = Math.round(Math.max(0,Math.min(1,m.progress || 0))*100);
      ui.progress.value = pct;
      // Limit live-region updates so screen readers are not flooded.
      const step = Math.floor(pct/25)*25;
      if (current.step !== step) { current.step = step; status(`Recognizing text… ${step}%`); }
    } else {
      ui.progress.removeAttribute('value');
      if (current.phase !== phase) { current.phase = phase; status(phase.includes('language') ? 'Loading language model…' : 'Preparing text recognition…'); }
    }
  }
  async function recognize() {
    if (!hasImage || scan) return;
    stopSpeech(false);
    const current = {worker:null,step:-1,phase:'',timer:null};
    scan = current; ui.progress.removeAttribute('value'); status('Preparing text recognition…'); refresh();
    current.timer = setTimeout(() => { if (scan === current) cancelScan('Scan timed out. Check your connection and try Scan again.'); },180000);
    const lang = ui.language.value;
    try {
      const engine = await loadLibrary();
      if (scan !== current) return;
      if (worker && workerLang !== lang) { retire(worker); worker = null; workerLang = ''; }
      if (!worker) {
        const created = await engine.createWorker(lang, 1, {
          workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js',
          corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0',
          langPath:'https://cdn.jsdelivr.net/npm/@tesseract.js-data/'+lang+'/4.0.0_best_int',
          logger: m => { if (scan) progress(m,scan); },
          errorHandler: e => { if (scan === current || (worker && scan?.worker === worker)) console.warn('OCR worker error',e?.name || 'Error'); }
        });
        if (scan !== current) { retire(created); return; }
        worker = created; workerLang = lang;
      }
      current.worker = worker;
      const result = await worker.recognize(source);
      if (scan !== current) return;
      const text = result.data.text.trim();
      if (text) { ui.text.value = text; ui.text.lang = locale(); status('Text ready. Select Read aloud to listen.'); track('ocr_complete'); }
      else { status('No text found. Try a sharper, well-lit photo. Existing text is unchanged.'); }
    } catch (error) {
      if (scan !== current) return;
      retire(worker); worker = null; workerLang = '';
      status('Could not recognize text. Check your connection and try Scan again.');
    } finally {
      clearTimeout(current.timer);
      if (scan === current) { scan = null; refresh(); }
    }
  }
  function showImage(img,w,h) {
    // Bound mobile memory use while preserving ordinary document text detail.
    const scale = Math.min(1, 3000/Math.max(w,h), Math.sqrt(6000000/(w*h)));
    source.width = Math.max(1,Math.round(w*scale)); source.height = Math.max(1,Math.round(h*scale));
    const ctx = source.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,source.width,source.height); ctx.drawImage(img,0,0,source.width,source.height);
    hasImage = true; updatePreview();
  }
  function updatePreview() { ui.preview.src = source.toDataURL('image/jpeg',.86); ui.previewPanel.hidden = false; refresh(); }
  async function fromFile(file, eventName) {
    if (!file || scan) return;
    const request = ++imageRequest; closeCamera(); status('Opening image…');
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src=url; await img.decode();
      if (request !== imageRequest) return;
      showImage(img,img.naturalWidth,img.naturalHeight); track(eventName); await recognize();
    } catch { if (request === imageRequest) status('Could not open this image. Try a JPG, PNG or WebP image.'); }
    finally { URL.revokeObjectURL(url); }
  }
  function closeCamera() {
    cameraRequest++; if (stream) stream.getTracks().forEach(t=>t.stop()); stream=null; ui.video.srcObject=null; ui.cameraPanel.hidden=true;
  }
  async function openCamera() {
    if (scan) return;
    if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || !navigator.mediaDevices?.getUserMedia) { ui.cameraFile.click(); return; }
    closeCamera(); const id=++cameraRequest; status('Opening camera…');
    try {
      const next = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});
      if(id!==cameraRequest || scan){ next.getTracks().forEach(t=>t.stop()); return; }
      stream=next; ui.video.srcObject=stream; ui.cameraPanel.hidden=false; status('Position the text in the camera and select Capture.'); ui.capture.focus();
    } catch { if(id===cameraRequest) status('Camera unavailable. Allow camera access or upload an image.'); }
  }
  ui.camera.onclick=openCamera; ui.upload.onclick=()=>{ closeCamera(); ui.imageFile.click(); };
  ui.cameraFile.onchange=()=>{const f=ui.cameraFile.files[0];ui.cameraFile.value='';fromFile(f,'ocr_camera');};
  ui.imageFile.onchange=()=>{const f=ui.imageFile.files[0];ui.imageFile.value='';fromFile(f,'ocr_upload');};
  ui.closeCamera.onclick=()=>{closeCamera();status('Camera closed.');ui.camera.focus();};
  ui.capture.onclick=()=>{if(!ui.video.videoWidth){status('Camera is starting. Try Capture again.');return;} ++imageRequest;showImage(ui.video,ui.video.videoWidth,ui.video.videoHeight);closeCamera();track('ocr_camera');recognize();};
  ui.rotate.onclick=()=>{if(!hasImage||scan)return;const c=document.createElement('canvas');c.width=source.height;c.height=source.width;const ctx=c.getContext('2d');ctx.translate(c.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(source,0,0);showImage(c,c.width,c.height);recognize();};
  ui.recognize.onclick=recognize; ui.cancelScan.onclick=()=>{cancelScan();ui.recognize.focus();};
  ui.clearImage.onclick=()=>{++imageRequest;hasImage=false;source.width=source.height=1;ui.preview.removeAttribute('src');ui.previewPanel.hidden=true;status('Image removed.');refresh();ui.camera.focus();};
  ui.language.onchange=()=>{ui.text.lang=locale();updateVoices(true);if(hasImage)recognize();};
  function updateVoices(reset=false) {
    if (!synth) {ui.voice.disabled=true;ui.voiceNote.textContent='Speech is not supported in this browser.';return;}
    const oldVoice=ui.voice.value==='default'?null:voices[Number(ui.voice.value)]; voices=synth.getVoices();
    const lang=locale().split('-')[0].toLowerCase();
    const matching=v=>v.lang.toLowerCase().split('-')[0]===lang;
    const exact=v=>v.lang.toLowerCase()===locale().toLowerCase();
    const ordered=voices.map((v,i)=>({v,i})).sort((a,b)=>Number(matching(b.v))-Number(matching(a.v))||Number(b.v.localService)-Number(a.v.localService)||Number(exact(b.v))-Number(exact(a.v))||Number(b.v.default)-Number(a.v.default));
    ui.voice.replaceChildren();
    const def=new Option('Browser default (may be online)','default');ui.voice.add(def);
    for (const {v,i} of ordered) ui.voice.add(new Option(`${v.name} · ${v.lang}${v.localService?'':' (online)'}`,String(i)));
    const preferred=ordered.find(({v})=>matching(v)&&v.localService)||ordered.find(({v})=>matching(v));
    const oldIndex=oldVoice?voices.findIndex(v=>v.voiceURI===oldVoice.voiceURI && v.name===oldVoice.name && v.lang===oldVoice.lang):-1;
    ui.voice.value=!reset && oldIndex>=0?String(oldIndex):preferred?String(preferred.i):'default';
    voiceNote();
  }
  function voiceNote(){const v=voices[Number(ui.voice.value)];ui.voiceNote.textContent=ui.voice.value==='default'||!v||!v.localService?'This voice may send text to a speech provider.':'On-device voice.';}
  function splitText(text) {
    const parts=[]; let rest=text.trim();
    while(rest.length>240){let cut=240;const window=rest.slice(0,240);const match=[...window.matchAll(/[.!?。！？\n](?:\s|$)?/g)].pop();if(match&&match.index>65)cut=match.index+match[0].length;else{const space=window.lastIndexOf(' ');if(space>65)cut=space;}if(/[\uD800-\uDBFF]/.test(rest[cut-1]))cut--;parts.push(rest.slice(0,cut).trim());rest=rest.slice(cut).trim();}if(rest)parts.push(rest);return parts.filter(Boolean);
  }
  function stopSpeech(announce=true) {speechId++;speaking=false;paused=false;utterance=null;if(synth)synth.cancel();if(announce)speechStatus('Reading stopped.');else speechStatus('');refresh();}
  function playChunk(id) {
    if(id!==speechId||!speaking||paused)return;
    if(chunkIndex>=chunks.length){speaking=false;utterance=null;speechStatus('Reading complete.');refresh();return;}
    const u=new SpeechSynthesisUtterance(chunks[chunkIndex]);utterance=u;u.lang=voiceForRead?.lang||localeForRead;u.rate=rateForRead;if(voiceForRead)u.voice=voiceForRead;
    u.onend=()=>{if(id!==speechId||u!==utterance)return;utterance=null;chunkIndex++;if(!paused)playChunk(id);};
    u.onerror=()=>{if(id!==speechId||u!==utterance)return;stopSpeech(false);speechStatus('Could not read aloud. Try another voice or check your device’s speech settings.');};
    try{synth.speak(u);}catch{stopSpeech(false);speechStatus('Could not start speech. Try another voice.');}
  }
  ui.read.onclick=()=>{
    if(!synth||!ui.text.value.trim()||speaking)return;
    // Some browsers populate the voice list only after the first user action.
    if(!voices.length)updateVoices();
    const voice=ui.voice.value==='default'?null:voices[Number(ui.voice.value)];
    if(!voice?.localService&&!window.confirm('This voice may send text to your browser or device speech provider. Continue?'))return;
    stopSpeech(false);chunks=splitText(ui.text.value);chunkIndex=0;voiceForRead=voice;rateForRead=Number(ui.rate.value);localeForRead=locale();speaking=true;speechStatus('Reading aloud…');refresh();playChunk(speechId);track('read_aloud');
  };
  // Restart the current short passage on resume for consistent mobile behavior.
  ui.pause.onclick=()=>{if(!speaking)return;if(!paused){paused=true;speechId++;utterance=null;synth.cancel();speechStatus('Reading paused.');}else{paused=false;speechStatus('Reading aloud…');playChunk(speechId);}refresh();};
  ui.stop.onclick=()=>stopSpeech();ui.voice.onchange=voiceNote;ui.rate.oninput=()=>{ui.rateValue.value=`${Number(ui.rate.value)}×`;};
  ui.text.oninput=()=>{if(speaking)stopSpeech(false);refresh();};
  ui.clearText.onclick=()=>{stopSpeech(false);ui.text.value='';refresh();ui.text.focus();};
  ui.copy.onclick=async()=>{try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(ui.text.value);else{ui.text.focus();ui.text.select();if(!document.execCommand('copy'))throw Error();}speechStatus('Text copied.');}catch{ui.text.focus();ui.text.select();speechStatus('Copy unavailable. Use your device’s copy command.');}};
  window.addEventListener('pagehide',()=>{closeCamera();cancelScan();retire(worker);worker=null;workerLang='';stopSpeech(false);});
  if(synth){updateVoices(true);synth.addEventListener('voiceschanged',()=>updateVoices());}else{updateVoices();speechStatus('Speech is not supported in this browser. You can still recognize and copy text.');}
  refresh();
})();
