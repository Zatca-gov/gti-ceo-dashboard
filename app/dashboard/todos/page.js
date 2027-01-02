'use client';
import { useEffect, useState } from 'react';
import { loadTodos, addTodo, toggleTodo, deleteTodo } from '../../../lib/dashboard/todos';
import { fmtDate } from '../../../lib/dashboard/store';
import { HoldConfirmSheet } from '../../../components/dashboard/motion';

export default function TodosPage() {
  const [todos, setTodos] = useState([]);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [msg, setMsg] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [bouncing, setBouncing] = useState('');

  // Liquid-heart adapted: fill at once, save in background,
  // roll back with a message if saving fails.
  async function onToggle(t) {
    const next = !t.done;
    setTodos((prev) => prev.map((x) => (x.id === t.id ? { ...x, done: next } : x)));
    if (next) { setBouncing(t.id); setTimeout(() => setBouncing(''), 400); }
    try {
      const fresh = await toggleTodo(t.id, next);
      if (Array.isArray(fresh)) setTodos(fresh);
    } catch {
      setTodos((prev) => prev.map((x) => (x.id === t.id ? { ...x, done: t.done } : x)));
      setMsg('Could not save that change — put back. Check the connection and try again.');
    }
  }
  function row(t) {
    return (
      <div className="todo-row" key={t.id}>
        <button type="button" aria-pressed={!!t.done}
          aria-label={(t.done ? 'Mark not done: ' : 'Mark done: ') + t.title}
          className={'todo-check' + (t.done ? ' done' : '') + (bouncing === t.id ? ' bounce' : '')}
          onClick={() => onToggle(t)}>
          <span className="todo-fill" aria-hidden="true" />
          <span className="todo-tick" aria-hidden="true">✓</span>
        </button>
        <span className="todo-title">{t.done ? <s>{t.title}</s> : t.title}
          {t.dueDate ? ' · ' + (t.done ? 'was due ' : 'due ') + fmtDate(t.dueDate) : ''}</span>
        <button type="button" className="link-btn" onClick={() => setDeleteTarget(t)}>Delete</button>
      </div>
    );
  }

  function refresh() { loadTodos().then(setTodos).catch(() => setMsg('Could not load todos — check the connection and try again.')); }
  useEffect(() => { refresh(); }, []);

  async function onAdd(e) {
    e.preventDefault();
    if (!title.trim()) return;
    setMsg('');
    try {
      await addTodo({ title, dueDate });
      setTitle('');
      setDueDate('');
      refresh();
    } catch {
      setMsg('Could not save the todo — check the connection and try again.');
    }
  }

  const open = todos.filter((t) => !t.done);
  const done = todos.filter((t) => t.done);

  return (
    <div>
      <h1>Todo List</h1>
      <p className="lead">Things to do for Gulf Technical Inspection — saved in Firebase, so the whole team sees the same list. {open.length} open, {done.length} done.</p>
      <form className="form" style={{ display: 'block', marginBottom: 20 }} onSubmit={onAdd}>
        <h2 className="cf-section-title">Add todo</h2>
        <label>Add a todo
          <input type="text" value={title} placeholder="e.g. Call Energy Planet about the renewal" onChange={(e) => setTitle(e.target.value)} required />
        </label>
        <label>Due date (optional)
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
        <div style={{ marginTop: 12 }}><button className="btn" type="submit">Add todo</button></div>
        {msg && <p style={{ marginTop: 10 }}>{msg}</p>}
      </form>

      {todos.length === 0 && <p>No todos yet — add one above.</p>}

      {open.length > 0 && (<div className="panel" style={{ marginBottom: 16 }}><h2>To do</h2>{open.map(row)}</div>)}

      {done.length > 0 && (<div className="panel"><h2>Done</h2>{done.map(row)}</div>)}
      <HoldConfirmSheet open={!!deleteTarget} title="Delete this todo?"
        body={deleteTarget ? '“' + deleteTarget.title + '” will be deleted.' : ''}
        confirmLabel="Delete"
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => { const t = deleteTarget; setDeleteTarget(null); if (t) deleteTodo(t.id).then(refresh).catch(() => setMsg('Could not delete — try again.')); }} />
    </div>
  );
}
