/* PackCraft Yalda treasure hunt — public client. No treasure locations or secret keys. */
(() => {
    'use strict';
    const API = 'https://packcraft-treasure-api.parsagolmahi91.workers.dev';
    const SITE_KEY = '0x4AAAAAAG3fKv0a-bq4OqLd'; // public Turnstile site key
    const SESSION_KEY = 'packcraft_treasure_session_v1';
    const STATUS_KEY = 'packcraft_treasure_status_v1';
    const DISCOVERY_KEY = 'packcraft_treasure_discovery_v1';
    const RECEIPT_KEY = 'packcraft_treasure_receipts_v1';
    const CACHE_MS = 30000;
    const FESTIVAL_END = Date.parse('2026-12-22T10:00:00+03:30');
    const home = document.querySelector('#home.tab-section');
    const path = location.pathname.replace(/\/index\.html$/, '/').replace(/\/$/, '');
    const modMatch = path.match(/^\/mods\/([^/]+)$/);
    const modMain = modMatch && document.querySelector('main');
    if (!home && !modMain) return;
    const $ = (root, selector) => root.querySelector(selector);
    const fa = new Intl.NumberFormat('fa-IR');
    const date = new Intl.DateTimeFormat('fa-IR', {timeZone:'Asia/Tehran', month:'long',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    const roundNames = {1:'نقره‌ای',2:'طلایی',3:'افسانه‌ای'};
    const supportNames = {telegram:'تلگرام',rubika:'روبیکا'};
    const supportLinks = {telegram:'https://t.me/TruthFollower',rubika:'https://rubika.ir/MountDamavand'};
    const labels = {disabled:'غیرفعال',upcoming:'به‌زودی',active:'در حال شکار',expired:'بدون برنده',claimed:'شکار شد'};
    const errText = {
        SESSION_EXPIRED:'نشست شما منقضی شده است. دوباره صندوقچه را باز کنید تا کد جدید بگیرید.',
        VERIFICATION_FAILED:'تأیید امنیتی انجام نشد. دوباره تلاش کنید.',
        WRONG_CODE:'این کد معتبر نیست یا به نشست شما تعلق ندارد.',
        INVALID_CODE:'کد گنج را کامل و صحیح وارد کنید.',
        INVALID_USERNAME:'نام کاربری پیام‌رسان را به‌درستی وارد کنید.',
        INVALID_MESSENGER:'پیام‌رسان را انتخاب کنید.',
        RATE_LIMIT:'تعداد درخواست‌ها زیاد است. کمی صبر کنید و دوباره امتحان کنید.',
        SLOW_DOWN:'برای ادامه جست‌وجو کمی صبر کنید (حدود یک دقیقه).',
        NO_ACTIVE_ROUND:'در حال حاضر مرحله فعالی وجود ندارد.',
        ROUND_CLOSED_OR_ALREADY_WON:'این مرحله پایان یافته، گنج قبلاً ثبت شده یا این حساب پیش‌تر برنده شده است.',
        STORAGE_UNAVAILABLE:'ذخیره‌سازی مرورگر در دسترس نیست. لطفاً آن را فعال کنید و دوباره تلاش کنید.',
        CHECK_CANCELLED:'تأیید امنیتی لغو شد.',
        CHECK_UNAVAILABLE:'سامانه تأیید امنیتی بارگذاری نشد. اتصال اینترنت را بررسی و دوباره امتحان کنید.',
        NETWORK_ERROR:'ارتباط با مسابقه برقرار نشد. دوباره تلاش کنید.',
        SERVER_ERROR:'سامانه مسابقه موقتاً در دسترس نیست. دوباره تلاش کنید.'
    };
    let snapshot = null, statusPromise = null, root = null, lastRoundKey = '', busy = false, widgetLoader = null;
    let memory = {};
    function read(key) {
        try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return memory[key] || null; }
    }
    function save(key, value) {
        memory[key] = value;
        try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
    }
    function remove(key) { delete memory[key]; try { localStorage.removeItem(key); } catch {} }
    function storageAvailable() { try { localStorage.setItem('pc_th_test','1'); localStorage.removeItem('pc_th_test'); return true; } catch { return false; } }
    function money(amount) { return fa.format(Number(amount) || 0) + ' تومان'; }
    function message(error) { return errText[error?.code || error?.message] || errText.SERVER_ERROR; }
    function fail(code) { return Object.assign(new Error(code),{code}); }
    function currentSession() {
        const session = read(SESSION_KEY);
        if (session && /^[a-f0-9]{64}$/.test(session.sessionId || '') && Number(session.expiresAt) > serverNow()+5000) return session;
        return null;
    }
    function getReceipt() { const r=read(RECEIPT_KEY); return Array.isArray(r) ? r : []; }
    async function api(route, body, session) {
        const headers = {};
        if (body !== undefined) headers['Content-Type']='application/json';
        if (session) headers.Authorization='Bearer '+session.sessionId;
        let res, data;
        const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),20000);
        try {
            res=await fetch(API+route,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),credentials:'omit',cache:'no-store',signal:controller.signal});
            data=await res.json();
        } catch { throw fail('NETWORK_ERROR'); }
        finally { clearTimeout(timer); }
        if (!res.ok || !data || data.success!==true) throw fail(data?.error || 'SERVER_ERROR');
        return data;
    }
    function serverNow() { return snapshot ? snapshot.serverTime + (Date.now()-snapshot.savedAt) : Date.now(); }
    function getRounds() {
        return (snapshot?.rounds || []).map(r => {
            let status=r.status;
            if (status==='upcoming' && serverNow()>=r.startsAt && serverNow()<r.endsAt) status='active';
            if ((status==='upcoming'||status==='active') && serverNow()>=r.endsAt) status='expired';
            return {...r,status};
        });
    }
    function activeRound() { return serverNow()<FESTIVAL_END ? getRounds().find(r=>r.status==='active') : undefined; }
    function roundKey(r) { return r ? r.id+':'+r.startsAt : ''; }
    async function refresh(force=false) {
        if(serverNow()>=FESTIVAL_END){if(getReceipt().length&&home)render();else if(root)root.hidden=true;return;}
        if (statusPromise) return statusPromise;
        const cached=read(STATUS_KEY);
        if (!force && cached && Array.isArray(cached.rounds) && Number.isFinite(cached.savedAt) && Date.now()-cached.savedAt>=0 && Date.now()-cached.savedAt<CACHE_MS) {
            snapshot=cached; render(); return;
        }
        statusPromise=(async()=>{
            try {
                const data=await api('/status');
                if (!Array.isArray(data.rounds)||!Number.isFinite(data.serverTime)) throw fail('SERVER_ERROR');
                snapshot={rounds:data.rounds,serverTime:data.serverTime,savedAt:Date.now()};
                save(STATUS_KEY,snapshot); render();
            } catch { if (snapshot) render(); }
            finally { statusPromise=null; }
        })();
        return statusPromise;
    }
    function loadTurnstile() {
        if (window.turnstile?.render) return Promise.resolve(window.turnstile);
        if (widgetLoader) return widgetLoader;
        widgetLoader=new Promise((resolve,reject)=>{
            const script=document.createElement('script'); script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
            script.async=true; script.defer=true;
            let timer=setTimeout(()=>{script.remove();reject(fail('CHECK_UNAVAILABLE'));},18000);
            script.onload=()=>{clearTimeout(timer); if(window.turnstile?.render) resolve(window.turnstile); else reject(fail('CHECK_UNAVAILABLE'));};
            script.onerror=()=>{clearTimeout(timer);script.remove();reject(fail('CHECK_UNAVAILABLE'));};
            document.head.append(script);
        }).catch(e=>{widgetLoader=null;throw e;});
        return widgetLoader;
    }
    async function challenge() {
        const dialog=document.createElement('dialog'); dialog.className='pct-check'; dialog.dir='rtl';
        dialog.innerHTML='<div class="pct-check-head"><h3>تأیید امنیتی</h3><button type="button" class="pct-close" aria-label="بستن">×</button></div><p>برای ادامه مسابقه، تأیید کنید که ربات نیستید.</p><div class="pct-widget" aria-live="polite">در حال اتصال…</div>';
        const host=$(dialog,'.pct-widget'); document.body.append(dialog); dialog.showModal();
        return new Promise((resolve,reject)=>{
            let done=false, widgetId=null, turnstile=null;
            const timeout=setTimeout(()=>finish(false,'CHECK_UNAVAILABLE'),120000);
            function finish(ok,value) {
                if(done)return; done=true; clearTimeout(timeout);
                if(widgetId!==null)try{turnstile.remove(widgetId);}catch{}
                dialog.close(); dialog.remove();
                ok?resolve(value):reject(fail(value));
            }
            $(dialog,'.pct-close').onclick=()=>finish(false,'CHECK_CANCELLED');
            dialog.addEventListener('cancel',e=>{e.preventDefault();finish(false,'CHECK_CANCELLED');});
            loadTurnstile().then(t=>{
                if(done)return;
                turnstile=t; host.textContent='';
                try { widgetId=turnstile.render(host,{sitekey:SITE_KEY,theme:'dark',size:'flexible',callback:token=>queueMicrotask(()=>finish(true,token)),'error-callback':()=>{finish(false,'CHECK_UNAVAILABLE');return true;},'expired-callback':()=>finish(false,'VERIFICATION_FAILED'),'timeout-callback':()=>finish(false,'VERIFICATION_FAILED')}); }
                catch { finish(false,'CHECK_UNAVAILABLE'); }
            }).catch(()=>finish(false,'CHECK_UNAVAILABLE'));
        });
    }
    async function ensureSession() {
        let s=currentSession(); if(s)return s;
        if(!storageAvailable())throw fail('STORAGE_UNAVAILABLE');
        const token=await challenge();
        const result=await api('/session',{token});
        s={sessionId:result.sessionId,expiresAt:result.expiresAt};
        if(!save(SESSION_KEY,s))throw fail('STORAGE_UNAVAILABLE');
        remove(DISCOVERY_KEY); return s;
    }
    async function modId() {
        // Stable ASCII identity, including Persian slugs. Admin hashes the same decoded slug.
        const slug=decodeURIComponent(modMatch[1]).normalize('NFC');
        const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(slug));
        return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
    }
    function statusLine(el, text, kind='') { el.textContent=text; el.dataset.kind=kind; }
    function setBusy(button,value,label) { button.disabled=value; button.setAttribute('aria-busy',String(value)); if(label)button.textContent=label; }
    function art() { return '<div class="pct-chest-art" aria-hidden="true"><span class="pct-chest-glow"></span><span class="pct-chest-lid"></span><span class="pct-chest-base"></span><span class="pct-chest-lock"></span><span class="pct-spark pct-spark-a"></span><span class="pct-spark pct-spark-b"></span></div>'; }
    function createHome() {
        const section=document.createElement('section'); section.id='pc-treasure'; section.className='pct-panel pct-home'; section.dir='rtl'; section.setAttribute('aria-labelledby','pct-title');
        section.innerHTML='<div class="pct-home-head"><div><div class="pct-kicker"><span></span> جشنواره یلدای پک‌کرفت</div><h2 id="pct-title">شکار گنج <em>یلدایی</em></h2><p>گنج در دنیای مودها پنهان شده. پیدا کن، کد را ثبت کن و زودتر از همه جایزه را شکار کن!</p></div>'+art()+'</div><div class="pct-rounds" aria-label="مراحل مسابقه"></div><div class="pct-live"><div><strong class="pct-live-title"></strong><p class="pct-live-hint"></p></div><div class="pct-clock" dir="ltr" aria-label="زمان باقی‌مانده"></div></div><form class="pct-form"><div class="pct-form-head"><h3>ثبت کد گنج</h3><a href="/mods/">جست‌وجو در مودها ←</a></div><div class="pct-fields"><label>کد گنج<input name="code" dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="PC-…" maxlength="27" required></label><label>پیام‌رسان<select name="messenger" required><option value="telegram">تلگرام</option><option value="rubika">روبیکا</option></select></label><label>نام کاربری<input name="username" dir="ltr" autocomplete="off" spellcheck="false" placeholder="@username" maxlength="33" required></label></div><p class="pct-privacy">تنها در صورت برنده شدن، نام کاربری شما برای تحویل جایزه ثبت می‌شود. با همان حساب به پشتیبانی پیام دهید.</p><button class="pct-primary" type="submit">ثبت گنج و بررسی نتیجه</button><p class="pct-feedback" role="status" aria-live="polite"></p></form><div class="pct-receipts" aria-live="polite"></div>';
        const promo=home.querySelector('#pc-yalda-treasure');
        if(promo)promo.after(section);else home.prepend(section);
        $(section,'form').addEventListener('submit',claim);
        if(location.hash==='#pc-treasure') requestAnimationFrame(()=>section.scrollIntoView({block:'start'}));
        return section;
    }
    function createChest() {
        const section=document.createElement('section'); section.id='pc-treasure-chest'; section.className='pct-panel pct-mod'; section.dir='rtl'; section.setAttribute('aria-labelledby','pct-chest-title');
        section.innerHTML=art()+'<div class="pct-chest-copy"><div class="pct-kicker"><span></span> شکار گنج یلدا</div><h2 id="pct-chest-title">صندوقچه گنج</h2><p class="pct-chest-hint">شاید گنج همین‌جاست! صندوقچه را باز کن.</p><button type="button" class="pct-primary">باز کردن صندوقچه</button><div class="pct-result" role="status" aria-live="polite"></div></div>';
        modMain.append(section); $(section,'button').addEventListener('click',openChest); return section;
    }
    function renderReceipt() {
        const box=$(root,'.pct-receipts'); if(!box)return;
        const receipts=getReceipt(); box.replaceChildren();
        receipts.forEach(receipt=>{
            if(!receipt?.claimId||!supportNames[receipt.messenger])return;
            const article=document.createElement('article'); article.className='pct-receipt';
            const title=document.createElement('h3'); title.textContent='تبریک! گنج '+(roundNames[receipt.roundId]||'')+' را شکار کردی!';
            const detail=document.createElement('p'); detail.textContent='جایزه: '+money(receipt.prize)+' — با حساب '+receipt.username+' در '+supportNames[receipt.messenger]+' پیام بده.';
            const code=document.createElement('code'); code.dir='ltr'; code.textContent=receipt.claimId;
            const actions=document.createElement('div'); actions.className='pct-receipt-actions';
            const copy=document.createElement('button'); copy.type='button'; copy.className='pct-secondary'; copy.textContent='کپی شناسه پیگیری'; copy.onclick=()=>copyText(receipt.claimId,copy);
            const link=document.createElement('a'); link.href=supportLinks[receipt.messenger]; link.target='_blank'; link.rel='noopener'; link.className='pct-primary'; link.textContent='پیام به '+receipt.support;
            actions.append(copy,link); article.append(title,detail,code,actions); box.append(article);
        });
    }
    function render() {
        const rounds=getRounds(), current=serverNow()<FESTIVAL_END?activeRound():null, key=roundKey(current), scheduled=serverNow()<FESTIVAL_END&&rounds.some(r=>r.status!=='disabled');
        if(home) {
            if(!scheduled&&!getReceipt().length){if(root)root.hidden=true;return;}
            if(!root){installStyles();root=createHome();}
            root.hidden=false;
            const list=$(root,'.pct-rounds'); list.replaceChildren();
            rounds.forEach(r=>{
                const card=document.createElement('div'); card.className='pct-round';card.dataset.round=r.id;card.dataset.status=r.status;
                const name=document.createElement('span'); name.textContent='گنج '+(roundNames[r.id]||r.name);
                const prize=document.createElement('strong');prize.textContent=money(r.prize);
                const status=document.createElement('small'); status.textContent=labels[r.status]||'—'; card.append(name,prize,status);list.append(card);
            });
            const upcoming=rounds.filter(r=>r.status==='upcoming').sort((a,b)=>a.startsAt-b.startsAt)[0];
            const liveTitle=$(root,'.pct-live-title'), hint=$(root,'.pct-live-hint');
            if(current){liveTitle.textContent='گنج '+roundNames[current.id]+' فعال است!';hint.textContent='قبل از پایان مرحله، صندوقچه‌ها را جست‌وجو کن.';}
            else if(upcoming){liveTitle.textContent='مرحله بعد: گنج '+roundNames[upcoming.id];hint.textContent=date.format(upcoming.startsAt)+' به وقت ایران';}
            else{liveTitle.textContent='در حال حاضر شکار فعال نیست'; hint.textContent=scheduled?'وضعیت مراحل را در کارت‌های بالا ببین.':'رسیدهای شما در پایین نگهداری می‌شوند.';}
            const form=$(root,'form');
            form.hidden=!current;
            const found=read(DISCOVERY_KEY),s=currentSession();
            if(found&&s&&found.sessionId===s.sessionId&&found.roundKey===key&&!form.elements.code.value)form.elements.code.value=found.code;
            if(!busy)$(form,'button[type=submit]').disabled=!current;
            renderReceipt(); updateClock();
        } else if(modMain) {
            if(!current){if(root)root.hidden=true;lastRoundKey='';return;}
            if(!root){installStyles();root=createChest();}
            root.hidden=false;
            if(key!==lastRoundKey&&!busy){
                root.dataset.state='closed';$(root,'.pct-result').replaceChildren();
                $(root,'.pct-chest-hint').textContent='گنج '+roundNames[current.id]+' در یکی از صفحات پنهان است.';
                $(root,'button').hidden=false;setBusy($(root,'button'),false,'باز کردن صندوقچه');lastRoundKey=key;
            }
        }
    }
    function updateClock() {
        if(!root||!home||root.hidden)return;
        const clock=$(root,'.pct-clock'), current=activeRound(), next=getRounds().filter(r=>r.status==='upcoming').sort((a,b)=>a.startsAt-b.startsAt)[0];
        const target=current?.endsAt||next?.startsAt;
        if(!target||serverNow()>=FESTIVAL_END){clock.textContent='—';return;}
        const sec=Math.max(0,Math.ceil((target-serverNow())/1000));
        clock.textContent=[Math.floor(sec/3600),Math.floor(sec%3600/60),sec%60].map(x=>String(x).padStart(2,'0')).join(':');
    }
    async function copyText(text, button) {
        try{await navigator.clipboard.writeText(text); const old=button.textContent; button.textContent='کپی شد ✓'; setTimeout(()=>{button.textContent=old;},1800);}
        catch{button.textContent='کد را دستی کپی کنید';}
    }
    async function openChest() {
        if(busy||!root)return;
        const button=$(root,'button'),result=$(root,'.pct-result');
        busy=true;setBusy(button,true,'در حال باز کردن…');root.dataset.state='opening';result.replaceChildren();
        try{
            const round=activeRound(); if(!round)throw fail('NO_ACTIVE_ROUND');
            const s=await ensureSession();
            const id=await modId(), roundIdentity=roundKey(round);
            // Do not charge the API again for a previously opened empty chest in this browser.
            const emptyKey='pct_empty:'+roundIdentity+':'+id+':'+s.sessionId.slice(0,16);
            let empty=false;try{empty=sessionStorage.getItem(emptyKey)==='1';}catch{}
            const data=empty?{found:false}:await api('/chest/open',{modId:id},s);
            if(data.found){
                root.dataset.state='found';button.hidden=true;
                save(DISCOVERY_KEY,{sessionId:s.sessionId,roundKey:roundIdentity,code:data.code});
                const title=document.createElement('strong');title.textContent='گنج رو پیدا کردی! هنوز باید کد رو ثبت کنی.';
                const code=document.createElement('code');code.dir='ltr';code.textContent=data.code;
                const actions=document.createElement('div');actions.className='pct-receipt-actions';
                const copy=document.createElement('button');copy.type='button';copy.className='pct-secondary';copy.textContent='کپی کد';copy.onclick=()=>copyText(data.code,copy);
                const link=document.createElement('a');link.href='/#pc-treasure';link.className='pct-primary';link.textContent='ثبت در صفحه اصلی ←';
                actions.append(copy,link);result.append(title,code,actions);
            }else{
                try{sessionStorage.setItem(emptyKey,'1');}catch{}
                root.dataset.state='empty';button.hidden=true;
                const p=document.createElement('strong');p.textContent='اینجا خبری از گنج نیست!';
                const link=document.createElement('a');link.href='/mods/';link.className='pct-secondary';link.textContent='برو سراغ مود بعدی ←';result.append(p,link);
            }
        }catch(e){
            root.dataset.state='closed';statusLine(result,message(e),'error');
            if(e.code==='SESSION_EXPIRED'){remove(SESSION_KEY);remove(DISCOVERY_KEY);}
            if(e.code==='NO_ACTIVE_ROUND')void refresh(true);
            setBusy(button,false,'تلاش دوباره');
        }finally{busy=false;if(!button.hidden)setBusy(button,false,button.textContent);}
    }
    async function claim(event) {
        event.preventDefault(); if(busy)return;
        const form=event.currentTarget, button=$(form,'button[type=submit]'), feedback=$(form,'.pct-feedback');
        const code=form.elements.code.value.trim().toUpperCase(), messenger=form.elements.messenger.value,username=form.elements.username.value.trim();
        if(!/^PC-[A-F0-9]{24}$/.test(code)){statusLine(feedback,errText.INVALID_CODE,'error');return;}
        if(!/^@?[a-zA-Z0-9_]{3,32}$/.test(username)){statusLine(feedback,errText.INVALID_USERNAME,'error');return;}
        const s=currentSession();if(!s){statusLine(feedback,errText.SESSION_EXPIRED,'error');return;}
        if(!activeRound()){statusLine(feedback,errText.NO_ACTIVE_ROUND,'error');return;}
        busy=true;setBusy(button,true,'در حال بررسی…');statusLine(feedback,'در حال تأیید امنیتی…');
        try{
            const token=await challenge();
            statusLine(feedback,'در حال ثبت کد در سرور…');
            const receipt=await api('/claim',{code,messenger,username,token},s);
            if(receipt.winner!==true)throw fail('SERVER_ERROR');
            const receipts=getReceipt().filter(x=>x.roundId!==receipt.roundId);
            receipts.push(receipt);const saved=save(RECEIPT_KEY,receipts);
            remove(DISCOVERY_KEY);form.elements.code.value='';
            statusLine(feedback,saved?'تبریک، شما برنده شدید!':'برنده شدید! شناسه پیگیری را همین حالا کپی کنید.','success');
            renderReceipt();$(root,'.pct-receipts').scrollIntoView({block:'nearest',behavior:'smooth'});
            void refresh(true);
        }catch(e){
            statusLine(feedback,message(e),'error');
            if(e.code==='SESSION_EXPIRED'){remove(SESSION_KEY);remove(DISCOVERY_KEY);}
            if(e.code==='ROUND_CLOSED_OR_ALREADY_WON')void refresh(true);
            if(e.code==='NETWORK_ERROR')statusLine(feedback,'پاسخ ثبت دریافت نشد. اگر مجدداً پیام پایان مرحله را دیدید، با همان حساب به پشتیبانی پیام دهید.','error');
        }finally{busy=false;setBusy(button,false,'ثبت گنج و بررسی نتیجه');}
    }
    function installStyles(){
        if(document.getElementById('pct-style'))return;
        const style=document.createElement('style');style.id='pct-style';style.textContent=`
#pc-treasure[hidden],#pc-treasure-chest[hidden],.pct-panel [hidden]{display:none!important}
.pct-panel,.pct-check{--pct-ink:#fff8e5;--pct-muted:#c7c9bc;--pct-gold:#f7c96e;--pct-red:#e44657;--pct-border:rgba(233,195,122,.20);color:var(--pct-ink);font-family:inherit;box-sizing:border-box}
.pct-panel *,.pct-check *{box-sizing:border-box}.pct-panel{position:relative;isolation:isolate;overflow:hidden;border:1px solid var(--pct-border);border-radius:24px;background:radial-gradient(ellipse at 8% 8%,#62332d 0,transparent 42%),linear-gradient(125deg,#24151b,#162c23 80%);box-shadow:0 14px 40px #09110a30;margin:24px 0;padding:clamp(18px,3.5vw,34px);text-align:right}
.pct-home{margin-top:10px;scroll-margin-top:100px}.pct-home-head{display:flex;align-items:center;justify-content:space-between;gap:28px}.pct-kicker{display:flex;align-items:center;gap:8px;color:var(--pct-gold);font-size:.78rem;font-weight:650}.pct-kicker>span{width:8px;height:8px;background:#eb6470;transform:rotate(45deg);box-shadow:0 0 12px #eb6470}.pct-panel h2{margin:8px 0 6px;line-height:1.3;font-size:clamp(1.55rem,3.1vw,2.65rem);color:var(--pct-ink);letter-spacing:-.045em}.pct-panel h2 em{font-style:normal;color:var(--pct-gold)}.pct-panel p{color:var(--pct-muted);font-size:.9rem;margin:0;line-height:1.8}.pct-panel h3,.pct-check h3{font-size:1.1rem;color:var(--pct-ink);margin:0}.pct-rounds{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:20px 0 13px}.pct-round{display:flex;flex-direction:column;gap:5px;padding:14px;background:#ffffff07;border:1px solid #ffffff13;border-radius:14px;min-width:0}.pct-round span{font-size:.76rem;color:var(--pct-muted)}.pct-round strong{font-size:clamp(.88rem,1.8vw,1.25rem);color:#f8e6b8;line-height:1.5}.pct-round[data-round="1"] strong{color:#dce2df}.pct-round[data-round="3"] strong{color:#c5e7dc}.pct-round small{font-size:.72rem;color:var(--pct-muted)}.pct-round[data-status="active"]{border-color:#dfaa56;background:#ffd47813}.pct-round[data-status="active"] small{color:#ffd487}.pct-round[data-status="claimed"] small{color:#94dab1}.pct-live{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 15px;background:#070c0b55;border-radius:14px}.pct-live-title{font-size:1rem}.pct-live-hint{font-size:.78rem!important}.pct-clock{font-variant-numeric:tabular-nums;font-size:clamp(1.2rem,3vw,1.7rem);letter-spacing:.04em;font-weight:800;color:var(--pct-gold);white-space:nowrap}.pct-form{margin-top:17px;border-top:1px solid var(--pct-border);padding-top:16px}.pct-form-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px}.pct-panel a{color:#f9d28b;text-decoration:none}.pct-form-head a{font-size:.83rem}.pct-fields{display:grid;grid-template-columns:1.45fr .75fr 1fr;gap:9px}.pct-fields label{display:grid;gap:6px;font-size:.78rem;color:var(--pct-muted)}.pct-fields input,.pct-fields select{width:100%;min-width:0;font:inherit;font-size:.95rem;background:#101a17;color:#fff8e5;border:1px solid #ffffff26;border-radius:10px;padding:11px 12px;outline:none}.pct-fields input:focus,.pct-fields select:focus{border-color:var(--pct-gold);box-shadow:0 0 0 3px #f7c96e20}.pct-privacy{font-size:.74rem!important;margin:10px 0!important}.pct-panel .pct-primary,.pct-panel .pct-secondary,.pct-check button{font:inherit;cursor:pointer;display:inline-flex;justify-content:center;align-items:center;gap:8px;border-radius:10px;padding:10px 17px;min-height:42px;font-size:.86rem;font-weight:750;text-decoration:none;transition:transform .18s,background .18s;line-height:1.45}.pct-panel .pct-primary{color:#312014!important;background:linear-gradient(135deg,#ffdc91,#e4a74d);border:1px solid #fbd590}.pct-panel .pct-secondary{background:#ffffff09;color:#ffdd9b;border:1px solid #ffffff29}.pct-panel .pct-primary:hover,.pct-panel .pct-secondary:hover{transform:translateY(-1px)}.pct-panel button:disabled{opacity:.65;cursor:wait;transform:none!important}.pct-panel button:focus-visible,.pct-panel a:focus-visible,.pct-check button:focus-visible{outline:2px solid #f7c96e;outline-offset:3px}.pct-feedback:not(:empty){margin-top:8px}.pct-panel [data-kind="error"]{color:#ffabac!important}.pct-panel [data-kind="success"]{color:#b0edc4!important}.pct-receipt{padding:15px;border:1px solid #97cb9c70;background:#19412a70;border-radius:14px;margin-top:14px;display:grid;gap:9px}.pct-receipt h3{color:#cbf7c7}.pct-panel code{display:block;overflow-wrap:anywhere;user-select:text;font-family:ui-monospace,monospace;font-size:clamp(.72rem,2vw,1rem);padding:9px 12px;border:1px dashed #e5ca8770;background:#080e0c90;color:#ffe0a0;border-radius:8px;max-width:100%;width:max-content}.pct-receipt-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.pct-mod{display:flex;align-items:center;justify-content:center;gap:clamp(24px,5vw,65px);min-height:200px}.pct-chest-copy{flex:1;max-width:680px}.pct-chest-copy>.pct-primary{margin-top:14px}.pct-result{display:grid;gap:9px;justify-items:start;margin-top:12px}.pct-result strong{color:var(--pct-gold);font-size:1rem}.pct-chest-art{position:relative;width:130px;height:130px;flex:0 0 130px;display:grid;place-items:center;perspective:420px;filter:drop-shadow(0 11px 15px #0007)}.pct-chest-glow{position:absolute;inset:5px;background:radial-gradient(ellipse,#f4b65245,transparent 67%);pointer-events:none;opacity:.6}.pct-chest-base,.pct-chest-lid{position:absolute;left:16px;right:16px;border:4px solid #593119;box-shadow:inset 0 0 0 2px #c99248,0 4px #1c1713;background:repeating-linear-gradient(0deg,#956233 0 12px,#7c4e29 12px 14px)}.pct-chest-base{height:50px;bottom:19px;border-radius:2px;z-index:2}.pct-chest-lid{height:36px;bottom:65px;border-radius:12px 12px 2px 2px;transform-origin:50% 100%;z-index:3;background:linear-gradient(#c18a43,#9a602e);transition:transform .45s cubic-bezier(.2,.85,.25,1.2)}.pct-chest-base:before,.pct-chest-lid:before{content:"";position:absolute;inset:0 10px;border-left:9px solid #dab36a;border-right:9px solid #dab36a}.pct-chest-lock{position:absolute;bottom:54px;z-index:4;left:calc(50% - 9px);width:18px;height:23px;border:3px solid #785320;border-radius:3px;background:#ffdc8e;box-shadow:0 0 0 1px #eabb69;transition:transform .4s}.pct-chest-lock:after{content:"";position:absolute;width:5px;height:9px;background:#5f421c;left:4px;top:4px}.pct-spark{position:absolute;width:7px;height:7px;background:#ffdc80;transform:rotate(45deg);box-shadow:0 0 16px #ffcf74;opacity:.6}.pct-spark-a{top:14px;right:9px}.pct-spark-b{top:37px;left:2px;width:5px;height:5px}.pct-mod[data-state="opening"] .pct-chest-art{animation:pct-shake .55s infinite}.pct-mod[data-state="found"] .pct-chest-lid,.pct-mod[data-state="empty"] .pct-chest-lid{transform:rotateX(-97deg)}.pct-mod[data-state="found"] .pct-chest-lock,.pct-mod[data-state="empty"] .pct-chest-lock{transform:translateY(12px)}.pct-mod[data-state="found"] .pct-chest-glow{opacity:1;animation:pct-glow 1.5s ease-in-out infinite alternate}.pct-mod[data-state="found"] .pct-chest-art{filter:drop-shadow(0 0 17px #f7c45b90)}.pct-mod[data-state="empty"] .pct-spark{opacity:0}@keyframes pct-shake{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(2deg)}}@keyframes pct-glow{to{transform:scale(1.35);opacity:.55}}.pct-check{width:min(410px,calc(100% - 24px));border:1px solid #b28e5466;border-radius:18px;background:#16231d;padding:20px;box-shadow:0 24px 80px #0009}.pct-check::backdrop{background:#040a08bf;backdrop-filter:blur(3px)}.pct-check-head{display:flex;justify-content:space-between;align-items:center;gap:10px}.pct-check p{color:var(--pct-muted);font-size:.86rem;line-height:1.7;margin:12px 0}.pct-check .pct-close{min-height:35px;width:35px;padding:0;border:1px solid #ffffff20;color:#fff8e5;background:#ffffff08;font-size:1.3rem}.pct-widget{width:100%;min-height:70px;color:var(--pct-muted);overflow:hidden}
@media(max-width:650px){.pct-panel{border-radius:16px;padding:16px}.pct-home-head{gap:8px}.pct-home-head .pct-chest-art{width:84px;height:94px;flex:0 0 84px;transform:scale(.82);margin-inline:-5px}.pct-home-head .pct-chest-base,.pct-home-head .pct-chest-lid{left:0;right:0}.pct-home-head .pct-chest-base{bottom:13px}.pct-home-head .pct-chest-lid{bottom:59px}.pct-home-head .pct-chest-lock{bottom:48px}.pct-rounds{gap:5px}.pct-round{padding:9px 7px;gap:4px}.pct-round span,.pct-round small{font-size:.66rem}.pct-round strong{font-size:.8rem}.pct-fields{grid-template-columns:1fr 1fr}.pct-fields label:first-child{grid-column:1/-1}.pct-form .pct-primary{width:100%}.pct-mod{flex-direction:column;align-items:center;gap:4px;text-align:center}.pct-chest-copy{width:100%}.pct-mod .pct-kicker,.pct-result{justify-content:center;justify-items:center}.pct-mod .pct-receipt-actions{justify-content:center}.pct-live{padding:10px}.pct-live-title{font-size:.88rem}.pct-live-hint{font-size:.7rem!important}}
@media(prefers-reduced-motion:reduce){.pct-panel *,.pct-check *{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
`; document.head.append(style);
    }
    let previousPhase='';
    function tick(){
        if(document.hidden)return;
        updateClock();
        const phase=getRounds().map(r=>r.id+':'+r.status).join(',');
        if(snapshot&&phase!==previousPhase){previousPhase=phase;if(!busy)render();}
    }
    void refresh();
    setInterval(()=>{if(!document.hidden)void refresh();},CACHE_MS);
    setInterval(tick,1000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
    window.addEventListener('pageshow',e=>{if(e.persisted)void refresh();});
    window.addEventListener('storage',e=>{if([STATUS_KEY,RECEIPT_KEY,DISCOVERY_KEY].includes(e.key)&&!busy)void refresh();});
})();
