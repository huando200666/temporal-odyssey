/* Preference storage is isolated by account; no profile or XP fields rewritten. */
(() => {
  const base=new URL('./living-traveler.js?v=3.1',document.currentScript.src);
  const d=document.createElement('dialog');d.className='traveler-dialog';d.id='traveler-dialog';d.dataset.keepArt='true';document.body.append(d);
  let controller,choice;
  const key=()=> 'temporal.traveler.v1.'+(window.temporalGuest?.isActive()?'guest':encodeURIComponent(getCurrentUsername()||'visitor'));
  function read(){
    try{
      const profile=getUserProfile(getCurrentUsername());
      const remote=profile.traveler || (profile.journal||[]).find(j=>j.type==='avatar');
      const stored=JSON.parse(localStorage.getItem(key())||'null');
      const pref=remote?.details?JSON.parse(remote.details):remote;
      if(pref&&['male','female'].includes(pref.gender)&&(!stored?.updatedAt||String(pref.updatedAt||'')>stored.updatedAt))return pref;
      return stored;
    }catch{return null;}
  }
  function label(){const p=read();return p?.name||'Người du hành';}
  function close(){controller?.abort();if(d.open)d.close();}
  async function showModel(){
    controller?.abort();controller=new AbortController();const signal=controller.signal;
    d.querySelector('.traveler-preview').innerHTML='<canvas aria-label="Nhân vật 3D, kéo để xoay"></canvas>';
    d.querySelector('.traveler-load').textContent='Đang tải nhân vật 3D…';
    try{const module=await import(base);const actor=await module.preview(d.querySelector('canvas'),choice,signal);if(!signal.aborted)d.querySelector('.traveler-load').textContent='Kéo để xoay · '+actor.stats.triangles.toLocaleString('vi')+' tam giác · 17 xương';}
    catch(e){
      if(signal.aborted)return;
      const portrait=new Image();
      portrait.src=new URL('../assets/images/journey/'+choice+'.webp?v=3.1',base);
      portrait.alt=choice==='female'?'Nữ sinh UNETI':'Nam sinh UNETI';
      portrait.style.cssText='width:100%;height:100%;object-fit:contain';
      d.querySelector('.traveler-preview').replaceChildren(portrait);
      d.querySelector('.traveler-load').textContent='Bản xem trước tĩnh · Máy chưa mở được WebGL2.';
    }
  }
  function open(){
    const p=read();choice=p?.gender||'male';
    d.innerHTML=`<button class="traveler-close" aria-label="Đóng">×</button><span class="traveler-kicker">NGƯỜI DU HÀNH THỜI GIAN</span><h2>Em sẽ cùng ai khám phá?</h2><p>Một người bạn hiện đại trong hành trình lịch sử.</p><div class="traveler-preview"></div><small class="traveler-load" role="status"></small><div class="traveler-genders"><button data-gender="male" aria-pressed="${choice==='male'}">Nam</button><button data-gender="female" aria-pressed="${choice==='female'}">Nữ</button></div><label>Tên người du hành<input id="traveler-name" maxlength="24" autocomplete="off" placeholder="Tên của em"></label><button class="traveler-confirm">Lưu người du hành</button><p class="traveler-note">${window.temporalGuest?.isActive()?'Khách: lưu riêng trên trình duyệt này.':'Lưu lựa chọn vào nhật ký tài khoản. Không thay đổi XP hoặc tiến độ học.'}</p>`;
    d.querySelector('input').value=p?.name||'';
    d.querySelector('.traveler-close').onclick=close;
    d.querySelectorAll('[data-gender]').forEach(b=>b.onclick=()=>{choice=b.dataset.gender;d.querySelectorAll('[data-gender]').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));showModel();});
    d.querySelector('.traveler-confirm').onclick=async()=>{
      const name=d.querySelector('input').value.trim().slice(0,24)||'Người du hành';
      const pref={gender:choice,name,version:1,updatedAt:new Date().toISOString()};
      const button=d.querySelector('.traveler-confirm');button.disabled=true;
      try{
        if(!window.temporalGuest?.isActive()){
          const token=sessionStorage.getItem('to_token')||localStorage.getItem('token');
          const r=await fetch('/api/journal',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({entry_type:'avatar',title:'Người du hành',details:JSON.stringify(pref),category:'profile',event_id:'profile:traveler',xp_delta:0})});
          if(!r.ok||!(r.headers.get('content-type')||'').includes('json'))throw Error('Chưa đồng bộ được tài khoản. Hãy kiểm tra kết nối rồi thử lại.');
          getUserProfile(getCurrentUsername()).traveler=pref;
        }
        localStorage.setItem(key(),JSON.stringify(pref));close();document.querySelectorAll('.history-avatar').forEach(n=>n.textContent=name);toast('Đã lưu người du hành.');
      }
      catch(error){d.querySelector('.traveler-note').textContent=error.message||'Chưa lưu được. Hãy kiểm tra kết nối và bộ nhớ trình duyệt.';}
      finally{button.disabled=false;}
    };
    if(!d.open)d.showModal();showModel();
  }
  d.addEventListener('cancel',()=>controller?.abort());d.addEventListener('close',()=>controller?.abort());
  window.TemporalAvatar={read,open,close,label};
})();
