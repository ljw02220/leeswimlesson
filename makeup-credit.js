document.addEventListener('DOMContentLoaded', async () => {
  const client = window.swimDb?.client;
  const homeDialog = document.getElementById('home-makeup-balances');
  if (homeDialog) {
    const openHomeDialog = () => {
      if (!homeDialog.open) homeDialog.showModal();
      if (client) void loadAdminCredits();
      else document.getElementById('makeup-credit-balances').textContent = 'Supabase 연결을 확인해주세요.';
    };
    document.querySelectorAll('[data-open-makeup-balances]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        openHomeDialog();
      });
    });
    if (new URLSearchParams(location.search).get('makeup') === 'open') {
      queueMicrotask(openHomeDialog);
    }
  }
  if (!client) return;

  const memberSummary = document.getElementById('makeupCreditSummary');
  const memberModal = document.getElementById('makeupCreditModal');
  const adminList = document.getElementById('makeup-credit-admin-list');
  const adminForm = document.getElementById('makeup-credit-admin-form');
  let currentMember = null;
  let adminMembers = [];

  const statusText = {
    pending: '확인 중',
    approved: '승인',
    rejected: '반려',
    cancelled: '취소',
  };

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>'"]/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
    })[character]);
  }

  function formatDate(value) {
    return value ? value.replaceAll('-', '.') : '날짜 미상';
  }

  async function loadMemberCredits() {
    if (!currentMember || !memberSummary) return;

    const [creditResult, usageResult] = await Promise.all([
      client.from('makeup_credits').select('*')
        .eq('member_id', currentMember.id)
        .order('requested_at', { ascending: false }),
      client.from('makeup_credit_usages').select('*')
        .eq('member_id', currentMember.id)
        .order('used_at', { ascending: false }),
    ]);

    const { data, error } = creditResult;

    if (error) {
      memberSummary.innerHTML = '<p class="member-empty">보강 횟수 기능을 준비 중입니다.</p>';
      return;
    }

    const credits = data || [];
    const usages = usageResult.error ? [] : usageResult.data || [];
    const available = credits
      .filter((item) => item.status === 'approved')
      .reduce((sum, item) => sum + Number(item.remaining_quantity || 0), 0);
    const pending = credits
      .filter((item) => item.status === 'pending')
      .reduce((sum, item) => sum + Number(item.quantity || 0), 0);

    memberSummary.innerHTML = `
      <div class="makeup-credit-counts">
        <span>사용 가능 <strong>${available}회</strong></span>
        <span>확인 중 <strong>${pending}회</strong></span>
      </div>
      <div class="makeup-credit-history">
        ${credits.slice(0, 3).map((item) => `
          <div>
            <span>${formatDate(item.missed_date)} · ${item.status === 'approved' ? `남음 ${item.remaining_quantity}/${item.quantity}회` : `${item.quantity}회`}</span>
            <em class="${item.status}">${statusText[item.status]}</em>
            ${item.status === 'pending' ? `<button type="button" data-credit-cancel="${item.id}">취소</button>` : ''}
          </div>
        `).join('') || '<p class="member-empty">등록된 보강 내역이 없습니다.</p>'}
        ${usages.slice(0, 3).map((item) => `
          <div>
            <span>${item.usage_type === 'payment_discount' ? '다음 결제 차감' : '보강 수업 사용'} · ${item.quantity}회</span>
            <em class="used">사용 완료</em>
          </div>
        `).join('')}
      </div>`;
  }

  function openMemberModal() {
    memberModal?.classList.add('open');
    memberModal?.setAttribute('aria-hidden', 'false');
  }

  function closeMemberModal() {
    memberModal?.classList.remove('open');
    memberModal?.setAttribute('aria-hidden', 'true');
  }

  document.getElementById('makeupCreditOpen')?.addEventListener('click', openMemberModal);
  document.getElementById('makeupCreditClose')?.addEventListener('click', closeMemberModal);
  memberModal?.addEventListener('click', (event) => {
    if (event.target === memberModal) closeMemberModal();
  });

  document.getElementById('makeupCreditForm')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    const quantity = Number(form.elements.quantity.value);
    button.disabled = true;

    const { error } = await client.from('makeup_credits').insert({
      member_id: currentMember.id,
      missed_date: form.elements.missed_date.value || null,
      quantity,
      remaining_quantity: quantity,
      reason: form.elements.reason.value.trim() || null,
    });

    button.disabled = false;
    if (error) {
      alert(`보강 확인 요청을 저장하지 못했습니다. ${error.message}`);
      return;
    }

    form.reset();
    closeMemberModal();
    await loadMemberCredits();
  });

  memberSummary?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-credit-cancel]');
    if (!button || !confirm('보강 확인 요청을 취소할까요?')) return;
    button.disabled = true;
    const { error } = await client.rpc('cancel_makeup_credit', {
      p_credit_id: button.dataset.creditCancel,
    });
    if (error) alert(error.message);
    await loadMemberCredits();
  });

  async function loadAdminCredits() {
    if (!adminList && !homeDialog) return;
    const balances = document.getElementById('makeup-credit-balances');
    if (balances) balances.textContent = '남은 보강을 불러오는 중입니다.';
    const [{ data: credits, error }, { data: members, error: memberError }, usageResult] = await Promise.all([
      client.from('makeup_credits').select('*').order('requested_at', { ascending: false }),
      client.from('members').select('id, name'),
      homeDialog ? null : client.from('makeup_credit_usages').select('*').order('used_at', { ascending: false }),
    ]);
    if (error || memberError) {
      if (balances) balances.textContent = '남은 보강을 불러오지 못했습니다.';
      if (adminList) adminList.innerHTML = '<p class="today-empty">보강 권리 SQL을 먼저 실행해주세요.</p>';
      return;
    }
    adminMembers = members || [];
    const names = new Map(adminMembers.map((member) => [member.id, member.name]));
    if (homeDialog) {
      const rows = new Map();
      for (const credit of [...(credits || [])].reverse()) {
        if (credit.status !== 'approved' || !(credit.remaining_quantity > 0)) continue;
        const row = rows.get(credit.member_id) || {
          memberId: credit.member_id,
          name: names.get(credit.member_id) || '회원',
          creditId: credit.id,
          total: 0,
        };
        row.total += Number(credit.remaining_quantity);
        rows.set(credit.member_id, row);
      }
      balances.innerHTML = [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko'))
        .map(({ name, total, creditId, memberId }) => `
          <article class="makeup-admin-item">
            <strong>${escapeHTML(name)} · 남은 보강 ${total}회</strong>
            <div class="makeup-credit-use-actions">
              <button type="button" data-schedule-makeup="${escapeHTML(memberId)}">보강 예정 추가</button>
              <button type="button" data-home-credit="${escapeHTML(creditId)}" data-usage-type="lesson">보강 사용</button>
              <button type="button" data-home-credit="${escapeHTML(creditId)}" data-usage-type="payment_discount">결제 차감</button>
            </div>
          </article>`).join('') || '<p class="today-empty">남은 보강이 있는 회원이 없습니다.</p>';
      return;
    }
    if (balances) {
      const totals = new Map();
      for (const credit of credits || []) {
        const remaining = Number(credit.remaining_quantity);
        if (credit.status !== 'approved' || !(remaining > 0)) continue;
        totals.set(credit.member_id, (totals.get(credit.member_id) || 0) + remaining);
      }
      const rows = [...totals].map(([id, total]) => [names.get(id) || '회원', total]);
      rows.sort(([a], [b]) => a.localeCompare(b, 'ko'));
      balances.innerHTML = rows.length
        ? `<ul>${rows.map(([name, total]) => `<li>${escapeHTML(name)} · ${total}회</li>`).join('')}</ul>`
        : '<p class="today-empty">남은 보강이 있는 회원이 없습니다.</p>';
    }
    const memberSelect = adminForm?.elements.member_id;
    if (memberSelect) {
      const selectedValue = memberSelect.value;
      memberSelect.innerHTML = `
        <option value="">회원 선택</option>
        ${adminMembers
          .sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko'))
          .map((member) => `<option value="${member.id}">${escapeHTML(member.name)}</option>`)
          .join('')}`;
      memberSelect.value = selectedValue;
    }
    adminList.innerHTML = (credits || []).map((item) => `
      <article class="makeup-admin-item">
        <div>
          <strong>${escapeHTML(names.get(item.member_id) || '회원')} · ${item.status === 'approved' ? `남음 ${item.remaining_quantity}/${item.quantity}회` : `${item.quantity}회`}</strong>
          <span>${formatDate(item.missed_date)}${item.reason ? ` · ${escapeHTML(item.reason)}` : ''}</span>
        </div>
        <div class="makeup-admin-actions">
          ${item.status === 'pending' ? `
            <button type="button" data-credit-review="approved" data-credit-id="${item.id}">승인</button>
            <button type="button" class="danger" data-credit-review="rejected" data-credit-id="${item.id}">반려</button>
          ` : `
            <em>${statusText[item.status]}</em>
            ${item.status === 'approved' ? `<button type="button" class="danger" data-credit-cancel-admin="${item.id}">승인 취소</button>` : ''}
          `}
        </div>
        ${item.status === 'approved' && item.remaining_quantity > 0 ? `
          <div class="makeup-credit-use-actions">
            <input type="number" min="1" max="${item.remaining_quantity}" value="${item.remaining_quantity}" aria-label="처리 횟수" />
            <button type="button" data-credit-use="lesson" data-credit-id="${item.id}">보강 사용</button>
            <button type="button" data-credit-use="payment_discount" data-credit-id="${item.id}">결제 차감</button>
          </div>
        ` : ''}
      </article>
    `).join('') || '<p class="today-empty">보강 확인 요청이 없습니다.</p>';

    if (!usageResult.error && usageResult.data?.length) {
      adminList.insertAdjacentHTML('beforeend', `
        <div class="makeup-credit-usage-list">
          <strong>최근 사용 내역</strong>
          ${usageResult.data.slice(0, 10).map((usage) => `
            <div>
              <span>${escapeHTML(names.get(usage.member_id) || '회원')} · ${usage.usage_type === 'payment_discount' ? '결제 차감' : '보강 사용'} ${usage.quantity}회</span>
              <button type="button" data-credit-usage-undo="${usage.id}">되돌리기</button>
            </div>
          `).join('')}
        </div>`);
    }
  }

  let homeCreditBusy = false;
  homeDialog?.addEventListener('click', async (event) => {
    const schedule = event.target.closest('[data-schedule-makeup]');
    if (schedule && !homeCreditBusy) {
      homeDialog.close();
      window.dispatchEvent(new CustomEvent('swim-schedule-makeup', {
        detail: { memberId: schedule.dataset.scheduleMakeup },
      }));
      return;
    }
    const button = event.target.closest('[data-home-credit]');
    if (!button || homeCreditBusy) return;
    if (!confirm(`보강 1회를 '${button.textContent}'으로 처리할까요?`)) return;
    homeCreditBusy = true;
    button.disabled = true;
    try {
      const { error } = await client.rpc('use_makeup_credit', {
        p_credit_id: button.dataset.homeCredit,
        p_quantity: 1,
        p_usage_type: button.dataset.usageType,
      });
      if (error) throw error;
      await loadAdminCredits();
    } catch (error) {
      alert(`보강 횟수를 처리하지 못했습니다. ${error.message}`);
    } finally {
      homeCreditBusy = false;
      button.disabled = false;
    }
  });

  adminList?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-credit-review]');
    const cancelButton = event.target.closest('[data-credit-cancel-admin]');
    const useButton = event.target.closest('[data-credit-use]');
    const undoButton = event.target.closest('[data-credit-usage-undo]');
    if (!button && !cancelButton && !useButton && !undoButton) return;

    if (useButton) {
      const input = useButton.closest('.makeup-credit-use-actions')?.querySelector('input');
      const quantity = Number(input?.value || 0);
      const label = useButton.dataset.creditUse === 'payment_discount' ? '다음 결제 차감' : '보강 수업 사용';
      if (!quantity || !confirm(`${quantity}회를 ${label}으로 처리할까요?`)) return;
      useButton.disabled = true;
      const { error } = await client.rpc('use_makeup_credit', {
        p_credit_id: useButton.dataset.creditId,
        p_quantity: quantity,
        p_usage_type: useButton.dataset.creditUse,
      });
      if (error) alert(`보강 횟수를 처리하지 못했습니다. ${error.message}`);
      await loadAdminCredits();
      return;
    }

    if (undoButton) {
      if (!confirm('이 사용 내역을 되돌릴까요?')) return;
      undoButton.disabled = true;
      const { error } = await client.rpc('undo_makeup_credit_usage', {
        p_usage_id: undoButton.dataset.creditUsageUndo,
      });
      if (error) alert(`사용 내역을 되돌리지 못했습니다. ${error.message}`);
      await loadAdminCredits();
      return;
    }

    if (cancelButton) {
      if (!confirm('승인한 보강 횟수를 취소할까요?')) return;
      cancelButton.disabled = true;
      const { error } = await client.rpc('cancel_makeup_credit', {
        p_credit_id: cancelButton.dataset.creditCancelAdmin,
      });
      if (error) alert(`보강 승인을 취소하지 못했습니다. ${error.message}`);
      await loadAdminCredits();
      return;
    }

    button.disabled = true;
    const { error } = await client.rpc('review_makeup_credit', {
      p_credit_id: button.dataset.creditId,
      p_decision: button.dataset.creditReview,
    });
    if (error) alert(`보강 확인 요청을 처리하지 못했습니다. ${error.message}`);
    await loadAdminCredits();
  });

  adminForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    const quantity = Number(form.elements.quantity.value);
    const memberId = form.elements.member_id.value;
    if (!memberId || !quantity) return;

    button.disabled = true;
    const now = new Date().toISOString();
    const { error } = await client.from('makeup_credits').insert({
      member_id: memberId,
      missed_date: form.elements.missed_date.value || null,
      quantity,
      remaining_quantity: quantity,
      reason: form.elements.reason.value.trim() || '관리자 직접 추가',
      status: 'approved',
      requested_by: 'admin',
      reviewed_at: now,
      updated_at: now,
    });
    button.disabled = false;

    if (error) {
      alert(`보강 횟수를 추가하지 못했습니다. ${error.message}`);
      return;
    }

    form.reset();
    form.elements.quantity.value = '1';
    await loadAdminCredits();
  });

  document.getElementById('makeupManageButton')?.addEventListener('click', loadAdminCredits);
  if (document.getElementById('makeup-manage-modal')?.classList.contains('open')) {
    void loadAdminCredits();
  }

  if (memberSummary) {
    try {
      ({ member: currentMember } = await window.memberPortal.loadCurrentMember());
      await loadMemberCredits();
    } catch (error) {
      memberSummary.innerHTML = '<p class="member-empty">보강 횟수를 불러오지 못했습니다.</p>';
    }
  }
});
