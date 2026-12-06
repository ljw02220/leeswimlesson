(() => {
  const extensions = {
    'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
    'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  };
  const validId = (id) => /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id);
  const bucket = () => window.swimDb.client.storage.from('personal-lesson-media');

  async function render(container, lessonId, editable = false) {
    container.replaceChildren();
    if (!validId(lessonId)) return;
    try {
      const { data, error } = await bucket().list(lessonId, { limit: 100 });
      if (error) throw error;
      const files = (data || []).filter((file) => file.id);
      if (!files.length) return;
      const signed = await bucket().createSignedUrls(
        files.map((file) => `${lessonId}/${file.name}`), 900
      );
      if (signed.error) throw signed.error;
      for (const file of signed.data || []) {
        if (!file.signedUrl) continue;
        const isVideo = /\.(mp4|webm|mov)$/i.test(file.path);
        const preview = document.createElement(isVideo ? 'video' : 'img');
        preview.style.maxWidth = '100%';
        preview.src = file.signedUrl;
        if (isVideo) {
          preview.controls = true;
          preview.playsInline = true;
          preview.preload = 'metadata';
        } else {
          preview.alt = '수업 사진';
          preview.loading = 'lazy';
        }
        const item = document.createElement('div');
        item.append(preview);
        if (editable) {
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.textContent = '첨부 삭제';
          remove.onclick = async () => {
            if (!confirm('이 첨부 파일을 삭제할까요?')) return;
            remove.disabled = true;
            const { error: failure } = await bucket().remove([file.path]);
            if (failure) {
              alert('첨부 파일을 삭제하지 못했습니다.');
              remove.disabled = false;
            } else item.remove();
          };
          item.append(remove);
        }
        container.append(item);
      }
    } catch {
      container.textContent = editable ? '첨부를 불러오지 못했습니다. 수업 첨부 SQL이 적용됐는지 확인해주세요.' : '첨부를 불러오지 못했습니다.';
    }
  }

  async function setupEditor(form, lesson) {
    const editor = form.querySelector('[data-media-editor]');
    if (!editor) return;
    const recipient = editor.querySelector('select');
    const fileInput = editor.querySelector('input');
    const upload = editor.querySelector('button');
    const message = editor.querySelector('[role=status]');
    const previews = editor.querySelector('[data-media-preview]');
    const previous = recipient.value;
    const { data, error } = await window.swimDb.client.from('lessons')
      .select('id, members!lessons_member_id_fkey(name)')
      .eq('lesson_type', 'personal').eq('lesson_date', lesson.lesson_date)
      .eq('lesson_time', lesson.lesson_time).not('member_id', 'is', null)
      .not('status', 'in', '(cancelled,deleted)');
    recipient.replaceChildren(new Option('첨부 받을 회원 선택', ''));
    for (const row of data || []) recipient.add(new Option(row.members?.name || '회원', row.id));
    if (data?.some((row) => row.id === previous)) recipient.value = previous;
    else if (data?.length === 1) recipient.value = data[0].id;
    message.textContent = error ? '첨부 받을 회원을 불러오지 못했습니다.'
      : data?.length ? '' : '수업 내용을 먼저 저장하면 첨부할 수 있어요.';
    recipient.onchange = () => {
      upload.disabled = !recipient.value;
      void render(previews, recipient.value, true);
    };
    recipient.onchange();
    upload.onclick = async () => {
      const lessonId = recipient.value;
      const file = fileInput.files[0];
      if (!lessonId || !file) {
        message.textContent = '첨부할 사진이나 영상을 선택해주세요.';
        return;
      }
      if (!extensions[file.type] || file.size > 50 * 1024 * 1024) {
        message.textContent = '지원하는 사진 또는 영상 파일을 50MB 이하로 선택해주세요.';
        return;
      }
      upload.disabled = recipient.disabled = true;
      message.textContent = '업로드 중입니다.';
      try {
        const path = `${lessonId}/${crypto.randomUUID()}.${extensions[file.type]}`;
        const { error: failure } = await bucket().upload(path, file, { contentType: file.type });
        if (failure) throw failure;
        fileInput.value = '';
        message.textContent = '첨부했습니다.';
        await render(previews, lessonId, true);
      } catch {
        message.textContent = '첨부하지 못했습니다. 연결과 수업 첨부 SQL을 확인해주세요.';
      } finally {
        upload.disabled = recipient.disabled = false;
      }
    };
  }

  window.lessonMedia = {
    setupEditor,
    render,
    editor: `<fieldset data-media-editor>
      <legend>사진 · 영상</legend>
      <select aria-label="첨부 받을 회원"></select>
      <input type="file" aria-label="사진 또는 영상 선택" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime">
      <button type="button" disabled>첨부 올리기</button>
      <p role="status"></p>
      <div data-media-preview></div>
    </fieldset>`,
  };
})();
