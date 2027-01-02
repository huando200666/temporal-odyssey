/* Catalog projection. No XP, account, question or event ID migrations. */
(() => {
  'use strict';
  const data=window.TEMPORAL_TIMELINE;
  const assetBase=new URL('../assets/images/',document.currentScript.src);
  const $=s=>document.querySelector(s),esc=s=>escapeHtml(String(s||''));
  let current='founding',group='origins',selected='laclong',filter='all',refreshTimer;
  const title='Dòng thời gian lịch sử';
  const screens={};
  let map;
  function leaveMap(){map?.destroy();map=null;}
  for(const id of ['timeline','chapter']) {
    const root=document.createElement('section');root.id='s-'+id;root.className='screen history-screen';root.dataset.keepArt='true';
    document.body.append(root);screens[id]=root;
  }
  function profile(){return getUserProfile(getCurrentUsername());}
  function adventureState(ev){
    if(!ev.questConfig)return null;
    const guest=window.temporalGuest?.isActive();
    const device=window.TEMPORAL_STATIC_HOST&&!window.TEMPORAL_API_BASE&&!window.TEMPORAL_SHEETS_CHAPTER;
    if(!guest&&!device)return null;
    try{
      const suffix=guest?'':'.user.'+encodeURIComponent(getCurrentUsername());
      return JSON.parse(localStorage.getItem('temporal.adv.'+ev.id+suffix)||'null');
    }catch{return null;}
  }
  function status(ev){
    if(ev.status==='locked')return ['locked','Chưa mở khóa'];
    if(ev.status==='developing')return ['developing','Đang phát triển'];
    const pr=profile(),p=pr.event_progress?.[ev.id],journal=pr.journal||[];
    const stage=adventureState(ev);
    if(stage?.completed||p?.completed||journal.some(j=>j.eventId===ev.id&&j.type==='complete'))return ['done','Đã hoàn thành'];
    if(stage?.avatar||p||journal.some(j=>j.eventId===ev.id&&j.type==='open'))return ['current','Đang khám phá'];
    return ['available','Có thể khám phá'];
  }
  function progress(id){
    const list=data.events.filter(e=>e.periodId===id&&e.status==='available');
    return {done:list.filter(e=>status(e)[0]==='done').length,total:list.length};
  }
  function image(ev,cls=''){
    if(ev.artIndex>=0)return `<span class="history-event-art ${ev.coverAsset} ${cls}" style="--x:${ev.artIndex%6*20}%;--y:${Math.floor(ev.artIndex/6)*20}%" role="img" aria-label="Minh họa ${esc(ev.title)}"></span>`;
    return `<img class="${cls}" loading="lazy" decoding="async" src="${new URL(ev.coverAsset||'chapters/01.webp',assetBase)}" alt="Minh họa ${esc(ev.title)}">`;
  }
  function header(back,where){
    return `<header class="history-header"><button class="history-back" data-action="${back}" aria-label="Quay lại">←</button><a class="history-brand" href="#/landing" data-action="home"><img src="${new URL('icons/icon-2.jpg',assetBase)}" alt="Logo Temporal Odyssey"><span>TEMPORAL ODYSSEY</span></a><span class="history-location">${where}</span><div class="history-account"><span class="history-xp">☆ ${String(Number(xp)||0)} XP</span><button data-action="avatar" class="history-avatar" aria-label="Chọn người du hành">${esc(window.TemporalAvatar?.label()||'Người du hành')}</button></div></header>`;
  }
  function footer(){return `<footer class="history-footer"><button data-action="timeline">◈ Dòng thời gian</button><button data-action="culture">❀ Kho tàng văn hóa</button><button data-action="journal">▤ Sổ tay của em</button><button data-action="upgrade">✧ Nâng cấp</button></footer>`;}
  function show(which,path,opts={}){
    window.AdventureEntry?.close();window.JourneyMap?.closeDetail();
    document.querySelectorAll('.screen.active').forEach(n=>n.classList.remove('active'));
    screens[which].classList.add('active');document.body.classList.add('history-open');
    if(!opts.skipRoute && temporalRoutePath()!==path) history.pushState({screen:which,cat:current},'',window.TEMPORAL_STATIC_HOST?'#'+path:path);
  }
  function timeline(opts={}){
    leaveMap();
    const root=screens.timeline;
    root.innerHTML=header('home','CHỌN HÀNH TRÌNH')+`<main class="timeline-main"><div class="history-heading"><span class="history-kicker">MỖI DẤU MỐC, MỘT CÂU CHUYỆN</span><h1>${title}</h1><div class="history-flourish" aria-hidden="true">〰 ❀ 〰</div><p>Chọn một thời kỳ. Cùng khám phá, đặt câu hỏi và viết tiếp sổ tay lịch sử.</p></div><div class="history-carousel"><button class="history-arrow previous" data-action="previous" aria-label="4 chương trước">‹</button><div class="timeline-track" role="region" aria-label="12 chương lịch sử. Dùng phím mũi tên để di chuyển." tabindex="0">`+data.chapters.map(c=>{
      const p=progress(c.id),available=p.total>0;
      return `<article class="period-card ${p.done?'has-progress':''}" data-period="${c.id}"><div class="period-picture"><img src="${new URL(c.coverAsset,assetBase)}" alt="Minh họa chibi ${esc(c.title)}" loading="${c.number<=4?'eager':'lazy'}" decoding="async" width="640" height="800"><span class="chapter-number">CHƯƠNG ${String(c.number).padStart(2,'0')}</span></div><div class="period-copy"><span class="period-subtitle">${esc(c.subtitle)}</span><h2>${esc(c.title)}</h2><span class="period-date">${esc(c.dateLabel)}</span><div class="history-progress"><span style="width:${p.total?p.done/p.total*100:0}%"></span></div><small>${available?`${p.done}/${p.total} hoạt động đã hoàn thành`:'Nội dung học đang phát triển'}</small><button data-action="period" data-id="${c.id}" class="history-primary">Khám phá <span aria-hidden="true">›</span></button></div></article>`;
    }).join('')+`</div><button class="history-arrow next" data-action="next" aria-label="4 chương tiếp theo">›</button></div><div class="timeline-controls"><button data-action="previous" aria-label="Chương trước">‹</button><span id="timeline-counter" aria-live="polite">1–4 / 12 chương</span><button data-action="next" aria-label="Chương sau">›</button></div><p class="history-disclaimer">Tranh chibi là minh họa giáo dục. Truyền thuyết không được coi là sự kiện đã xác minh.</p></main>`+footer();
    show('timeline','/timeline',opts);
    const track=root.querySelector('.timeline-track');
    track.addEventListener('click',e=>{
      if(e.target.closest('button'))return;
      const card=e.target.closest('[data-period]');
      if(card)period(card.dataset.period);
    });
    track.addEventListener('scroll',counter,{passive:true});
    track.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();track.scrollTo({left:e.key==='Home'?0:e.key==='End'?track.scrollWidth:track.scrollLeft+(e.key==='ArrowLeft'?-1:1)*track.clientWidth,behavior:motion()});}});
    requestAnimationFrame(counter);
  }
  function motion(){return matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth';}
  function counter(){
    const track=$('#s-timeline .timeline-track');if(!track)return;
    const cards=[...track.children],r=track.getBoundingClientRect();
    const visible=cards.filter(n=>{const b=n.getBoundingClientRect();return b.right>r.left+20&&b.left<r.right-20;});
    if(!visible.length)return;
    const start=cards.indexOf(visible[0])+1,end=cards.indexOf(visible.at(-1))+1;
    $('#timeline-counter').textContent=`${start}–${end} / 12 chương`;
    screens.timeline.querySelectorAll('[data-action=previous]').forEach(n=>n.disabled=track.scrollLeft<2);
    screens.timeline.querySelectorAll('[data-action=next]').forEach(n=>n.disabled=track.scrollLeft>=track.scrollWidth-track.clientWidth-2);
  }
  function period(id='founding',opts={}){
    if(id!=='culture'&&!data.chapters.some(c=>c.id===id))id='founding';
    const changed=id!==current;current=id;
    const c=data.chapters.find(c=>c.id===id)||{id:'culture',title:'Kho tàng văn hóa',subtitle:'Cổ tích, truyền thuyết và di sản',dateLabel:'Không xếp theo niên đại xác định',groups:[['folklore','Câu chuyện dân gian']],description:'Một không gian riêng cho những câu chuyện được lưu truyền qua nhiều thế hệ.',note:'Không suy diễn năm tháng cho nhân vật hoặc truyện kể dân gian.'};
    if(changed||!c.groups.some(([g])=>g===group)){group=c.groups[0][0];filter='all';}
    leaveMap();
    show('chapter',id==='culture'?'/culture':'/chapter/'+id,opts);
    const list=data.events.filter(e=>e.periodId===current&&e.groupId===group&&(filter==='all'||EVS[e.id]?.cat===filter));
    if(!list.some(e=>e.id===selected))selected=(list.find(e=>e.id==='laclong')||list[0])?.id;
    map=window.LivingMap.mount({
      root:screens.chapter,chapter:c,header:header('timeline',''),list,group,filter,selected,
      data,image,esc,status,progress:()=>progress(id),getXP:()=>Number(xp)||0,
      onFilter(value){filter=value;period(current,{skipRoute:true});screens.chapter.querySelector('select').focus();},
      onSelect(value){selected=value;}
    });
  }
  function legacyMap(cat,opts){
    if(selected&&EVS[selected]?.cat===cat)return period(current,opts);
    const p=cat==='myth'?(current==='culture'?'culture':'founding'):cat==='battle'?'resistance':'early-kings';
    period(p,opts);
  }
  function route(screen,cat,opts){
    if(screen==='catselect'||screen==='timeline'){timeline(opts);return true;}
    if(screen==='chapter'){period(cat,opts);return true;}
    if(screen==='map'){legacyMap(cat,opts);return true;}
    leaveMap();document.body.classList.remove('history-open');return false;
  }
  function onClick(e){
    const el=e.target.closest('[data-action]');if(!el||el.disabled)return;e.preventDefault();
    const action=el.dataset.action,id=el.dataset.id;
    if(map?.busy && e.currentTarget===screens.chapter)return;
    if(action==='home')go('landing','');
    if(action==='timeline')timeline();
    if(action==='period')period(id);
    if(action==='culture')period('culture');
    if(action==='journal')go('journal',curCat);
    if(action==='upgrade')go('pay','');
    if(action==='avatar')window.TemporalAvatar?.open();
    if(action==='previous'||action==='next')$('#s-timeline .timeline-track').scrollBy({left:(action==='next'?1:-1)*$('#s-timeline .timeline-track').clientWidth,behavior:motion()});
    if(action==='group'){
      group=id;period(current,{skipRoute:true});$('#tab-'+group)?.focus();
    }
    if(action==='event')map?.select(id);
    if(action==='video')return freeLeft<=0?go('pay',''):openEv('laclong');
    if(action==='start'){
      const ev=data.events.find(e=>e.id===selected);if(!ev||['locked','developing'].includes(status(ev)[0]))return;
      if(freeLeft<=0&&freeLeft!==99)return go('pay','');
      map?.enter(()=>{
        if(selected!==ev.id||['locked','developing'].includes(status(ev)[0]))return;
        if(freeLeft<=0&&freeLeft!==99)return go('pay','');
        if(ev.id==='laclong'&&window.AdventureEntry?.supports(ev.id))AdventureEntry.enter(ev.id);
        else openEv(ev.id);
      });
    }
  }
  Object.values(screens).forEach(root=>root.addEventListener('click',onClick));
  window.addEventListener('journey-progress-updated',()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>{if(screens.chapter.classList.contains('active'))map?.refresh();},100);});
  window.addEventListener('resize',()=>{if(screens.timeline.classList.contains('active'))counter();});
  window.HistoryTimeline={route,timeline,period,status,progress,data,get current(){return current;}};
})();
