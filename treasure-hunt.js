/* PackCraft Treasure Hunt v2 — a single festival panel; no third-party CAPTCHA. */
(() => {
    'use strict';
    const API='https://packcraft-treasure-api.parsagolmahi91.workers.dev';
    const SESSION_KEY='packcraft_treasure_session_v2', STATUS_KEY='packcraft_treasure_status_v2';
    const DISCOVERY_KEY='packcraft_treasure_discovery_v2', RECEIPT_KEY='packcraft_treasure_receipts_v2', PENDING_KEY='packcraft_treasure_pending_v2';
    const CACHE_MS=30000, FESTIVAL_START=Date.parse('2026-12-19T00:00:00+03:30'), FESTIVAL_END=Date.parse('2026-12-22T10:00:00+03:30');
    const home=document.querySelector('#home.tab-section'), path=location.pathname.replace(/\/index\.html$/,'/').replace(/\/$/,'');
    const modMatch=path.match(/^\/mods\/([^/]+)$/), modMain=modMatch&&document.querySelector('main');
    if(!home&&!modMain)return;
    const $=(node,selector)=>node.querySelector(selector), fa=new Intl.NumberFormat('fa-IR'), two=new Intl.NumberFormat('fa-IR',{minimumIntegerDigits:2,useGrouping:false});
    const timeFormat=new Intl.DateTimeFormat('fa-IR',{timeZone:'Asia/Tehran',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const names={1:'نقره‌ای',2:'طلایی',3:'افسانه‌ای'}, basePrizes={1:150000,2:200000,3:300000};
    const supportNames={telegram:'تلگرام',rubika:'روبیکا'},supportLinks={telegram:'https://t.me/TruthFollower',rubika:'https://rubika.ir/MountDamavand'};
    const labels={disabled:'زمان اعلام نشده',upcoming:'در انتظار شروع',active:'در حال شکار',expired:'بدون برنده',claimed:'شکار شد'};
    const errors={SESSION_EXPIRED:'نشست شما منقضی شده است. دوباره صندوقچه را باز کنید.',CAPTCHA_WRONG:'پاسخ درست نیست. سؤال جدیدی دریافت کنید.',CAPTCHA_EXPIRED:'مهلت سؤال تمام شده است. سؤال جدیدی دریافت کنید.',WRONG_CODE:'کد معتبر نیست یا برای همین مرورگر صادر نشده است.',INVALID_CODE:'کد گنج را کامل و صحیح وارد کنید.',INVALID_USERNAME:'نام کاربری پیام‌رسان را به‌درستی وارد کنید.',INVALID_MESSENGER:'پیام‌رسان را انتخاب کنید.',RATE_LIMIT:'تعداد درخواست‌ها زیاد شده است؛ کمی صبر کنید.',SLOW_DOWN:'با سرعت کمتری جست‌وجو کنید؛ چند ثانیه صبر کنید و دوباره امتحان کنید.',NO_ACTIVE_ROUND:'در حال حاضر مرحله فعالی وجود ندارد.',ROUND_CLOSED_OR_ALREADY_WON:'این مرحله پایان یافته، گنج ثبت شده یا این حساب پیش‌تر برنده شده است.',STORAGE_UNAVAILABLE:'ذخیره‌سازی مرورگر غیرفعال است. آن را فعال کنید و دوباره تلاش کنید.',CHECK_CANCELLED:'تأیید لغو شد.',NETWORK_ERROR:'ارتباط برقرار نشد. اتصال اینترنت را بررسی کنید.',SERVER_ERROR:'سامانه مسابقه موقتاً در دسترس نیست. دوباره تلاش کنید.'};
    let snapshot=null,statusPromise=null,root=null,lastRoundKey='',lastFormRound='',busy=false,lastPhase='',networkDown=false;
    const memory={},unsaved=new Set();
    function read(key){if(unsaved.has(key))return memory[key]??null;try{const raw=localStorage.getItem(key);return raw===null?null:JSON.parse(raw);}catch{return memory[key]??null;}}
    function save(key,value){memory[key]=value;try{localStorage.setItem(key,JSON.stringify(value));unsaved.delete(key);return true;}catch{unsaved.add(key);return false;}}
    function remove(key){delete memory[key];unsaved.delete(key);try{localStorage.removeItem(key);}catch{unsaved.add(key);}}
    function storageAvailable(){try{localStorage.setItem('pct_storage_test','1');localStorage.removeItem('pct_storage_test');return true;}catch{return false;}}
    function fail(code){return Object.assign(new Error(code),{code});}
    function message(e){return errors[e?.code]||errors.SERVER_ERROR;}
    function money(value){return fa.format(Number(value)||0)+' تومان';}
    function normalizeDigits(value){return String(value).replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));}
    function serverNow(){return snapshot?snapshot.serverTime+(Date.now()-snapshot.savedAt):Date.now();}
    function festivalOpen(){const now=serverNow();return now>=FESTIVAL_START&&now<FESTIVAL_END;}
    function currentSession(){const s=read(SESSION_KEY);return s&&/^[a-f0-9]{64}$/.test(s.sessionId||'')&&s.expiresAt>serverNow()+3000?s:null;}
    function receipts(){const x=read(RECEIPT_KEY);return Array.isArray(x)?x:[];}
    function setBusy(button,value,text){button.disabled=value;button.setAttribute('aria-busy',String(value));if(text)button.textContent=text;}
    function feedback(el,text,kind=''){el.textContent=text;el.dataset.kind=kind;}
    async function api(route,body,session){
        const headers={};if(body!==undefined)headers['Content-Type']='application/json';if(session)headers.Authorization='Bearer '+session.sessionId;
        const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),18000);
        let response,data;
        try{response=await fetch(API+route,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),credentials:'omit',cache:'no-store',signal:controller.signal});data=await response.json();}
        catch{throw fail('NETWORK_ERROR');}finally{clearTimeout(timer);}
        if(!response.ok||data?.success!==true)throw fail(data?.error||'SERVER_ERROR');return data;
    }
    function getRounds(){
        const fromServer=snapshot?.apiVersion===2?snapshot.rounds:null;
        return [1,2,3].map(id=>{
            const r=fromServer?.find(x=>x.id===id)||{id,prize:basePrizes[id],startsAt:null,endsAt:null,status:'disabled'};
            let status=r.status;
            if(status==='upcoming'&&serverNow()>=r.startsAt&&serverNow()<r.endsAt)status='active';
            if(['upcoming','active'].includes(status)&&serverNow()>=r.endsAt)status='expired';
            return {...r,status};
        });
    }
    function activeRound(){return festivalOpen()&&snapshot?.apiVersion===2?getRounds().find(r=>r.status==='active'):undefined;}
    function roundKey(r){return r?r.id+':'+r.startsAt:'';}
    function ensureStyles(){if(document.getElementById('pc-y-enhanced-style'))return;const link=document.createElement('link');link.id='pc-y-enhanced-style';link.rel='stylesheet';link.href='/yalda-theme.css?v=yalda1405-3';document.head.append(link);}
    async function refresh(force=false){
        if(!festivalOpen()&&serverNow()>=FESTIVAL_END){render();return;}
        if(statusPromise)return statusPromise;
        const cached=read(STATUS_KEY);
        if(!force&&cached?.apiVersion===2&&Array.isArray(cached.rounds)&&Date.now()-cached.savedAt>=0&&Date.now()-cached.savedAt<CACHE_MS){snapshot=cached;networkDown=false;render();return;}
        statusPromise=(async()=>{try{const data=await api('/status');if(!Number.isFinite(data.serverTime)||!Array.isArray(data.rounds))throw fail('SERVER_ERROR');snapshot={apiVersion:data.apiVersion,rounds:data.rounds,serverTime:data.serverTime,savedAt:Date.now()};networkDown=false;if(data.apiVersion===2)save(STATUS_KEY,snapshot);render();}catch{networkDown=true;render();}finally{statusPromise=null;}})();return statusPromise;
    }
    // The server issues and consumes each math question. The browser never receives a stored answer.
    async function mathDialog(purpose,session,action){
        ensureStyles();
        const dialog=document.createElement('dialog');dialog.className='pct-check';dialog.dir='rtl';dialog.setAttribute('aria-labelledby','pct-check-title');
        dialog.innerHTML=`<div class="pct-check-top"><span class="pct-check-icon" aria-hidden="true">✦</span><div><h3 id="pct-check-title">تأیید سریع</h3><p>فقط حاصل این جمع را وارد کن.</p></div><button type="button" class="pct-close" aria-label="بستن">×</button></div><div class="pct-equation" dir="ltr" aria-live="polite">…</div><form class="pct-math-form"><label for="pct-answer">پاسخ</label><input id="pct-answer" name="answer" type="text" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="؟" required><p class="pct-math-error" role="status"></p><button type="submit" class="pct-primary" disabled>تأیید و ادامه</button><button type="button" class="pct-new-question">سؤال جدید</button></form>`;
        document.body.append(dialog);dialog.showModal();
        const form=$(dialog,'form'),answer=form.elements.answer,submit=$(form,'button[type=submit]'),again=$(form,'.pct-new-question'),close=$(dialog,'.pct-close'),equation=$(dialog,'.pct-equation'),notice=$(form,'.pct-math-error');
        return new Promise((resolve,reject)=>{
            let finished=false,working=false,question=null,loadId=0;
            function finish(ok,value){if(finished)return;finished=true;loadId++;dialog.close();dialog.remove();ok?resolve(value):reject(value);}
            function lock(value){working=value;close.disabled=value;again.disabled=value;submit.disabled=value||!question;answer.disabled=value||!question;}
            async function load(){if(working||finished)return;const id=++loadId;question=null;lock(true);close.disabled=false;equation.textContent='…';answer.value='';
                try{const q=await api('/challenge',{purpose},session);if(finished||id!==loadId)return;if(!/^[a-f0-9]{48}$/.test(q.challengeId||'')||!Number.isInteger(q.question?.a)||!Number.isInteger(q.question?.b)||q.question.operator!=='+')throw fail('SERVER_ERROR');question=q;equation.textContent=fa.format(q.question.a)+' + '+fa.format(q.question.b)+' = ؟';feedback(notice,'');lock(false);answer.focus();}
                catch(e){if(finished||id!==loadId)return;question=null;equation.textContent='—';feedback(notice,message(e),'error');lock(false);}}
            close.onclick=()=>{if(!working||!question)finish(false,fail('CHECK_CANCELLED'));};
            dialog.addEventListener('cancel',event=>{event.preventDefault();if(!working||!question)finish(false,fail('CHECK_CANCELLED'));});
            again.onclick=()=>void load();
            form.addEventListener('submit',async event=>{event.preventDefault();if(working||!question)return;
                const value=normalizeDigits(answer.value.trim());if(!/^\d{1,2}$/.test(value)){feedback(notice,'پاسخ را به صورت عدد بنویس.','error');return;}
                if(question.expiresAt<=serverNow()){feedback(notice,errors.CAPTCHA_EXPIRED,'error');void load();return;}
                lock(true);submit.textContent='در حال بررسی…';feedback(notice,'');
                try{const result=await action({challengeId:question.challengeId,answer:value});finish(true,result);}
                catch(e){if(['CAPTCHA_WRONG','CAPTCHA_EXPIRED'].includes(e.code)){question=null;lock(false);submit.textContent='تأیید و ادامه';feedback(notice,message(e),'error');equation.textContent='—';again.focus();}else finish(false,e);}});
            void load();
        });
    }
    async function ensureSession(){let session=currentSession();if(session)return session;if(!storageAvailable())throw fail('STORAGE_UNAVAILABLE');const result=await mathDialog('session',null,proof=>api('/session',proof));session={sessionId:result.sessionId,expiresAt:result.expiresAt};if(!save(SESSION_KEY,session))throw fail('STORAGE_UNAVAILABLE');remove(DISCOVERY_KEY);return session;}
    async function modId(){const slug=decodeURIComponent(modMatch[1]).normalize('NFC');const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(slug));return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');}
    function chestArt(){return '<div class="pct-chest-art" aria-hidden="true"><span class="pct-chest-halo"></span><span class="pct-chest-lid"></span><span class="pct-chest-base"></span><span class="pct-chest-lock"></span><span class="pct-chest-shadow"></span></div>';}
    function createHome(){
        ensureStyles();const section=document.createElement('section');section.id='pc-treasure';section.className='pct-panel pct-home';section.dir='rtl';section.setAttribute('aria-labelledby','pct-title');
        section.innerHTML=`<span id="pc-yalda-treasure" class="pct-anchor" aria-hidden="true"></span><div class="pct-public"><div class="pct-head"><div class="pct-heading"><div class="pct-kicker"><span></span> جشنواره یلدای پک‌کرفت <span class="pct-date">۲۹ و ۳۰ آذر</span></div><h2 id="pct-title">شکار گنج <em>یلدایی</em></h2><p>سه گنج پنهان، سه فرصت برای پیروزی. اولین شکارچی که کد درست را ثبت کند، برنده است!</p><a class="pct-explore" href="/mods/">شروع کاوش در مودها <span aria-hidden="true">←</span></a></div><div class="pct-hero-art" aria-hidden="true"><span class="pct-art-moon"></span><span class="pct-art-frame"></span><span class="pct-art-key"><i></i><b></b><u></u></span><span class="pct-art-spark spark-one">✦</span><span class="pct-art-spark spark-two">✧</span><span class="pc-y-sprite pc-y-watermelon pct-art-watermelon"></span><span class="pc-y-sprite pc-y-pomegranate pct-art-pomegranate"></span></div></div><div class="pct-live"><div class="pct-live-info"><span class="pct-live-pill"><i></i><span class="pct-live-label"></span></span><strong class="pct-live-title"></strong><p class="pct-live-hint"></p></div><div class="pct-countdown" dir="ltr"><div><b data-clock="hours">––</b><small>ساعت</small></div><span>:</span><div><b data-clock="minutes">––</b><small>دقیقه</small></div><span>:</span><div><b data-clock="seconds">––</b><small>ثانیه</small></div></div></div><div class="pct-prizes-head"><h3>گنج‌های مسابقه</h3><span>شرکت رایگان</span></div><div class="pct-rounds" aria-label="جوایز و مراحل"></div><form class="pct-form" hidden><div class="pct-form-head"><h3>گنج رو پیدا کردی؟</h3><p>کد اختصاصی و آیدی پیام‌رسان خودت را ثبت کن.</p></div><label class="pct-field-label" for="pct-code">کد گنج</label><div class="pct-code-wrap"><input id="pct-code" name="code" dir="ltr" placeholder="PC-XXXXXXXXXXXXXXXXXXXXXXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="27" required><button type="button" class="pct-paste">جای‌گذاری</button></div><div class="pct-fields"><label>پیام‌رسان<select name="messenger" required><option value="telegram">تلگرام</option><option value="rubika">روبیکا</option></select></label><label>نام کاربری<input name="username" dir="ltr" placeholder="@username" autocomplete="off" spellcheck="false" maxlength="33" required></label></div><div class="pct-form-bottom"><p>نام کاربری فقط برای تحویل جایزه به برنده ذخیره می‌شود.</p><button type="submit" class="pct-primary">ثبت گنج و بررسی نتیجه <span aria-hidden="true">←</span></button></div></form><p class="pct-feedback" role="status" aria-live="polite"></p></div><div class="pct-private"><div class="pct-receipts" aria-live="polite"></div><button type="button" class="pct-secondary pct-recover" hidden>بازیابی رسید ثبت گنج</button><p class="pct-recover-feedback" role="status"></p></div>`;
        const topics=home.querySelector('.topics'),hero=home.querySelector('.hero-scene');if(topics)topics.after(section);else if(hero)hero.after(section);else home.prepend(section);
        $(section,'form').addEventListener('submit',claim);$(section,'.pct-paste').onclick=async()=>{const input=$(section,'input[name=code]');try{input.value=(await navigator.clipboard.readText()).trim().toUpperCase().slice(0,27);input.focus();}catch{input.focus();feedback($(section,'.pct-feedback'),'کد را با گزینه Paste یا Ctrl+V وارد کن.');}};
        $(section,'.pct-recover').onclick=()=>void recoverReceipt(true);
        if(['#pc-treasure','#pc-yalda-treasure'].includes(location.hash))requestAnimationFrame(()=>section.scrollIntoView({block:'start'}));return section;
    }
    function createChest(){ensureStyles();const section=document.createElement('section');section.id='pc-treasure-chest';section.className='pct-panel pct-mod';section.dir='rtl';section.setAttribute('aria-labelledby','pct-chest-title');section.innerHTML=`${chestArt()}<div class="pct-chest-copy"><div class="pct-kicker"><span></span> شکار گنج یلدایی</div><h2 id="pct-chest-title">صندوقچه گنج</h2><p class="pct-chest-hint">شاید گنج همین‌جاست.</p><button type="button" class="pct-primary pct-open">باز کردن صندوقچه <span aria-hidden="true">←</span></button><div class="pct-result" role="status" aria-live="polite"></div></div>`;modMain.append(section);$(section,'.pct-open').onclick=openChest;return section;}
    function recordReceipt(receipt){const list=receipts().filter(x=>x.roundId!==receipt.roundId);list.push(receipt);const saved=save(RECEIPT_KEY,list);if(saved)remove(PENDING_KEY);remove(DISCOVERY_KEY);return saved;}
    async function copyText(text,button){try{await navigator.clipboard.writeText(text);const old=button.textContent;button.textContent='کپی شد ✓';setTimeout(()=>button.textContent=old,1800);}catch{button.textContent='کد را دستی کپی کن';}}
    function renderReceipts(){const box=$(root,'.pct-receipts');if(!box)return;box.replaceChildren();for(const r of receipts()){
        if(!r?.claimId||!supportNames[r.messenger])continue;const article=document.createElement('article');article.className='pct-receipt';const headline=document.createElement('h3');headline.textContent='تبریک! گنج '+(names[r.roundId]||'')+' را شکار کردی!';const text=document.createElement('p');text.textContent='جایزه: '+money(r.prize)+' · با حساب '+r.username+' در '+supportNames[r.messenger]+' به پشتیبانی پیام بده.';const code=document.createElement('code');code.dir='ltr';code.textContent=r.claimId;const actions=document.createElement('div');actions.className='pct-actions';const copy=document.createElement('button');copy.type='button';copy.className='pct-secondary';copy.textContent='کپی شناسه پیگیری';copy.onclick=()=>copyText(r.claimId,copy);const link=document.createElement('a');link.href=supportLinks[r.messenger];link.target='_blank';link.rel='noopener';link.className='pct-primary';link.textContent='پیام به '+r.support;actions.append(copy,link);article.append(headline,text,code,actions);box.append(article);
    }$(root,'.pct-recover').hidden=!read(PENDING_KEY);}
    function renderRounds(rounds){const list=$(root,'.pct-rounds');list.replaceChildren();for(const r of rounds){const card=document.createElement('article');card.className='pct-round';card.dataset.round=r.id;card.dataset.status=r.status;const medal=document.createElement('span');medal.className='pct-gem';medal.setAttribute('aria-hidden','true');const content=document.createElement('div');content.className='pct-round-content';const name=document.createElement('h4');name.textContent='گنج '+names[r.id];const amount=document.createElement('strong');amount.textContent=fa.format(r.prize);const currency=document.createElement('small');currency.textContent=' تومان';amount.append(currency);const state=document.createElement('span');state.className='pct-round-status';state.textContent=labels[r.status]||'—';content.append(name,amount,state);card.append(medal,content);list.append(card);}}
    function render(){
        const rounds=getRounds(),current=activeRound(),key=roundKey(current),open=festivalOpen(),hasPrivate=receipts().length||read(PENDING_KEY);
        if(home){if(!open&&!hasPrivate){if(root)root.hidden=true;return;}if(!root)root=createHome();root.hidden=false;$(root,'.pct-public').hidden=!open;root.classList.toggle('pct-private-only',!open);if(!open){renderReceipts();return;}
            renderRounds(rounds);const next=rounds.filter(r=>r.status==='upcoming').sort((a,b)=>a.startsAt-b.startsAt)[0],title=$(root,'.pct-live-title'),hint=$(root,'.pct-live-hint'),label=$(root,'.pct-live-label'),live=$(root,'.pct-live');
            live.dataset.phase=current?'active':next?'upcoming':'idle';
            if(current){label.textContent='همین حالا فعال';title.textContent='گنج '+names[current.id]+' منتظر شکارچی‌ست!';hint.textContent='تا پایان این مرحله فرصت داری.';}
            else if(next){label.textContent='مرحله بعدی';title.textContent='گنج '+names[next.id];hint.textContent=timeFormat.format(next.startsAt)+' به وقت ایران';}
            else if(!snapshot||networkDown){label.textContent='در انتظار اتصال';title.textContent='زمان‌بندی مسابقه';hint.textContent=networkDown?'ارتباط موقتاً قطع است؛ اطلاعات دوباره بررسی می‌شود.':'در حال دریافت اطلاعات مسابقه…';}
            else if(snapshot.apiVersion!==2){label.textContent='در حال آماده‌سازی';title.textContent='مسابقه به‌زودی آماده می‌شود';hint.textContent='زمان‌بندی پس از تکمیل تنظیمات اعلام خواهد شد.';}
            else if(rounds.every(r=>['claimed','expired'].includes(r.status))){label.textContent='پایان مسابقه';title.textContent='شکار به پایان رسید';hint.textContent='از همراهی همه شکارچی‌ها متشکریم.';}
            else{label.textContent='به‌زودی';title.textContent='آماده شکار گنج شو!';hint.textContent='زمان شروع مراحل به محض اعلام نمایش داده می‌شود.';}
            const form=$(root,'form'),won=receipts().length>0;form.hidden=!current||won;
            if(current&&key!==lastFormRound&&!busy){form.elements.code.value='';lastFormRound=key;}
            const found=read(DISCOVERY_KEY),session=currentSession();if(found&&session&&found.sessionId===session.sessionId&&found.roundKey===key&&!form.elements.code.value)form.elements.code.value=found.code;
            if(!busy)$(form,'button[type=submit]').disabled=!current||won;
            renderReceipts();updateClock();
        }else if(modMain){if(!current){if(root)root.hidden=true;lastRoundKey='';return;}if(!root)root=createChest();root.hidden=false;if(key!==lastRoundKey&&!busy){root.dataset.state='closed';$(root,'.pct-result').replaceChildren();delete $(root,'.pct-result').dataset.kind;$(root,'.pct-chest-hint').textContent='گنج '+names[current.id]+' در یکی از صفحات مودها پنهان است.';const button=$(root,'.pct-open');button.hidden=false;setBusy(button,false,'باز کردن صندوقچه ←');lastRoundKey=key;}}
    }
    function updateClock(){if(!root||!home||root.hidden||!festivalOpen())return;const current=activeRound(),next=getRounds().filter(r=>r.status==='upcoming').sort((a,b)=>a.startsAt-b.startsAt)[0],target=current?.endsAt||next?.startsAt;const seconds=target?Math.max(0,Math.ceil((target-serverNow())/1000)):null;const values=seconds===null?['––','––','––']:[two.format(Math.floor(seconds/3600)),two.format(Math.floor(seconds%3600/60)),two.format(seconds%60)];['hours','minutes','seconds'].forEach((x,i)=>{$(root,`[data-clock="${x}"]`).textContent=values[i];});}
    async function openChest(){if(busy||!root)return;const button=$(root,'.pct-open'),result=$(root,'.pct-result');busy=true;setBusy(button,true,'در حال باز کردن…');root.dataset.state='opening';result.replaceChildren();delete result.dataset.kind;try{
        const before=activeRound();if(!before)throw fail('NO_ACTIVE_ROUND');const session=await ensureSession(),id=await modId(),key=roundKey(before),emptyKey='pct_v2_empty:'+key+':'+id+':'+session.sessionId.slice(0,16);let empty=false;try{empty=sessionStorage.getItem(emptyKey)==='1';}catch{}
        const data=empty?{found:false,roundId:before.id,startsAt:before.startsAt}:await api('/chest/open',{modId:id},session);
        if(data.found){root.dataset.state='found';button.hidden=true;save(DISCOVERY_KEY,{sessionId:session.sessionId,roundKey:data.roundId+':'+data.startsAt,code:data.code});const title=document.createElement('strong');title.textContent='گنج رو پیدا کردی! سریع کد رو ثبت کن.';const code=document.createElement('code');code.dir='ltr';code.textContent=data.code;const actions=document.createElement('div');actions.className='pct-actions';const copy=document.createElement('button');copy.type='button';copy.className='pct-secondary';copy.textContent='کپی کد گنج';copy.onclick=()=>copyText(data.code,copy);const link=document.createElement('a');link.href='/#pc-treasure';link.className='pct-primary';link.textContent='ثبت در صفحه اصلی ←';actions.append(copy,link);result.append(title,code,actions);}
        else{try{sessionStorage.setItem(emptyKey,'1');}catch{}root.dataset.state='empty';button.hidden=true;const title=document.createElement('strong');title.textContent='اینجا خبری از گنج نیست!';const link=document.createElement('a');link.href='/mods/';link.className='pct-secondary';link.textContent='برو سراغ مود بعدی ←';result.append(title,link);}
    }catch(e){root.dataset.state='closed';feedback(result,message(e),'error');if(e.code==='SESSION_EXPIRED'){remove(SESSION_KEY);remove(DISCOVERY_KEY);}if(e.code==='NO_ACTIVE_ROUND')void refresh(true);setBusy(button,false,'تلاش دوباره');}finally{busy=false;if(!button.hidden)setBusy(button,false,button.textContent);}}
    async function recoverReceipt(manual=false){if(!root||!home||busy&&!manual)return;const session=currentSession(),status=$(root,'.pct-recover-feedback'),button=$(root,'.pct-recover');if(!session){feedback(status,'نشست منقضی شده؛ با همان آیدی به پشتیبانی پیام بده.','error');return;}setBusy(button,true,'در حال بازیابی…');try{const r=await api('/receipt',{},session);if(r.receipts?.length){for(const item of r.receipts)recordReceipt(item);render();feedback(status,'رسید بازیابی شد.','success');}else feedback(status,'هنوز رسیدی برای این نشست ثبت نشده است. در صورت نیاز دوباره تلاش کن.');}catch(e){feedback(status,message(e),'error');}finally{setBusy(button,false,'بازیابی رسید ثبت گنج');}}
    async function claim(event){event.preventDefault();if(busy)return;const form=event.currentTarget,button=$(form,'button[type=submit]'),status=$(root,'.pct-feedback');const code=form.elements.code.value.trim().toUpperCase(),messenger=form.elements.messenger.value,username=form.elements.username.value.trim();
        if(!/^PC-[A-F0-9]{24}$/.test(code)){feedback(status,errors.INVALID_CODE,'error');return;}if(!/^@?[a-zA-Z0-9_]{3,32}$/.test(username)){feedback(status,errors.INVALID_USERNAME,'error');return;}const session=currentSession();if(!session){feedback(status,errors.SESSION_EXPIRED,'error');return;}const round=activeRound();if(!round){feedback(status,errors.NO_ACTIVE_ROUND,'error');return;}
        busy=true;setBusy(button,true,'در حال بررسی…');feedback(status,'');let sent=false;
        try{const result=await mathDialog('claim',session,proof=>{sent=true;save(PENDING_KEY,{roundKey:roundKey(round),at:Date.now()});return api('/claim',{code,messenger,username,...proof},session);});if(result.winner!==true)throw fail('SERVER_ERROR');const saved=recordReceipt(result);form.elements.code.value='';feedback(status,saved?'تبریک! جایزه به نام شما ثبت شد.':'برنده شدی؛ شناسه پیگیری را همین حالا ذخیره کن.','success');render();$(root,'.pct-receipts').scrollIntoView({block:'nearest',behavior:'smooth'});void refresh(true);
        }catch(e){if(sent&&['NETWORK_ERROR','SERVER_ERROR'].includes(e.code)){feedback(status,'پاسخ نهایی دریافت نشد. از بازیابی رسید استفاده کن.','error');renderReceipts();}else{remove(PENDING_KEY);feedback(status,message(e),'error');}if(e.code==='SESSION_EXPIRED'){remove(SESSION_KEY);remove(DISCOVERY_KEY);}if(e.code==='ROUND_CLOSED_OR_ALREADY_WON')void refresh(true);
        }finally{busy=false;setBusy(button,false,'ثبت گنج و بررسی نتیجه ←');if(read(PENDING_KEY))void recoverReceipt();}}
    function tick(){if(document.hidden)return;updateClock();const phase=getRounds().map(r=>r.id+':'+r.status).join(',')+'|'+festivalOpen();if(phase!==lastPhase){const previous=lastPhase;lastPhase=phase;if(!busy)render();if(previous&&festivalOpen()&&snapshot?.apiVersion===2)void refresh(true);}}
    render();void refresh();if(home&&read(PENDING_KEY))void recoverReceipt();
    setInterval(()=>{if(!document.hidden&&festivalOpen())void refresh();},CACHE_MS);setInterval(tick,1000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});window.addEventListener('pageshow',e=>{if(e.persisted)void refresh();});window.addEventListener('storage',e=>{if([STATUS_KEY,RECEIPT_KEY,DISCOVERY_KEY,PENDING_KEY].includes(e.key)&&!busy)void refresh();});
})();
