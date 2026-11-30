document.addEventListener('DOMContentLoaded',async()=>{
 const db=window.swimDb?.client;if(!db)return;
 const {data:{session}}=await db.auth.getSession();if(!session)return;
 const {data,error}=await db.from('swim_notices').select('id,title,body,kind,pinned,show_popup,updated_at').order('pinned',{ascending:false}).order('updated_at',{ascending:false}).limit(20);
 if(error)return;
 const rows=data||[];
 const notices=rows.filter(n=>n.kind==='notice');
 if(notices.length){
  const anchor=document.querySelector('.home-compact-actions, .home-management-areas');
  const strip=document.createElement('a');strip.className='notice-inline';strip.href='notices.html?kind=notice';
  strip.textContent=`📢 ${notices[0].title}${notices.length>1?` 외 ${notices.length-1}건`:''}`;
  anchor?.after(strip);
 }
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let dialog;function open(n){if(!dialog){dialog=document.createElement('dialog');dialog.className='notice-home-dialog';document.body.appendChild(dialog);}dialog.innerHTML=`<h2>${esc(n.title)}</h2><p class="notice-home-body">${esc(n.body)}</p><button type="button">확인</button>`;dialog.querySelector('button').onclick=()=>dialog.close();dialog.onclose=()=>localStorage.setItem(`noticeSeen:${session.user.id}:${n.id}`,n.updated_at);dialog.showModal();}

 const pending=rows.find(n=>n.show_popup&&localStorage.getItem(`noticeSeen:${session.user.id}:${n.id}`)!==n.updated_at);if(pending&&!document.querySelector('dialog[open]'))open(pending);
});
