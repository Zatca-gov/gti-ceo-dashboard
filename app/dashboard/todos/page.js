'use client';
import { useEffect, useState } from 'react';
import { loadTodos, addTodo, toggleTodo, deleteTodo } from '../../../lib/dashboard/todos';
import { fmtDate } from '../../../lib/dashboard/store';

export default function TodosPage() {
  const [todos, setTodos] = useState([]);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [msg, setMsg] = useState('');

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

      {open.length > 0 && (
        <div className="panel" style={{ marginBottom: 16 }}>
          <h2>To do</h2>
          {open.map((t) => (
            <div className="row" key={t.id}>
              <span>
                <input type="checkbox" checked={false} onChange={() => toggleTodo(t.id, true).then(setTodos)} style={{ marginRight: 8 }} />
                {t.title}
                {t.dueDate ? ' · due ' + fmtDate(t.dueDate) : ''}
              </span>
              <span><button type="button" className="link-btn" onClick={() => { if (window.confirm('Delete this todo — ' + t.title + '?')) deleteTodo(t.id).then(refresh); }}>Delete</button></span>
            </div>
          ))}
        </div>
      )}

      {done.length > 0 && (
        <div className="panel">
          <h2>Done</h2>
          {done.map((t) => (
            <div className="row" key={t.id}>
              <span>
                <input type="checkbox" checked onChange={() => toggleTodo(t.id, false).then(setTodos)} style={{ marginRight: 8 }} />
                <s>{t.title}</s>
                {t.dueDate ? ' · was due ' + fmtDate(t.dueDate) : ''}
              </span>
              <span><button type="button" className="link-btn" onClick={() => { if (window.confirm('Delete this todo — ' + t.title + '?')) deleteTodo(t.id).then(refresh); }}>Delete</button></span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
