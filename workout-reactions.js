window.workoutReactions=(()=>{
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
  const reactions={like:'👍',heart:'❤️',clap:'👏',tired:'😵‍💫',laugh:'😂',touched:'🥹',smile:'😀',grin:'😆',swim:'🏊🏼',swim_woman:'🏊🏻‍♀️',swim_man:'🏊🏻‍♂️',gold:'🥇',silver:'🥈',bronze:'🥉',trophy:'🏆',medal:'🏅'};
  function render(date){
    setTimeout(()=>refreshReactions(),0);
    return `<div class="comment-reactions workout-reactions" aria-label="운동량 반응">${Object.entries(reactions).slice(0,3).map(([key,label])=>`<button type="button" aria-label="${label} 반응" data-workout-reaction="${key}" data-reaction-workout="${escape(date)}" aria-pressed="false">${label}<span data-reaction-count></span></button>`).join('')}<button type="button" data-more-workout-reactions="${escape(date)}" aria-label="다른 반응 선택">＋</button></div>`;
  }
  async function refreshReactions(){
    const buttons=[...document.querySelectorAll('[data-workout-reaction]')];
    if(!buttons.length||!window.swimDb?.client)return;
    const ids=[...new Set(buttons.map(b=>b.dataset.reactionWorkout))];
    const {data,error}=await window.swimDb.client.rpc('get_workout_reactions',{p_dates:ids});
    if(error)return;
    buttons.forEach(button=>{const row=(data||[]).find(r=>r.workout_date===button.dataset.reactionWorkout&&r.reaction===button.dataset.workoutReaction);button.setAttribute('aria-pressed',String(Boolean(row?.is_mine)));button.querySelector('[data-reaction-count]').textContent=row?.total?` ${row.total}`:'';});
  }
  let picker;
  let pickerTrigger;
  function closePicker(){ if(picker?.open)picker.close(); }
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-more-workout-reactions]');if(!trigger)return;
    if(!picker){
      picker=document.createElement('dialog');picker.className='comment-reaction-picker';
      picker.setAttribute('aria-label','댓글 반응 선택');document.body.appendChild(picker);
      picker.addEventListener('click',event=>{if(event.target===picker||event.target.closest('[data-close-reactions]'))closePicker();});
      picker.addEventListener('close',()=>pickerTrigger?.focus());
    }
    pickerTrigger=trigger;
    picker.innerHTML=`<div class="reaction-picker-heading"><strong>반응 선택</strong><button type="button" data-close-reactions aria-label="닫기">×</button></div><div class="comment-reactions">${Object.entries(reactions).slice(3).map(([key,label])=>`<button type="button" aria-label="${label} 반응" data-workout-reaction="${key}" data-reaction-workout="${escape(trigger.dataset.moreWorkoutReactions)}" aria-pressed="false">${label}<span data-reaction-count></span></button>`).join('')}</div>`;
    picker.showModal();refreshReactions();
  });
  document.addEventListener('click',async event=>{
    const button=event.target.closest('[data-workout-reaction]');if(!button||button.disabled)return;
    const buttons=document.querySelectorAll(`[data-reaction-workout="${button.dataset.reactionWorkout}"]`);buttons.forEach(b=>b.disabled=true);
    try{const {error}=await window.swimDb.client.rpc('set_workout_reaction',{p_date:button.dataset.reactionWorkout,p_reaction:button.dataset.workoutReaction});if(error)throw error;await refreshReactions();closePicker();}
    catch(error){alert('반응을 저장하지 못했습니다. 기본 DB 스키마 SQL 적용 여부와 연결을 확인해주세요.');}
    finally{buttons.forEach(b=>b.disabled=false);}
  });
return {render};
})();
