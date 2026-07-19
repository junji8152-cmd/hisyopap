function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleString('ja-JP');
}

async function fetchJSON(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'エラーが発生しました');
  }
  return res.json();
}

async function refreshDashboard() {
  const [notes, tasks, reflections] = await Promise.all([
    fetchJSON('/api/notes'),
    fetchJSON('/api/tasks'),
    fetchJSON('/api/reflections'),
  ]);
  document.getElementById('stat-notes').textContent = notes.length;
  document.getElementById('stat-tasks').textContent = tasks.length;
  document.getElementById('stat-pending').textContent = tasks.filter((t) => !t.done).length;
  renderNotes(notes);
  renderTasks(tasks);
  renderReflections(reflections);
}

function renderReflections(reflections) {
  const latest = document.getElementById('latest-reflection');
  if (reflections.length === 0) {
    latest.textContent = 'まだ振り返りが記録されていません';
  } else {
    const r = reflections[0];
    latest.innerHTML = `
      <div class="item-title"></div>
      <div class="item-content"></div>
      <div class="item-meta"></div>
    `;
    latest.querySelector('.item-title').textContent = r.weekKey;
    latest.querySelector('.item-content').textContent = r.comment;
    latest.querySelector('.item-meta').textContent = formatDate(r.updatedAt);
  }

  const list = document.getElementById('reflection-list');
  list.innerHTML = '';
  if (reflections.length === 0) {
    list.innerHTML = '<li class="empty">振り返りはまだありません</li>';
    return;
  }
  for (const r of reflections) {
    const li = document.createElement('li');
    li.className = 'item';
    li.innerHTML = `
      <div class="item-title"></div>
      <div class="item-content"></div>
      <div class="item-meta"></div>
    `;
    li.querySelector('.item-title').textContent = r.weekKey;
    li.querySelector('.item-content').textContent = r.comment;
    li.querySelector('.item-meta').textContent = formatDate(r.updatedAt);
    list.appendChild(li);
  }
}

function renderNotes(notes) {
  const list = document.getElementById('note-list');
  list.innerHTML = '';
  if (notes.length === 0) {
    list.innerHTML = '<li class="empty">メモはまだありません</li>';
    return;
  }
  for (const note of notes) {
    const li = document.createElement('li');
    li.className = 'item';
    li.innerHTML = `
      <div class="note-row">
        <div class="item-title"></div>
        <button class="delete-btn">削除</button>
      </div>
      <div class="item-content"></div>
      <div class="item-meta"></div>
    `;
    li.querySelector('.item-title').textContent = note.title;
    li.querySelector('.item-content').textContent = note.content;
    li.querySelector('.item-meta').textContent = formatDate(note.createdAt);
    li.querySelector('.delete-btn').addEventListener('click', async () => {
      await fetchJSON(`/api/notes/${note.id}`, { method: 'DELETE' });
      refreshDashboard();
    });
    list.appendChild(li);
  }
}

function renderTasks(tasks) {
  const list = document.getElementById('task-list');
  list.innerHTML = '';
  if (tasks.length === 0) {
    list.innerHTML = '<li class="empty">タスクはまだありません</li>';
    return;
  }
  for (const task of tasks) {
    const li = document.createElement('li');
    li.className = 'item';
    li.innerHTML = `
      <div class="task-row ${task.done ? 'done' : ''}">
        <input type="checkbox" class="task-check" ${task.done ? 'checked' : ''}>
        <span class="task-title"></span>
        <button class="delete-btn">削除</button>
      </div>
      <div class="item-meta"></div>
    `;
    li.querySelector('.task-title').textContent = task.title;
    li.querySelector('.item-meta').textContent = `作成: ${formatDate(task.createdAt)} / ${task.done ? '完了' : '未完了'}`;
    li.querySelector('.task-check').addEventListener('change', async (e) => {
      await fetchJSON(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: e.target.checked }),
      });
      refreshDashboard();
    });
    li.querySelector('.delete-btn').addEventListener('click', async () => {
      await fetchJSON(`/api/tasks/${task.id}`, { method: 'DELETE' });
      refreshDashboard();
    });
    list.appendChild(li);
  }
}

document.getElementById('note-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = document.getElementById('note-title').value.trim();
  const content = document.getElementById('note-content').value.trim();
  if (!title || !content) return;
  await fetchJSON('/api/notes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, content }),
  });
  document.getElementById('note-form').reset();
  refreshDashboard();
});

document.getElementById('task-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = document.getElementById('task-title').value.trim();
  if (!title) return;
  await fetchJSON('/api/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
  document.getElementById('task-form').reset();
  refreshDashboard();
});

document.getElementById('reflection-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const comment = document.getElementById('reflection-comment').value.trim();
  if (!comment) return;
  await fetchJSON('/api/reflections', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ comment }),
  });
  document.getElementById('reflection-form').reset();
  refreshDashboard();
});

refreshDashboard();
