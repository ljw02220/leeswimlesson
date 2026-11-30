document.addEventListener('DOMContentLoaded',async()=>{
 const preview=new URLSearchParams(location.search).get('preview')==='1'||document.body.dataset.notesPreview==='true';
 const $=id=>document.getElementById(id),db=window.swimDb?.client;let rows=[],id=null,uid='',busy=false,currentMember=null;
 const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function render(){const q=$('search').value.toLowerCase();$('list').innerHTML=rows.filter(n=>(n.title+' '+n.body).toLowerCase().includes(q)).map(n=>`<button class="note" data-id="${esc(n.id)}"><small>${esc(n.note_date)}${n.coach?' · 코치 수업내용':' · 내 메모'}</small><strong>${esc(n.title)}</strong><p>${esc(n.body.slice(0,180))}</p></button>`).join('')||'<p>노트가 없어요.</p>';}
 async function load(){
  if(preview){render();return;}
  const [notes,lessons]=await Promise.all([
   db.from('member_private_notes').select('*').eq('user_id',uid).order('note_date',{ascending:false}).order('updated_at',{ascending:false}),
   db.from('lessons').select('id,member_id,lesson_date,lesson_time,lesson_type,memo,status').eq('lesson_type','personal').eq('member_id',currentMember.id).not('memo','is',null).not('status','in','(cancelled,deleted)').order('lesson_date',{ascending:false}).limit(500)
  ]);
  if(notes.error)throw notes.error;if(lessons.error)throw lessons.error;
  const coach=(lessons.data||[]).filter(l=>{
   return l.lesson_type==='personal' && l.member_id===currentMember.id && Boolean(l.memo?.trim());
  }).map(l=>({id:'coach-'+l.id,note_date:l.lesson_date,title:`${String(l.lesson_time).slice(0,5)} 수업 정리`,body:l.memo,coach:true}));
  rows=[...(notes.data||[]),...coach].sort((a,b)=>b.note_date.localeCompare(a.note_date));render();
 }

 function open(n){id=n?.coach?null:n?.id||null;$('form').reset();$('date').value=n?.note_date||new Date().toLocaleDateString('sv-SE');$('title').value=n?.title||'';$('body').value=n?.body||'';$('delete').hidden=!id;$('message').textContent=n?.coach?'코치의 수업내용이에요. 메모를 덧붙여 저장하면 내 노트로 따로 보관됩니다.':'';$('dialog').showModal();}
 $('add').onclick=()=>open();$('search').oninput=render;$('list').onclick=e=>{const b=e.target.closest('[data-id]');if(b)open(rows.find(n=>n.id===b.dataset.id));};$('close').onclick=()=>{if(!busy)$('dialog').close();};
 async function save(remove){if(busy)return;if(remove&&!confirm('노트를 삭제할까요?'))return;busy=true;$('save').disabled=$('delete').disabled=true;try{const values={note_date:$('date').value,title:$('title').value.trim(),body:$('body').value.trim(),updated_at:new Date().toISOString()};if(!remove&&(!values.title||!values.body))throw Error('blank');if(preview){if(remove)rows=rows.filter(n=>n.id!==id);else if(id)rows=rows.map(n=>n.id===id?{...n,...values}:n);else rows.unshift({...values,id:'preview-'+Date.now()});$('dialog').close();render();return;}const query=remove?db.from('member_private_notes').delete().eq('id',id).eq('user_id',uid):id?db.from('member_private_notes').update(values).eq('id',id).eq('user_id',uid):db.from('member_private_notes').insert({...values,user_id:uid});const {error}=await query;if(error)throw error;$('dialog').close();await load();}catch(error){$('message').textContent=error.message==='blank'?'제목과 내용을 입력해주세요.':'저장하지 못했습니다. 연결과 수영노트 SQL 적용 여부를 확인해주세요.';}finally{busy=false;$('save').disabled=$('delete').disabled=false;}}
 $('form').onsubmit=e=>{e.preventDefault();save(false);};$('delete').onclick=()=>save(true);
 if(preview){rows=[{id:'coach-sample',coach:true,note_date:'2026-11-30',title:'19:00 수업 정리',body:'코치가 작성한 수업내용이 여기에 자동으로 표시돼요.\n오늘은 자유형 호흡과 스트림라인을 연습했습니다.'},{id:'sample-1',note_date:'2026-11-30',title:'자유형 호흡 연습',body:'오늘 배운 점\n고개를 너무 들지 않고 옆으로 돌리기.\n\n다음 연습 목표\n천천히 50m씩 호흡 자세에 집중하기.'},{id:'sample-2',note_date:'2026-11-27',title:'평영 발차기 정리',body:'발차기 후 몸을 길게 뻗고 잠깐 기다리기.'}];$('status').textContent='화면 미리보기 · 예시 노트입니다. 작성·수정·삭제는 서버에 저장되지 않아요.';$('content').hidden=false;render();return;}
 try{const {member,user}=await window.memberPortal.loadCurrentMember();const {data:admin,error:adminError}=await db.rpc('is_swim_admin');if(adminError)throw adminError;if(!window.memberPortal.hasPersonalLessons(member)&&admin!==true){$('status').textContent='정회원 전용 기능입니다.';return;}uid=user.id;currentMember=member;$('content').hidden=false;await load();$('status').textContent='';}catch(error){$('status').textContent='노트를 불러오지 못했습니다. 로그인과 수영노트 SQL 적용 여부를 확인해주세요.';}
});
