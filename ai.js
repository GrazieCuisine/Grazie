/* GRAZIE AI admin prototype. Provider requests go through the optional server; no API key belongs in this file. */
(() => {
  const $ = id => document.getElementById(id);
  // Local development uses the separate FastAPI port. Deployed sites default to their own origin
  // (configure a reverse proxy for /api, or set window.GRAZIE_AI_API before this script).
  const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const API = (window.GRAZIE_AI_API || (isLocal ? 'http://127.0.0.1:8000' : window.location.origin)).replace(/\/$/,'');
  const read = (key, fallback=[]) => { try { const value=JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); return value ?? fallback; } catch { return fallback; } };
  const readArray = key => { const value=read(key,[]); return Array.isArray(value)?value:[]; };
  const write = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (err) { console.warn('GRAZIE AI could not save local data:', err); return false; } };
  const safeText = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  async function api(path, opts={}) {
    let r;
    try {
      r = await fetch(API + path, opts);
    } catch (err) {
      throw new Error(`Cannot reach backend at ${API}. Start the AI backend and check the configured URL. (${err.message || 'network error'})`);
    }

    const contentType = (r.headers.get('content-type') || '').toLowerCase();
    let data;
    if (contentType.includes('application/json')) {
      try { data = await r.json(); }
      catch { throw new Error(`Backend returned invalid JSON (HTTP ${r.status}). Check the backend logs and API URL.`); }
    } else {
      const body = await r.text().catch(() => '');
      const excerpt = body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
      if (!r.ok) {
        throw new Error(`Backend returned HTTP ${r.status} without JSON${excerpt ? `: ${excerpt}` : '.'}`);
      }
      throw new Error(`Expected JSON from ${API + path}, but received ${contentType || 'an unknown content type'}. Check that this URL points to the FastAPI backend, not the website frontend.${excerpt ? ` Response: ${excerpt}` : ''}`);
    }
    if (!r.ok) throw new Error(data.detail || data.error || `Request failed (${r.status})`);
    return data;
  }
  function localContext() {
    const orders=readArray('dahiOrders'), reservations=readArray('dahiReservations');
    return {orders:orders.length,reservations:reservations.length,orderSample:orders.slice(-20).map(o=>({id:o.id,type:o.type,total:o.total,status:o.status})),reservationSample:reservations.slice(-10).map(r=>({date:r.date,time:r.time,guests:r.guests,status:r.status}))};
  }
  function addMessage(role, text) {
    const log=$('aiChatLog'); if(!log)return;
    const el=document.createElement('div'); el.className=`ai-message ${role}`; el.textContent=text; log.appendChild(el); log.scrollTop=log.scrollHeight;
  }
  document.querySelectorAll('[data-ai-tab]').forEach(btn=>btn.addEventListener('click',()=>{
    document.querySelectorAll('[data-ai-tab]').forEach(b=>b.classList.toggle('active',b===btn));
    document.querySelectorAll('[data-ai-pane]').forEach(p=>p.classList.toggle('hidden',p.dataset.aiPane!==btn.dataset.aiTab));
    // Refresh analytics whenever the admin opens the Business Analytics tab.
    if(btn.dataset.aiTab==='data' && typeof renderAnalytics==='function') renderAnalytics();
  }));
  let recognition=null, isListening=false, autoSpeakReplies=false, finalTranscript='';
  const chatForm=$('aiChatForm'), chatInput=$('aiChatInput');
  function speakReply(text){
    if(!autoSpeakReplies || !('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();
    const utterance=new SpeechSynthesisUtterance(text);
    utterance.lang='en-US';
    window.speechSynthesis.speak(utterance);
  }
  async function sendChatMessage(message){
    if(!message)return;
    addMessage('user',message);
    const sendBtn=chatForm?.querySelector('button[type="submit"]');
    if(sendBtn)sendBtn.disabled=true;
    try{
      const data=await api('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message,context:localContext()})});
      const answer=data.answer || 'No answer returned.';
      addMessage('assistant',answer);
      speakReply(answer);
    }catch(err){
      const detail=err instanceof TypeError
        ? 'Could not reach the AI API. Start FastAPI on 127.0.0.1:8000, or configure the deployed backend URL.'
        : err.message;
      addMessage('assistant',`GRAZIE AI request failed: ${detail}\n\nCheck that the backend and Ollama are running. Your message may not have been processed.`);
    }finally{if(sendBtn)sendBtn.disabled=false;}
  }
  chatForm?.addEventListener('submit',async e=>{
    e.preventDefault();
    const message=chatInput.value.trim(); if(!message)return;
    chatInput.value='';
    await sendChatMessage(message);
  });
  $('aiMicButton')?.addEventListener('click',()=>{
    if(isListening){try{recognition?.stop();}catch{};return;}
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){$('aiVoiceStatus').textContent='Speech recognition is not supported in this browser. Use Chrome or Edge and allow microphone access.';return;}
    try{
      window.speechSynthesis?.cancel();
      recognition=new SR(); recognition.lang='en-US'; recognition.interimResults=true; recognition.continuous=true;
      finalTranscript='';
      recognition.onresult=e=>{
        let interim='';
        for(let i=0;i<e.results.length;i++){
          const phrase=e.results[i][0].transcript;
          if(e.results[i].isFinal) finalTranscript+=phrase+' ';
          else interim+=phrase;
        }
        if(chatInput)chatInput.value=(finalTranscript+interim).trim();
        const status=$('aiVoiceStatus');
        if(status)status.textContent='Listening… your speech is being transcribed into the chat box.';
      };
      recognition.onerror=e=>{
        isListening=false;
        const b=$('aiMicButton');if(b)b.textContent='🎙 Talk';
        const status=$('aiVoiceStatus');if(status)status.textContent='Microphone error: '+e.error+'. Check browser microphone permissions.';
      };
      recognition.onend=async()=>{
        isListening=false;
        const b=$('aiMicButton');if(b)b.textContent='🎙 Talk';
        const message=(chatInput?.value||'').trim();
        const status=$('aiVoiceStatus');
        if(message){
          if(status)status.textContent='Speech captured. Sending your question to GRAZIE AI…';
          chatInput.value='';
          await sendChatMessage(message);
          if(status)status.textContent='Done. Your spoken question was sent to the chat assistant.';
        }else if(status)status.textContent='No speech detected. Press Talk and try again.';
      };
      recognition.start();isListening=true;
      $('aiMicButton').textContent='■ Stop & Send';
      $('aiVoiceStatus').textContent='Listening… speak your question, then press Stop & Send.';
    }catch(err){
      isListening=false;
      $('aiVoiceStatus').textContent='Could not start microphone. Allow microphone access and try again.';
    }
  });
  $('aiTtsToggle')?.addEventListener('change',e=>{
    autoSpeakReplies=e.target.checked;
    if(!autoSpeakReplies)window.speechSynthesis?.cancel();
    const status=$('aiVoiceStatus');
    if(status)status.textContent=autoSpeakReplies?'Spoken replies enabled.':'Spoken replies disabled.';
  });
  $('aiKnowledgeForm')?.addEventListener('submit',async e=>{
    e.preventDefault(); const file=$('aiKnowledgeFile').files[0]; if(!file)return;
    const status=$('aiKnowledgeStatus');status.textContent='Uploading and indexing…';
    try{const fd=new FormData();fd.append('file',file);fd.append('title',$('aiKnowledgeTitle').value.trim()||file.name);
      const d=await api('/api/knowledge',{method:'POST',body:fd});status.textContent=`Added “${d.title}” (${d.chars} characters).`;loadKnowledge();
    }catch(err){status.textContent=`Could not index document: ${err.message}. Start backend; supported files: TXT, MD, CSV, text-based PDF.`;}
  });
  async function loadKnowledge(){try{const d=await api('/api/knowledge');$('aiKnowledgeList').innerHTML=d.documents.map(x=>{const id=encodeURIComponent(x.id),fileUrl=API+'/api/knowledge/'+id+'/file';return `<div class="ai-list-item"><span><a href="${fileUrl}" target="_blank" rel="noopener noreferrer" title="Open original uploaded file"><strong>${safeText(x.title)}</strong></a><br><small>${x.chars} characters · ${safeText(x.created_at||'')} · ${safeText(x.file_name||'Indexed text')}</small></span><span class="ai-actions"><a class="btn secondary small-btn" href="${fileUrl}?download=true" download>Save file</a><button class="btn secondary small-btn" data-kb-delete="${safeText(x.id)}">Delete</button></span></div>`}).join('')||'<p class="muted">No indexed documents yet.</p>';document.querySelectorAll('[data-kb-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Delete this knowledge-base document and its saved original file?'))return;try{await api('/api/knowledge/'+encodeURIComponent(b.dataset.kbDelete),{method:'DELETE'});loadKnowledge()}catch(e){alert(e.message)}})}catch{$('aiKnowledgeList').innerHTML='<p class="muted">Connect the backend to view indexed documents.</p>';}}
  loadKnowledge();
  async function loadSavedImages(){
    const list=$('aiSavedImagesList'); if(!list)return;
    try{
      const data=await api('/api/image/saved');
      if(!data.images?.length){list.innerHTML='<p class="muted">No saved images yet. Generated images and uploaded files will appear here.</p>';return;}
      list.innerHTML=data.images.map(item=>{const imageUrl=item.url.startsWith('http')?item.url:(API+item.url);const downloadUrl=item.download_url.startsWith('http')?item.download_url:(API+item.download_url);return `<div class="ai-saved-image-card"><button class="ai-saved-image-delete" type="button" data-image-delete="${safeText(item.id)}" aria-label="Delete saved image" title="Delete image">×</button><a class="ai-saved-image-download" href="${downloadUrl}" download aria-label="Download saved image"><img src="${imageUrl}" alt="Saved image; click to download" loading="lazy"><span>Click image to download</span></a></div>`}).join('');
      list.querySelectorAll('[data-image-delete]').forEach(button=>button.addEventListener('click',async()=>{if(!confirm('Permanently delete this saved image?'))return;button.disabled=true;try{await api('/api/image/saved/'+encodeURIComponent(button.dataset.imageDelete),{method:'DELETE'});await loadSavedImages();}catch(e){button.disabled=false;alert('Could not delete image: '+e.message);}}));
    }catch(e){list.innerHTML='<p class="muted">Saved images require the local AI backend to be running.</p>';}
  }
  $('aiAnalyzeImage')?.addEventListener('click',async()=>{
    const file=$('aiImageFile').files[0],status=$('aiImageStatus');if(!file){status.textContent='Choose an image first.';return;}status.textContent='Analyzing image locally…';
    try{const fd=new FormData();fd.append('file',file);const d=await api('/api/image/analyze',{method:'POST',body:fd});
      const result=$('aiImageResult');result.replaceChildren();
      const preview=document.createElement('img');preview.alt='Image you uploaded';preview.src=URL.createObjectURL(file);result.appendChild(preview);
      const heading=document.createElement('h4');heading.textContent='Image analysis';result.appendChild(heading);
      const answer=document.createElement('p');answer.textContent=d.analysis||'Analysis complete.';result.appendChild(answer);
      status.textContent='Image analyzed using the local vision model.';
    } catch(e){status.textContent=`Image analysis unavailable: ${e.message}. In .env, set OLLAMA_VISION_MODEL=qwen2.5vl:3b, then run ollama pull qwen2.5vl:3b and restart the backend.`;}
  });
  $('aiImageFile')?.addEventListener('change',async()=>{
    const file=$('aiImageFile').files[0],result=$('aiImageResult');if(!file||!result)return;
    result.replaceChildren();const img=document.createElement('img');img.alt='Preview of selected image';img.src=URL.createObjectURL(file);result.appendChild(img);
    const status=$('aiImageStatus');status.textContent='Saving uploaded image to your saved images…';
    try{const fd=new FormData();fd.append('file',file);await api('/api/image/upload',{method:'POST',body:fd});status.textContent='Image saved. Click Analyze image if you also want the AI to describe it.';await loadSavedImages();}
    catch(e){status.textContent='Could not save uploaded image: '+e.message;}
  });
  $('aiGenerateImage')?.addEventListener('click',async()=>{
    const prompt=$('aiImagePrompt').value.trim(),status=$('aiImageStatus'),button=$('aiGenerateImage');
    if(!prompt){status.textContent='Describe the image you want to generate.';return;}
    status.textContent='Generating on your computer with ComfyUI… the finished image will appear here in GRAZIE AI, not just in ComfyUI.';
    if(button)button.disabled=true;
    try{
      const d=await api('/api/image/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt})});
      const result=$('aiImageResult');result.replaceChildren();
      if(!d.url)throw new Error('The backend completed without returning an image URL. Check the AI backend console.');
      const heading=document.createElement('h4');heading.textContent='Generated image';result.appendChild(heading);
      const img=document.createElement('img');img.alt='AI-generated image created for GRAZIE';img.loading='eager';
      const imagePath=d.url.startsWith('http')?d.url:(API+d.url);
      img.src=imagePath+(imagePath.includes('?')?'&':'?')+'t='+Date.now();
      img.onerror=()=>{status.textContent='Image was generated, but GRAZIE could not load it from the AI backend. Keep START_AI_BACKEND.bat running and check that the backend URL is correct.';};
      result.appendChild(img);
      const link=document.createElement('a');link.href=API+'/api/image/saved/'+encodeURIComponent(d.url.split('/').pop())+'?download=true';link.download='grazie-ai-generated.png';link.textContent='Download generated image';link.style.display='inline-block';link.style.marginTop='10px';result.appendChild(link);
      status.textContent=d.message||'Image generated and saved. It is now displayed in the GRAZIE website.';
      result.scrollIntoView({behavior:'smooth',block:'nearest'});
      await loadSavedImages();
    } catch(e){status.textContent=`Image generation unavailable: ${e.message}. Start ComfyUI and START_AI_BACKEND.bat, and check the workflow setup in README.md.`;}
    finally{if(button)button.disabled=false;}
  });
  loadSavedImages();
  function renderAutomations(){const items=read('grazieAiAutomations');$('aiAutomationList').innerHTML=items.map((a,i)=>`<div class="ai-list-item"><span><strong>${safeText(a.name)}</strong><br><small>${safeText(a.trigger)} · ${safeText(a.instruction)}</small></span><button class="btn secondary small-btn" data-auto-run="${i}">Run</button> <button class="btn secondary small-btn" data-auto-delete="${i}">Delete</button></div>`).join('')||'<p class="muted">No automation rules saved.</p>';
    document.querySelectorAll('[data-auto-run]').forEach(b=>b.onclick=()=>{const a=items[+b.dataset.autoRun],ctx=localContext();$('aiAutomationStatus').textContent=`Manual run preview for “${a.name}”: ${ctx.orders} orders and ${ctx.reservations} reservations found. Instruction: ${a.instruction}. External actions are not executed by this prototype.`;});
    document.querySelectorAll('[data-auto-delete]').forEach(b=>b.onclick=()=>{items.splice(+b.dataset.autoDelete,1);write('grazieAiAutomations',items);renderAutomations();});}
  $('aiAutomationForm')?.addEventListener('submit',e=>{e.preventDefault();const items=read('grazieAiAutomations');items.push({name:$('aiAutomationName').value.trim(),trigger:$('aiAutomationTrigger').value,instruction:$('aiAutomationInstruction').value.trim(),createdAt:new Date().toISOString()});write('grazieAiAutomations',items);$('aiAutomationStatus').textContent='Automation saved locally. Scheduled and event-based triggers need a server scheduler/integration.';e.target.reset();renderAutomations();});
  renderAutomations();
  const money = n => '₱' + (Number(n)||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
  const pct = n => `${Math.round((Number(n)||0)*100)}%`;
  const dateOf = x => { const d=new Date(x||''); return Number.isNaN(d.getTime())?null:d; };
  const escapeHtml = safeText;
  function renderSavedTracking(){
    const competitors=readArray('grazieAiCompetitors'), campaigns=readArray('grazieAiCampaigns');
    const cl=$('aiCompetitorList'), ml=$('aiCampaignList');
    if(cl) cl.innerHTML=competitors.map((x,i)=>`<div class="ai-list-item"><span><strong>${escapeHtml(x.name)}</strong><br><small>${escapeHtml(x.offer||'No offer noted')}${x.price!==''&&x.price!=null?' · '+money(x.price):''}</small></span><button type="button" class="btn secondary small-btn" data-comp-delete="${i}">Delete</button></div>`).join('')||'<p class="muted small">No competitor notes saved.</p>';
    if(ml) ml.innerHTML=campaigns.map((x,i)=>{const roas=Number(x.spend)>0?Number(x.revenue)/Number(x.spend):null;return `<div class="ai-list-item"><span><strong>${escapeHtml(x.name)}</strong><br><small>Spend ${money(x.spend)} · ${Number(x.orders)||0} orders · Revenue ${money(x.revenue)} · ROAS ${roas===null?'N/A':roas.toFixed(2)+'×'}</small></span><button type="button" class="btn secondary small-btn" data-campaign-delete="${i}">Delete</button></div>`}).join('')||'<p class="muted small">No campaign results saved.</p>';
    document.querySelectorAll('[data-comp-delete]').forEach(b=>b.onclick=()=>{const a=read('grazieAiCompetitors');a.splice(Number(b.dataset.compDelete),1);write('grazieAiCompetitors',a);renderSavedTracking();});
    document.querySelectorAll('[data-campaign-delete]').forEach(b=>b.onclick=()=>{const a=read('grazieAiCampaigns');a.splice(Number(b.dataset.campaignDelete),1);write('grazieAiCampaigns',a);renderSavedTracking();});
  }
  $('aiCompetitorForm')?.addEventListener('submit',e=>{e.preventDefault();const a=read('grazieAiCompetitors');a.push({name:$('aiCompetitorName').value.trim(),offer:$('aiCompetitorOffer').value.trim(),price:$('aiCompetitorPrice').value===''?null:Number($('aiCompetitorPrice').value),observedAt:new Date().toISOString()});write('grazieAiCompetitors',a);e.target.reset();renderSavedTracking();});
  $('aiCampaignForm')?.addEventListener('submit',e=>{e.preventDefault();const a=read('grazieAiCampaigns');a.push({name:$('aiCampaignName').value.trim(),spend:Number($('aiCampaignSpend').value)||0,orders:Number($('aiCampaignOrders').value)||0,revenue:Number($('aiCampaignRevenue').value)||0,recordedAt:new Date().toISOString()});write('grazieAiCampaigns',a);e.target.reset();$('aiCampaignSpend').value='0';$('aiCampaignOrders').value='0';$('aiCampaignRevenue').value='0';renderSavedTracking();});
  function renderAnalytics(){
    const orders=readArray('dahiOrders'), reservations=readArray('dahiReservations'), rated=orders.filter(o=>Number(o.rating)>=1&&Number(o.rating)<=5);
    const totalRevenue=orders.reduce((s,o)=>s+(Number(o.total)||0),0), avgOrder=orders.length?totalRevenue/orders.length:0;
    const statusCounts={}; orders.forEach(o=>{const k=o.status||'Unknown';statusCounts[k]=(statusCounts[k]||0)+1;});
    const reservationStatuses={}; reservations.forEach(r=>{const k=r.status||'Unknown';reservationStatuses[k]=(reservationStatuses[k]||0)+1;});
    const ratingAvg=rated.length?rated.reduce((s,o)=>s+Number(o.rating),0)/rated.length:null;
    const items={}; orders.forEach(o=>(o.items||[]).forEach(i=>{const name=i.name||'Unknown item';if(!items[name])items[name]={qty:0,revenue:0,orders:0};items[name].qty+=Number(i.qty)||0;items[name].revenue+=(Number(i.price)||0)*(Number(i.qty)||0);items[name].orders++;}));
    const topItems=Object.entries(items).sort((a,b)=>b[1].qty-a[1].qty).slice(0,5);
    const monthCounts=Array(12).fill(0); orders.forEach(o=>{const d=dateOf(o.createdAt);if(d)monthCounts[d.getMonth()]++;}); reservations.forEach(r=>{const d=dateOf(r.createdAt||r.date);if(d)monthCounts[d.getMonth()]++;});
    const monthNames=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const busyMonth=Math.max(...monthCounts), quietMonth=Math.min(...monthCounts.filter(n=>n>0));
    // Build customer-level indicators without merging unrelated anonymous/guest orders.
    const customers={};
    orders.forEach((o,index)=>{
      const identity=String(o.email||o.customer||'').trim().toLowerCase();
      const key=identity || `anonymous-order-${o.id||index}`;
      if(!customers[key])customers[key]={key,label:o.customer||o.email||`Guest order ${o.id||index+1}`,orders:[],spend:0,ratings:[],itemQty:{},bookings:[]};
      const c=customers[key];c.orders.push(o);c.spend+=Number(o.total)||0;
      if(Number(o.rating)>=1&&Number(o.rating)<=5)c.ratings.push(Number(o.rating));
      (Array.isArray(o.items)?o.items:[]).forEach(item=>{const name=String(item.name||'Unknown item');c.itemQty[name]=(c.itemQty[name]||0)+(Number(item.qty)||0);});
    });
    reservations.forEach((r,index)=>{const identity=String(r.email||r.customerEmail||r.customer||r.name||'').trim().toLowerCase();if(identity&&customers[identity])customers[identity].bookings.push(r);});
    const customerRows=Object.values(customers).sort((a,b)=>b.orders.length-a.orders.length||b.spend-a.spend).slice(0,20);
    const satisfactionLabel=ratings=>{if(!ratings.length)return 'Not enough feedback';const avg=ratings.reduce((a,b)=>a+b,0)/ratings.length;return avg>=4.5?'Excellent':avg>=4?'Good':avg>=3?'Fair':'Needs attention';};
    const repeatLikelihood=c=>{if(!c.orders.length)return 0;let score=c.orders.length>=5?85:c.orders.length>=3?75:c.orders.length===2?55:25;const lastOrder=c.orders.map(o=>dateOf(o.createdAt||o.date)).filter(Boolean).sort((a,b)=>b-a)[0];if(lastOrder){const days=(Date.now()-lastOrder.getTime())/86400000;if(days<=30)score+=10;else if(days>180)score-=15;else if(days>90)score-=7;}if(c.ratings.length){const avg=c.ratings.reduce((a,b)=>a+b,0)/c.ratings.length;if(avg>=4)score+=5;else if(avg<=2)score-=10;}return Math.max(5,Math.min(95,score));};
    const now=new Date();
    const reservationRisk=reservations.filter(r=>!['Cancelled','No Show','Finished','Seated'].includes(String(r.status||'').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()))).map(r=>{
      const d=dateOf(r.date);const days=d?Math.ceil((d-now)/(86400000)):null;let score=20;
      if(String(r.status||'').toLowerCase()==='pending')score+=25;
      if(days!==null&&days>14)score+=15;
      if(Number(r.guests)>=8)score+=10;
      if(days!==null&&days<0)score+=35;
      score=Math.max(5,Math.min(90,score));return {...r,risk:score,days};
    }).sort((a,b)=>b.risk-a.risk).slice(0,6);
    const campaign=readArray('grazieAiCampaigns'), campaignSpend=campaign.reduce((s,c)=>s+(Number(c.spend)||0),0), campaignRevenue=campaign.reduce((s,c)=>s+(Number(c.revenue)||0),0), campaignOrders=campaign.reduce((s,c)=>s+(Number(c.orders)||0),0);
    const competitor=readArray('grazieAiCompetitors');
    const card=(label,value,detail='')=>`<div class="ai-metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong>${detail?`<small>${escapeHtml(detail)}</small>`:''}</div>`;
    const table=(headers,rows)=>`<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(row=>`<tr>${row.map(v=>`<td>${escapeHtml(v)}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${headers.length}">No data available yet.</td></tr>`}</tbody></table></div>`;
    const section=(title,description,body)=>`<section class="ai-analytics-card"><h4>${title}</h4><p class="muted small">${description}</p>${body}</section>`;
    const bookingBody=`<div class="ai-metric-grid">${card('Reservations',String(reservations.length))}${card('Pending',String(reservations.filter(r=>String(r.status||'').toLowerCase()==='pending').length))}${card('Confirmed',String(reservations.filter(r=>String(r.status||'').toLowerCase()==='confirmed').length))}</div>${table(['Status','Count'],Object.entries(reservationStatuses).map(([k,v])=>[k,String(v)]))}`;
    const reviewsBody=`<div class="ai-metric-grid">${card('Reviews',String(rated.length))}${card('Average rating',ratingAvg===null?'Not rated':ratingAvg.toFixed(2)+'/5')}${card('Low ratings (1–2)',String(rated.filter(o=>Number(o.rating)<=2).length))}</div>${table(['Order','Customer','Rating','Comment'],rated.slice(-10).reverse().map(o=>[o.id||'—',o.customer||o.email||'Guest',`${o.rating}/5`,o.ratingComment||'No written comment']))}`;
    const monthlySales=Array(12).fill(0), monthlyOrders=Array(12).fill(0), monthlyReservations=Array(12).fill(0), monthlyProfit=Array(12).fill(0), profitDataAvailable=orders.some(o=>(o.items||[]).some(i=>['cost','unitCost','costPrice'].some(k=>Number.isFinite(Number(i[k]))&&i[k]!=='')));
    orders.forEach(o=>{const d=dateOf(o.createdAt||o.date);if(!d)return;const m=d.getMonth();monthlyOrders[m]++;monthlySales[m]+=Number(o.total)||0;(o.items||[]).forEach(i=>{const costKey=['cost','unitCost','costPrice'].find(k=>i[k]!==undefined&&i[k]!==''&&Number.isFinite(Number(i[k])));if(costKey)monthlyProfit[m]+=((Number(i.price)||0)-(Number(i[costKey])||0))*(Number(i.qty)||0);});});
    reservations.forEach(r=>{const d=dateOf(r.createdAt||r.date);if(d)monthlyReservations[d.getMonth()]++;});
    const bestSalesMonth=Math.max(...monthlySales), peakSalesIndex=monthlySales.indexOf(bestSalesMonth);
    const seasonBody=`<div class="ai-metric-grid">${monthNames.map((m,i)=>card(m,money(monthlySales[i]),`${monthlyOrders[i]} orders · ${monthlyReservations[i]} reservations`)).join('')}</div>${table(['Month','Orders','Reservations','Recorded sales','Gross profit estimate'],monthNames.map((m,i)=>[m,String(monthlyOrders[i]),String(monthlyReservations[i]),money(monthlySales[i]),profitDataAvailable?money(monthlyProfit[i]):'Cost data needed']))}<p>${bestSalesMonth>0?'Highest recorded sales month: '+monthNames[peakSalesIndex]+' ('+money(bestSalesMonth)+').':'No dated sales records yet.'} Sales are grouped by order creation date. ${profitDataAvailable?'Profit estimate uses item selling prices minus available item cost fields only; missing item costs can understate or distort profit.':'Profit cannot be calculated reliably because item costs are not stored in the available order data. Add item cost data before treating sales as profit.'} Monthly patterns are descriptive, not a forecast; seasonality needs multiple years of complete records.</p>`;
    const pricingBody=`<div class="ai-metric-grid">${card('Gross order total',money(totalRevenue))}${card('Average order value',money(avgOrder))}${card('Distinct items',String(Object.keys(items).length))}</div>${table(['Item','Qty sold','Item revenue'],topItems.map(([n,v])=>[n,String(v.qty),money(v.revenue)]))}`;
    const competitorsBody=`<div class="ai-metric-grid">${card('Tracked competitors',String(competitor.length))}${card('Notes with prices',String(competitor.filter(c=>c.price!==null&&c.price!=='').length))}</div>${table(['Competitor','Observed offer','Price','Observed date'],competitor.map(c=>[c.name,c.offer||'—',c.price==null?'—':money(c.price),dateOf(c.observedAt)?.toLocaleDateString()||'—']))}<p class="muted small">No automatic competitor scraping is performed. Enter verified observations in the form below.</p>`;
    const marketingBody=`<div class="ai-metric-grid">${card('Campaigns',String(campaign.length))}${card('Spend',money(campaignSpend))}${card('Attributed revenue',money(campaignRevenue))}${card('Attributed orders',String(campaignOrders))}${card('ROAS',campaignSpend>0?(campaignRevenue/campaignSpend).toFixed(2)+'×':'N/A')}${card('Cost per attributed order',campaignOrders>0?money(campaignSpend/campaignOrders):'N/A')}</div>${table(['Campaign','Spend','Orders','Revenue','ROAS'],campaign.map(c=>[c.name,money(c.spend),String(c.orders),money(c.revenue),Number(c.spend)>0?(Number(c.revenue)/Number(c.spend)).toFixed(2)+'×':'N/A']))}<p class="muted small">ROAS is attributed revenue divided by recorded spend; it is not profit or proof of campaign causality.</p>`;
    const repeatCount=Object.values(customers).filter(c=>c.orders.length>=2).length;
    const identifiedCustomers=Object.values(customers).filter(c=>!c.key.startsWith('anonymous-order-'));
    const bookingBehaviorBody=`<div class="ai-metric-grid">${card('Reservations recorded',String(reservations.length))}${card('Pending bookings',String(reservations.filter(r=>String(r.status||'').toLowerCase()==='pending').length))}${card('Confirmed bookings',String(reservations.filter(r=>String(r.status||'').toLowerCase()==='confirmed').length))}${card('Unresolved booking risk flags',String(reservationRisk.length))}</div><p>Booking outlook is based on recorded reservation statuses and visible rule-based risk flags. It does not predict demand from external events or unrecorded bookings.</p>${table(['Reservation','Date','Guests','Status','Follow-up indicator'],reservationRisk.map(r=>[r.id||'—',r.date||'Unknown',String(r.guests||'—'),r.status||'Pending',`${r.risk}/100 heuristic risk`]))}`;
    const satisfactionBody=`<div class="ai-metric-grid">${card('Rated orders',String(rated.length))}${card('Average rating',ratingAvg===null?'Not rated':ratingAvg.toFixed(2)+'/5')}${card('Needs-attention ratings',String(rated.filter(o=>Number(o.rating)<=2).length))}</div>${table(['Customer','Ratings','Average','Satisfaction level'],customerRows.filter(c=>c.ratings.length).map(c=>[c.label,String(c.ratings.length),(c.ratings.reduce((a,b)=>a+b,0)/c.ratings.length).toFixed(2)+'/5',satisfactionLabel(c.ratings)]))}<p class="muted small">Satisfaction labels summarize recorded ratings only; they are not a complete measure of customer sentiment.</p>`;
    const buyingBody=`<div class="ai-metric-grid">${card('Customers with identity',String(identifiedCustomers.length))}${card('Repeat customers',String(repeatCount))}${card('Repeat customer share',identifiedCustomers.length?pct(identifiedCustomers.filter(c=>c.orders.length>=2).length/identifiedCustomers.length):'N/A')}${card('Average order value',money(avgOrder))}</div>${table(['Customer','Orders','Total spend','Avg order','Most purchased item'],customerRows.map(c=>{const favorite=Object.entries(c.itemQty).sort((a,b)=>b[1]-a[1])[0];return [c.label,String(c.orders.length),money(c.spend),money(c.orders.length?c.spend/c.orders.length:0),favorite?`${favorite[0]} (${favorite[1]})`:'No item data'];}))}`;
    const repeatBody=`${table(['Customer','Orders','Last recorded order','Repeat likelihood indicator'],customerRows.map(c=>{const last=c.orders.map(o=>dateOf(o.createdAt||o.date)).filter(Boolean).sort((a,b)=>b-a)[0];return [c.label,String(c.orders.length),last?last.toLocaleDateString():'Date unavailable',`${repeatLikelihood(c)}% heuristic score`];}))}<p class="muted small">Likelihood scores are transparent heuristic indicators based on recorded order frequency, recency, and available ratings. They are not trained or calibrated probabilities. Anonymous orders are kept separate rather than falsely combined into one customer.</p>`;
    const behaviorBody=`<div class="ai-metric-grid">${card('Customers / order identities',String(Object.keys(customers).length))}${card('Identified customers',String(identifiedCustomers.length))}${card('Repeat customers',String(repeatCount))}${card('Repeat share of identified customers',identifiedCustomers.length?pct(identifiedCustomers.filter(c=>c.orders.length>=2).length/identifiedCustomers.length):'N/A')}</div>${section('Bookings','Booking volume, status, and follow-up flags.',bookingBehaviorBody)}${section('Customer satisfaction level','Rating-based satisfaction summary and customers who may need follow-up.',satisfactionBody)}${section('Buying behaviors','Order frequency, spend, average order value, and most-purchased items.',buyingBody)}${section('Repeat customer likelihood','Heuristic repeat-purchase indicator by identifiable customer.',repeatBody)}`;
    const cancellationBody=`<p class="muted small">Rule-based cancellation-risk flag for upcoming / unresolved reservations. It is not a statistically calibrated probability and should not be used to penalize customers.</p>${table(['Reservation','Date','Guests','Status','Risk indicator'],reservationRisk.map(r=>[r.id||'—',r.date||'Unknown',String(r.guests||'—'),r.status||'Pending',`${r.risk}% heuristic score`]))}`;
    const html=`<div class="ai-metric-grid">${card('Orders',String(orders.length))}${card('Reservations',String(reservations.length))}${card('Gross order total',money(totalRevenue))}${card('Average order value',money(avgOrder))}${card('Average customer rating',ratingAvg===null?'N/A':ratingAvg.toFixed(2)+'/5')}${card('Repeat customers',String(repeatCount))}</div>
      ${section('1. Booking trends','Reservation volume and status distribution.',bookingBody)}
      ${section('2. Customer reviews','Ratings and written feedback stored with orders.',reviewsBody)}
      ${section('3. Seasonality','Monthly order and reservation counts from available timestamps.',seasonBody)}
      ${section('4. Pricing & buying behavior','Average order value, gross order totals and most-ordered items. Does not estimate margin because cost data is not stored.',pricingBody)}
      ${section('5. Competitors','Manually tracked competitor offers and observed prices.',competitorsBody)}
      ${section('6. Marketing performance','Campaign spend, attributed orders, revenue, ROAS and cost per attributed order from manually entered campaign data.',marketingBody)}
      ${section('7. Customer Behavior Prediction','Bookings, customer satisfaction, buying behaviors, and repeat customer likelihood.',behaviorBody)}
      ${section('8. Cancellation probability indicator','Prioritizes unresolved reservations using visible rule-based signals.',cancellationBody)}`;
    $('aiDataResult').innerHTML=html;
    renderSavedTracking();
  }
  $('aiRefreshData')?.addEventListener('click',renderAnalytics);
  $('aiGenerateInsights')?.addEventListener('click',async()=>{
    const output=$('aiBusinessInsights'),button=$('aiGenerateInsights');
    if(!output||!button)return;
    button.disabled=true;output.textContent='Analyzing saved booking, review, sales, pricing, competitor and campaign data…';
    try{
      const orders=readArray('dahiOrders'),reservations=readArray('dahiReservations'),campaigns=readArray('grazieAiCampaigns'),competitors=readArray('grazieAiCompetitors');
      const rated=orders.filter(o=>Number(o.rating)>=1&&Number(o.rating)<=5);
      const salesByMonth=Array(12).fill(0),bookingsByMonth=Array(12).fill(0),itemSales={};
      orders.forEach(o=>{const d=dateOf(o.createdAt||o.date);if(d)salesByMonth[d.getMonth()]+=Number(o.total)||0;(o.items||[]).forEach(i=>{const n=i.name||'Unknown';itemSales[n]=(itemSales[n]||0)+(Number(i.qty)||0);});});
      reservations.forEach(r=>{const d=dateOf(r.createdAt||r.date);if(d)bookingsByMonth[d.getMonth()]++;});
      const summary={orderCount:orders.length,reservationCount:reservations.length,totalRecordedSales:orders.reduce((s,o)=>s+(Number(o.total)||0),0),averageOrderValue:orders.length?orders.reduce((s,o)=>s+(Number(o.total)||0),0)/orders.length:0,reviewCount:rated.length,averageRating:rated.length?rated.reduce((s,o)=>s+Number(o.rating),0)/rated.length:null,lowRatings:rated.filter(o=>Number(o.rating)<=2).length,salesByMonth,salesMonthLabels:['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],bookingsByMonth,topItems:Object.entries(itemSales).sort((a,b)=>b[1]-a[1]).slice(0,8),competitorNotes:competitors,campaigns};
      const prompt='Complete a full GRAZIE business analysis using only the data supplied. Do not stop after the introduction. Return these headings in order: 1) Executive summary, 2) Booking trends, 3) Customer reviews and satisfaction, 4) Seasonality and monthly sales, 5) Pricing and product performance, 6) Competitor observations, 7) Marketing performance, 8) Customer behavior and repeat-customer indicators, 9) Data limitations, 10) Three to five prioritized actions. Under each heading state what the data supports; if data is missing, say so briefly. Keep the report concise but complete. Distinguish facts from hypotheses. Do not call sales profit: profit is unavailable unless item costs are recorded. Competitor and campaign data are manual observations. Do not invent missing data. Data JSON: '+JSON.stringify(summary);
      const data=await api('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:prompt,context:{source:'admin_business_analytics',analytics:summary,analysis_requirements:{complete_report:true,required_sections:10,do_not_stop_early:true}}})});
      const answer=String(data.answer||'').trim();
      if(!answer){throw new Error('The AI returned an empty report. Check that the Ollama chat model is installed and running.');}
      output.textContent=answer;
    }catch(err){output.textContent='Could not generate AI analysis: '+err.message+' Make sure the AI backend and configured model are running.';}
    finally{button.disabled=false;}
  });

  renderSavedTracking();
  renderAnalytics();
  $('aiExportData')?.addEventListener('click',()=>{
    const orders=readArray('dahiOrders');const cols=['id','customer','type','total','status','createdAt'];
    const esc=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const csv=[cols.join(','),...orders.map(o=>cols.map(k=>esc(o[k])).join(','))].join('\r\n');
    const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='grazie-orders-report.csv';a.click();URL.revokeObjectURL(url);
  });
  // Restrict visibility to the existing admin role. Backend deployment still needs real server-side authorization.
  const session=read('dahiStaff',null);
  const sessionRole=String(session?.role || '').trim().toLowerCase();
  if(sessionRole!=='admin') { const panel=$('grazieAiPanel'); if(panel)panel.remove(); }
})();
