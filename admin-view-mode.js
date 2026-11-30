/* UI preview only: never changes membership or server permissions. */
document.addEventListener('DOMContentLoaded',async()=>{
 const client=window.swimDb?.client;if(!client)return;
 // Wait for restored authentication before asking the server about permissions.
 const {data:auth,error:authError}=await client.auth.getSession();
 if(authError||!auth.session)return;
 let result=await client.rpc('is_swim_admin');
 if(result.error)result=await client.rpc('is_swim_admin');
 if(result.error){
   const host=document.querySelector('.member-greeting, .home-management-areas');
   if(host){const hint=document.createElement('p');hint.className='admin-mode-error';hint.textContent='화면 모드 권한을 확인하지 못했습니다. 새로고침 후 다시 확인해주세요.';host.before(hint);}return;
 }
 if(result.data!==true)return;
 const entry=document.getElementById('memberAdminEntry');if(entry)entry.remove();
 const host=document.querySelector('.member-greeting, .home-management-areas');if(!host)return;
 const wrapper=document.createElement('div');wrapper.className='admin-view-modes';
 wrapper.innerHTML='<label>모드 <select aria-label="모드"><option value="associate">준회원</option><option value="full">정회원</option><option value="admin">관리자</option></select></label><small>회원등급은 바뀌지 않는 미리보기입니다.</small>';
 host.before(wrapper);const select=wrapper.querySelector('select');
 const onAdmin=document.body.classList.contains('unified-admin-home');
 let mode=onAdmin?'admin':sessionStorage.getItem('swimPreviewTier')||'full';select.value=mode;
 function apply(){
  if(onAdmin)return;
  const full=mode==='full';
  document.body.classList.toggle('preview-associate',!full);
  for(const id of ['personalLessonRemaining','paymentReportOpen','memberNotesEntry']){
   const element=document.getElementById(id);if(element&&element.hidden===full)element.hidden=!full;
  }
  const badge=document.getElementById('memberMembership');
  if(badge){const label=full?'정회원':'준회원';if(badge.textContent!==label)badge.textContent=label;if(badge.dataset.tier!==(full?'full':'associate'))badge.dataset.tier=full?'full':'associate';}
  const note=document.getElementById('memberNotesEntry');if(note&&note.getAttribute('href')!=='member-notes-preview.html')note.href='member-notes-preview.html';
 }
 select.addEventListener('change',()=>{
  mode=select.value;if(mode==='admin'){location.href='home.html';return;}
  sessionStorage.setItem('swimPreviewTier',mode);
  if(onAdmin){location.href='member-home.html';return;}apply();
 });
 apply();
 if(!onAdmin){const observer=new MutationObserver(apply);for(const id of ['personalLessonRemaining','paymentReportOpen','memberNotesEntry','memberMembership']){const el=document.getElementById(id);if(el)observer.observe(el,{attributes:true,childList:true});}}
});
