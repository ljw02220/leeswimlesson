/* Shared reply rendering for the member calendar and lesson history. */
window.lessonThreads = (() => {
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
  const reactions={like:'👍',heart:'❤️',clap:'👏',tired:'😵‍💫',laugh:'😂',touched:'🥹',smile:'😀',grin:'😆',swim:'🏊🏼',swim_woman:'🏊🏻‍♀️',swim_man:'🏊🏻‍♂️',gold:'🥇',silver:'🥈',bronze:'🥉',trophy:'🏆',medal:'🏅'};
  function render(comments, lessonId) {
    setTimeout(()=>refreshReactions(),0);
    const one = (comment, reply = false) => `<article class="lesson-comment${comment.is_mine ? ' mine' : ''}${reply ? ' lesson-reply' : ''}">
      <div><span><strong>${comment.is_deleted ? '삭제된 댓글' : escape(comment.author_name)}</strong><time>${new Date(comment.created_at).toLocaleString('ko-KR', {month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}</time></span>
      ${comment.is_mine && !comment.is_deleted ? `<button type="button" class="lesson-comment-delete" data-comment-delete="${escape(comment.id)}" data-lesson-id="${escape(lessonId)}">삭제</button>` : ''}</div>
      <p>${comment.is_deleted ? '삭제된 댓글입니다.' : escape(comment.body)}</p>
      ${!comment.is_deleted?`<div class="comment-reactions">${Object.entries(reactions).slice(0,3).map(([key,label])=>`<button type="button" aria-label="${label} 반응" data-comment-reaction="${key}" data-reaction-comment="${escape(comment.id)}" aria-pressed="false">${label}<span data-reaction-count></span></button>`).join('')}<button type="button" data-more-reactions="${escape(comment.id)}" aria-label="다른 반응 선택">＋</button></div>`:''}
      ${!reply && !comment.is_deleted ? `<button type="button" class="lesson-reply-button" data-reply-to="${escape(comment.id)}" data-reply-author="${escape(comment.author_name)}">답글</button>` : ''}
    </article>`;
    const roots = comments.filter((c) => !c.parent_comment_id);
    return roots.map((root) => `<div class="lesson-comment-thread">${one(root)}${comments.filter((c) => c.parent_comment_id === root.id).map((c) => one(c, true)).join('')}</div>`).join('') || '<p class="lesson-comments-empty">아직 댓글이 없습니다.</p>';
  }
  async function refreshReactions(){
    const buttons=[...document.querySelectorAll('[data-comment-reaction]')];
    if(!buttons.length||!window.swimDb?.client)return;
    const ids=[...new Set(buttons.map(b=>b.dataset.reactionComment))];
    const {data,error}=await window.swimDb.client.rpc('get_lesson_comment_reactions',{p_comment_ids:ids});
    if(error)return;
    buttons.forEach(button=>{const row=(data||[]).find(r=>r.comment_id===button.dataset.reactionComment&&r.reaction===button.dataset.commentReaction);button.setAttribute('aria-pressed',String(Boolean(row?.is_mine)));button.querySelector('[data-reaction-count]').textContent=row?.total?` ${row.total}`:'';});
  }
  let picker;
  let pickerTrigger;
  function closePicker(){ if(picker?.open)picker.close(); }
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-more-reactions]');if(!trigger)return;
    if(!picker){
      picker=document.createElement('dialog');picker.className='comment-reaction-picker';
      picker.setAttribute('aria-label','댓글 반응 선택');document.body.appendChild(picker);
      picker.addEventListener('click',event=>{if(event.target===picker||event.target.closest('[data-close-reactions]'))closePicker();});
      picker.addEventListener('close',()=>pickerTrigger?.focus());
    }
    pickerTrigger=trigger;
    picker.innerHTML=`<div class="reaction-picker-heading"><strong>반응 선택</strong><button type="button" data-close-reactions aria-label="닫기">×</button></div><div class="comment-reactions">${Object.entries(reactions).slice(3).map(([key,label])=>`<button type="button" aria-label="${label} 반응" data-comment-reaction="${key}" data-reaction-comment="${escape(trigger.dataset.moreReactions)}" aria-pressed="false">${label}<span data-reaction-count></span></button>`).join('')}</div>`;
    picker.showModal();refreshReactions();
  });
  document.addEventListener('click',async event=>{
    const button=event.target.closest('[data-comment-reaction]');if(!button||button.disabled)return;
    const buttons=document.querySelectorAll(`[data-reaction-comment="${button.dataset.reactionComment}"]`);buttons.forEach(b=>b.disabled=true);
    try{const {error}=await window.swimDb.client.rpc('set_lesson_comment_reaction',{p_comment_id:button.dataset.reactionComment,p_reaction:button.dataset.commentReaction});if(error)throw error;await refreshReactions();closePicker();}
    catch(error){alert('반응을 저장하지 못했습니다. 수업 댓글 SQL 적용 여부와 연결을 확인해주세요.');}
    finally{buttons.forEach(b=>b.disabled=false);}
  });
  function clear(form) {
    delete form.dataset.replyParent;
    form.querySelector('.lesson-reply-context')?.remove();
    const input = form.elements.comment;
    if (input) input.placeholder = '수업에 대한 댓글을 남겨주세요.';
  }
  document.addEventListener('click', (event) => {
    const cancel = event.target.closest('[data-reply-cancel]');
    if (cancel) { clear(cancel.closest('form')); return; }
    const button = event.target.closest('[data-reply-to]');
    if (!button) return;
    const form = button.closest('[data-lesson-comments]')?.querySelector('[data-lesson-comment-form]');
    if (!form) return;
    clear(form);
    form.dataset.replyParent = button.dataset.replyTo;
    const context = document.createElement('div');
    context.className = 'lesson-reply-context';
    context.innerHTML = `<span>${escape(button.dataset.replyAuthor)}님에게 답글</span><button type="button" data-reply-cancel>취소</button>`;
    form.prepend(context);
    form.elements.comment.placeholder = '답글을 남겨주세요.';
    form.elements.comment.focus();
  });
  return {render, clear};
})();
