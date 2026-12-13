
import React, { useState, useEffect, useRef } from 'react';
import {
  Sun, Moon, Image as ImageIcon, PictureInPicture2, Play, Pause,
  Trash2, LogOut, Plus, Calendar, Settings, Bell, CheckCircle2, FolderPlus, X,
  Eye, EyeOff, Loader2
} from 'lucide-react';

const h = React.createElement;
const API_URL = import.meta.env.VITE_API_URL || 'https://focus-notes-l5z6.onrender.com/api';
const CELEBRATION_MESSAGES = ["You did it!", "Let's goo!", "You nailed it!", "Way to go!", "Bravo!"];

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('focus_token') || '');
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [userEmail, setUserEmail] = useState('');
  const [theme, setTheme] = useState(localStorage.getItem('focus_theme') || 'light');
  const [bgUrl, setBgUrl] = useState(localStorage.getItem('focus_bg_url') || '');
  const [categories, setCategories] = useState(['Study', 'Exercise', 'Events', 'Meetings', 'Shopping']);
  const [activeView, setActiveView] = useState('Your Tasks');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [showAddCategory, setShowAddCategory] = useState(false);

  const [list, setList] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [newTaskText, setNewTaskText] = useState('');
  const [newTaskDate, setNewTaskDate] = useState('');
  const [dragIndex, setDragIndex] = useState(null);
  const [celebrationMsg, setCelebrationMsg] = useState('');
  const [dismissedReminder, setDismissedReminder] = useState(false);

  const [runningTaskId, setRunningTaskId] = useState(null);
  const [pipTaskId, setPipTaskId] = useState(null);
  const pipWindowRef = useRef(null);
  const fileInputRef = useRef(null);
  const newTaskInputRef = useRef(null);
  const celebrationTimerRef = useRef(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!token) return;
    fetch(API_URL + '/workspace', {
      headers: { Authorization: 'Bearer ' + token }
    })
      .then((res) => {
        if (res.status === 401) { handleLogout(); return null; }
        return res.json();
      })
      .then((data) => {
        if (!data) return;
        const nextTheme = data.profile?.theme || 'light';
        const nextBg = data.profile?.background_url || '';
        setUserEmail(data.userEmail || '');
        setTheme(nextTheme);
        setBgUrl(nextBg);
        localStorage.setItem('focus_theme', nextTheme);
        if (nextBg) localStorage.setItem('focus_bg_url', nextBg);
        else localStorage.removeItem('focus_bg_url');
        if (data.profile?.custom_categories?.length) {
          setCategories(data.profile.custom_categories);
        }
        setList(data.list);
        setTasks(data.tasks || []);
      });
  }, [token]);

  useEffect(() => {
    if (!runningTaskId) return;
    const interval = setInterval(() => {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === runningTaskId ? { ...t, elapsed_seconds: (t.elapsed_seconds || 0) + 1 } : t
        )
      );
    }, 1000);
    return () => clearInterval(interval);
  }, [runningTaskId]);

  useEffect(() => {
    if (!pipWindowRef.current || pipWindowRef.current.closed || !pipTaskId) return;
    const tracked = tasks.find((t) => t.id === pipTaskId);
    if (!tracked) return;
    const doc = pipWindowRef.current.document;
    const timeEl = doc.getElementById('pip-time');
    const taskEl = doc.getElementById('pip-task');
    const btnEl = doc.getElementById('pip-toggle');
    const isThisRunning = runningTaskId === tracked.id;
    if (timeEl) timeEl.textContent = formatTime(tracked.elapsed_seconds || 0);
    if (taskEl) taskEl.textContent = tracked.content;
    if (btnEl) btnEl.textContent = isThisRunning ? 'Pause' : 'Resume';
  }, [tasks, runningTaskId, pipTaskId]);

  const formatTime = (totalSec = 0) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hrs > 0 ? pad(hrs) + ':' + pad(mins) + ':' + pad(secs) : pad(mins) + ':' + pad(secs);
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    if (authLoading) return;
    setAuthError('');
    setAuthLoading(true);
    try {
      const endpoint = isSignup ? '/signup' : '/login';
      const res = await fetch(API_URL + endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed');
        return;
      }
      if (data.session?.access_token) {
        localStorage.setItem('focus_token', data.session.access_token);
        setToken(data.session.access_token);
      } else if (isSignup) {
        // Fallback login attempt in case signup succeeded without returning a session
        const loginRes = await fetch(API_URL + '/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        const loginData = await loginRes.json().catch(() => ({}));
        if (loginRes.ok && loginData.session?.access_token) {
          localStorage.setItem('focus_token', loginData.session.access_token);
          setToken(loginData.session.access_token);
        } else {
          setAuthError(loginData.error || 'Account created! Please log in.');
        }
      }
    } catch {
      setAuthError('Unable to reach server. Please wait a moment and try again.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('focus_token');
    localStorage.removeItem('focus_bg_url');
    setToken('');
    setBgUrl('');
    setTasks([]);
    setRunningTaskId(null);
    if (pipWindowRef.current && !pipWindowRef.current.closed) pipWindowRef.current.close();
  };

  const toggleTheme = async () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    localStorage.setItem('focus_theme', nextTheme);
    await fetch(API_URL + '/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ theme: nextTheme })
    });
  };

  const handleBgUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    // Show local preview immediately while uploading in the background
    const previewUrl = URL.createObjectURL(file);
    setBgUrl(previewUrl);

    const formData = new FormData();
    formData.append('image', file);
    try {
      const res = await fetch(API_URL + '/profile/background', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token },
        body: formData
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.background_url) {
        localStorage.setItem('focus_bg_url', data.background_url);
        const img = new Image();
        img.onload = () => {
          setBgUrl(data.background_url);
          URL.revokeObjectURL(previewUrl);
        };
        img.onerror = () => {
          setBgUrl(data.background_url);
          URL.revokeObjectURL(previewUrl);
        };
        img.src = data.background_url;
      }
    } catch {
      // Keep local preview if upload fails temporarily
    }
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed || categories.includes(trimmed) || trimmed === 'Your Tasks') return;
    const updated = [...categories, trimmed];
    setCategories(updated);
    setNewCategoryName('');
    setShowAddCategory(false);
    setActiveView(trimmed);
    await fetch(API_URL + '/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ custom_categories: updated })
    });
  };

  const handleDeleteCategory = async (catToDelete) => {
    const updated = categories.filter((c) => c !== catToDelete);
    setCategories(updated);
    if (activeView === catToDelete) setActiveView('Your Tasks');
    await fetch(API_URL + '/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ custom_categories: updated })
    });
  };

  const isTempId = (id) => String(id).startsWith('temp-');

  const handleAddTask = async (e) => {
    e.preventDefault();
    const trimmed = newTaskText.trim();
    if (!trimmed) return;
    const targetCategory = activeView === 'Settings' ? 'Your Tasks' : activeView;
    const dueDate = newTaskDate || null;
    const tempId = 'temp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const optimisticTask = {
      id: tempId,
      list_id: list?.id || null,
      content: trimmed,
      position: tasks.length,
      category: targetCategory,
      due_date: dueDate,
      is_completed: false,
      pastel_color: 'none',
      elapsed_seconds: 0
    };

    // Show immediately and clear input so repeated clicks never create duplicates
    setTasks((prev) => [...prev, optimisticTask]);
    setNewTaskText('');
    setNewTaskDate('');

    try {
      const res = await fetch(API_URL + '/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({
          list_id: list?.id || null,
          content: trimmed,
          position: optimisticTask.position,
          category: targetCategory,
          due_date: dueDate
        })
      });
      const created = await res.json().catch(() => null);
      if (res.ok && created) {
        if (!list && created.list_id) setList({ id: created.list_id, title: 'Your Tasks' });
        let pendingEdits = null;
        let wasDeletedLocally = false;
        setTasks((prev) => {
          const local = prev.find((t) => t.id === tempId);
          if (!local) {
            wasDeletedLocally = true;
            return prev;
          }
          const merged = {
            ...created,
            is_completed: local.is_completed,
            pastel_color: local.pastel_color,
            due_date: local.due_date,
            elapsed_seconds: local.elapsed_seconds
          };
          if (
            local.is_completed !== created.is_completed ||
            local.pastel_color !== created.pastel_color ||
            local.due_date !== created.due_date ||
            local.elapsed_seconds !== created.elapsed_seconds
          ) {
            pendingEdits = {
              is_completed: local.is_completed,
              pastel_color: local.pastel_color,
              due_date: local.due_date,
              elapsed_seconds: local.elapsed_seconds
            };
          }
          return prev.map((t) => (t.id === tempId ? merged : t));
        });
        if (wasDeletedLocally) {
          fetch(API_URL + '/tasks/' + created.id, {
            method: 'DELETE',
            headers: { Authorization: 'Bearer ' + token }
          });
        } else if (pendingEdits) {
          fetch(API_URL + '/tasks/' + created.id, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
            body: JSON.stringify(pendingEdits)
          });
        }
      } else {
        setTasks((prev) => prev.filter((t) => t.id !== tempId));
      }
    } catch {
      setTasks((prev) => prev.filter((t) => t.id !== tempId));
    }
  };

  const toggleTaskTimer = async (task) => {
    if (runningTaskId === task.id) {
      setRunningTaskId(null);
      if (!isTempId(task.id)) {
        await fetch(API_URL + '/tasks/' + task.id, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ elapsed_seconds: task.elapsed_seconds || 0 })
        });
      }
    } else {
      if (runningTaskId && !isTempId(runningTaskId)) {
        const prevTask = tasks.find((t) => t.id === runningTaskId);
        if (prevTask) {
          fetch(API_URL + '/tasks/' + prevTask.id, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
            body: JSON.stringify({ elapsed_seconds: prevTask.elapsed_seconds || 0 })
          });
        }
      }
      setRunningTaskId(task.id);
    }
  };

  const toggleTaskComplete = async (task) => {
    const nextDone = !task.is_completed;
    const recordedTime = task.elapsed_seconds || 0;
    if (runningTaskId === task.id && nextDone) {
      setRunningTaskId(null);
    }

    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id ? { ...t, is_completed: nextDone, elapsed_seconds: recordedTime } : t
      )
    );

    if (nextDone) {
      const randomMsg = CELEBRATION_MESSAGES[Math.floor(Math.random() * CELEBRATION_MESSAGES.length)];
      setCelebrationMsg(randomMsg);
      if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
      celebrationTimerRef.current = setTimeout(() => setCelebrationMsg(''), 1500);
    }

    if (!isTempId(task.id)) {
      await fetch(API_URL + '/tasks/' + task.id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ is_completed: nextDone, elapsed_seconds: recordedTime })
      });
    }
  };

  const updateTaskDate = async (taskId, newDate) => {
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, due_date: newDate || null } : t)));
    if (!isTempId(taskId)) {
      await fetch(API_URL + '/tasks/' + taskId, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ due_date: newDate || null })
      });
    }
  };

  const setPastelColor = async (task, color) => {
    const nextColor = task.pastel_color === color ? 'none' : color;
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, pastel_color: nextColor } : t)));
    if (!isTempId(task.id)) {
      await fetch(API_URL + '/tasks/' + task.id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ pastel_color: nextColor })
      });
    }
  };

  const deleteTask = async (id) => {
    if (runningTaskId === id) setRunningTaskId(null);
    setTasks((prev) => prev.filter((t) => t.id !== id));
    if (!isTempId(id)) {
      await fetch(API_URL + '/tasks/' + id, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + token }
      });
    }
  };

    const openTaskFloatingWindow = async (task) => {
    if (!('documentPictureInPicture' in window)) {
      alert('Keep-on-top floating windows work in desktop Chrome or Edge.');
      return;
    }
    setPipTaskId(task.id);
    if (runningTaskId !== task.id) setRunningTaskId(task.id);

    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.focus();
      return;
    }

    const pipWin = await window.documentPictureInPicture.requestWindow({ width: 300, height: 170 });
    pipWindowRef.current = pipWin;

    const fg = theme === 'dark' ? '#ffffff' : '#18181b';
    const shadow = theme === 'dark'
      ? '0 2px 12px rgba(0, 0, 0, 0.85)'
      : '0 2px 12px rgba(255, 255, 255, 0.95)';
    const btnBg = theme === 'dark' ? 'rgba(24, 25, 32, 0.85)' : 'rgba(255, 255, 255, 0.88)';
    const btnFg = theme === 'dark' ? '#f4f4f5' : '#18181b';
    const bgStyle = bgUrl
      ? 'background-image: url("' + bgUrl + '"); background-size: cover; background-position: center;'
      : 'background: ' + (theme === 'dark' ? '#0e0f13' : '#f4f5f7') + ';';

    const styleEl = pipWin.document.createElement('style');
    styleEl.textContent = [
      'body { margin: 0; font-family: system-ui, sans-serif; ' + bgStyle + ' color: ' + fg + '; height: 100vh; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 12px; box-sizing: border-box; text-align: center; user-select: none; }',
      '#pip-task { font-size: 14px; font-weight: 600; text-shadow: ' + shadow + '; margin-bottom: 4px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '#pip-time { font-size: 36px; font-weight: 800; text-shadow: ' + shadow + '; font-variant-numeric: tabular-nums; margin-bottom: 10px; }',
      'button { padding: 6px 18px; border-radius: 8px; border: 1px solid rgba(0,0,0,0.12); background: ' + btnBg + '; color: ' + btnFg + '; font-weight: 600; cursor: pointer; backdrop-filter: blur(8px); }'
    ].join(' ');
    pipWin.document.head.appendChild(styleEl);

    const taskDiv = pipWin.document.createElement('div');
    taskDiv.id = 'pip-task';
    taskDiv.textContent = task.content;

    const timeDiv = pipWin.document.createElement('div');
    timeDiv.id = 'pip-time';
    timeDiv.textContent = formatTime(task.elapsed_seconds || 0);

    const toggleBtn = pipWin.document.createElement('button');
    toggleBtn.id = 'pip-toggle';
    toggleBtn.textContent = 'Pause';
    toggleBtn.addEventListener('click', () => {
      setRunningTaskId((curr) => (curr === task.id ? null : task.id));
    });

    pipWin.document.body.innerHTML = '';
    pipWin.document.body.append(taskDiv, timeDiv, toggleBtn);
  };


  const handleDrop = async (sortedList, dropIndex) => {
    if (dragIndex === null || dragIndex === dropIndex) return;
    const reordered = [...sortedList];
    const [moved] = reordered.splice(dragIndex, 1);
    reordered.splice(dropIndex, 0, moved);

    const posMap = {};
    reordered.forEach((item, i) => { posMap[item.id] = i; });

    const nextAll = tasks.map((t) => (posMap[t.id] !== undefined ? { ...t, position: posMap[t.id] } : t));
    setTasks(nextAll);
    setDragIndex(null);

    await fetch(API_URL + '/tasks/reorder', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({
        orderedTasks: reordered
          .map((item, idx) => ({ id: item.id, position: idx }))
          .filter((item) => !isTempId(item.id))
      })
    });
  };

  const visibleTasks = tasks
    .filter((t) => (t.category || 'Your Tasks') === activeView)
    .sort((a, b) => {
      if (a.due_date && b.due_date) {
        if (a.due_date !== b.due_date) return a.due_date.localeCompare(b.due_date);
      } else if (a.due_date && !b.due_date) {
        return -1;
      } else if (!a.due_date && b.due_date) {
        return 1;
      }
      return (a.position || 0) - (b.position || 0);
    });

  const todayStr = new Date().toISOString().split('T')[0];
  const dueSoonTasks = tasks.filter((t) => !t.is_completed && t.due_date && t.due_date <= todayStr);
  const displayUsername = userEmail ? userEmail.split('@')[0] : 'User';

  if (!token) {
    return h('div', { className: 'auth-wrapper' },
      h('div', { className: 'auth-card' },
        h('h2', { style: { fontSize: '1.5rem', fontWeight: 600, marginBottom: '6px' } },
          isSignup ? 'Create your account' : 'Welcome back'
        ),
        h('p', { style: { color: 'var(--muted)', fontSize: '0.9rem', marginBottom: '20px' } },
          isSignup ? 'Organize tasks by category and track focus time.' : 'Sign in to open Focus Notes.'
        ),
        h('form', { onSubmit: handleAuth },
          h('input', {
            className: 'auth-input',
            type: 'email',
            placeholder: 'Gmail address',
            value: email,
            onChange: (e) => setEmail(e.target.value),
            required: true
          }),
          h('div', { className: 'password-field' },
            h('input', {
              className: 'auth-input',
              type: showPassword ? 'text' : 'password',
              placeholder: 'Password (min 6 characters)',
              value: password,
              onChange: (e) => setPassword(e.target.value),
              disabled: authLoading,
              required: true
            }),
            h('button', {
              type: 'button',
              className: 'password-toggle-btn',
              onClick: () => setShowPassword((prev) => !prev),
              'aria-label': showPassword ? 'Hide password' : 'Show password',
              title: showPassword ? 'Hide password' : 'Show password'
            }, showPassword ? h(EyeOff, { size: 18 }) : h(Eye, { size: 18 }))
          ),
          authError && h('p', { style: { color: '#ef4444', fontSize: '0.85rem', marginBottom: '12px' } }, authError),
          h('button', {
            type: 'submit',
            className: 'pill-btn primary',
            disabled: authLoading,
            style: { width: '100%', justifyContent: 'center' }
          },
            authLoading && h(Loader2, { size: 16, className: 'spin' }),
            authLoading
              ? (isSignup ? 'Creating account...' : 'Logging in...')
              : (isSignup ? 'Sign Up' : 'Log In')
          ),
          authLoading && h('p', { className: 'auth-loading-hint' },
            'Waking up server — this may take 30–50 seconds on the first request...'
          )
        ),
        h('p', { style: { marginTop: '16px', fontSize: '0.85rem', color: 'var(--muted)', textAlign: 'center' } },
          isSignup ? 'Already have an account? ' : "Don't have an account? ",
          h('span', {
            onClick: () => {
              if (authLoading) return;
              setIsSignup(!isSignup);
              setAuthError('');
            },
            style: { color: 'var(--text)', fontWeight: 500, cursor: authLoading ? 'not-allowed' : 'pointer', textDecoration: 'underline' }
          }, isSignup ? 'Log in' : 'Sign up')
        )
      )
    );
  }

  return h('div', {
    className: 'layout-shell',
    style: bgUrl ? { backgroundImage: 'url("' + bgUrl + '")' } : {}
  },
    celebrationMsg && h('div', { className: 'celebration-overlay' },
      h('div', { className: 'celebration-text' }, celebrationMsg)
    ),

    h('aside', { className: 'sidebar' },
      h('div', null,
        h('div', { className: 'brand-title' }, 'FOCUS NOTES'),
        h('button', {
          className: 'new-task-sidebar-btn',
          onClick: () => {
            if (activeView === 'Settings') setActiveView('Your Tasks');
            setTimeout(() => newTaskInputRef.current?.focus(), 50);
          }
        }, h(Plus, { size: 17 }), ' New task'),

        h('button', {
          className: 'nav-item ' + (activeView === 'Your Tasks' ? 'active' : ''),
          onClick: () => setActiveView('Your Tasks')
        },
          h('span', null, 'Your tasks'),
          h('span', { className: 'nav-count' }, tasks.filter((t) => (t.category || 'Your Tasks') === 'Your Tasks').length)
        ),

        h('div', { className: 'nav-section-label' }, 'Categories'),

        categories.map((cat) =>
          h('button', {
            key: cat,
            className: 'nav-item ' + (activeView === cat ? 'active' : ''),
            onClick: () => setActiveView(cat)
          },
            h('span', null, cat),
            h('span', { className: 'nav-count' }, tasks.filter((t) => t.category === cat).length)
          )
        ),

        showAddCategory
          ? h('form', { onSubmit: handleAddCategory, style: { display: 'flex', gap: '6px', marginTop: '8px' } },
              h('input', {
                className: 'add-task-input',
                style: { padding: '7px 10px', fontSize: '0.85rem', minWidth: 0 },
                placeholder: 'Category name...',
                value: newCategoryName,
                onChange: (e) => setNewCategoryName(e.target.value),
                autoFocus: true
              }),
              h('button', {
                type: 'submit',
                className: 'pill-btn primary',
                style: { padding: '6px 10px', fontSize: '0.8rem' }
              }, 'Add')
            )
          : h('button', {
              className: 'nav-item',
              style: { color: 'var(--muted)', marginTop: '4px' },
              onClick: () => setShowAddCategory(true)
            },
              h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
                h(FolderPlus, { size: 15 }), ' Add category'
              )
            )
      ),

      h('div', { className: 'sidebar-bottom' },
        h('button', {
          className: 'nav-item ' + (activeView === 'Settings' ? 'active' : ''),
          onClick: () => setActiveView('Settings')
        },
          h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
            h(Settings, { size: 16 }), ' Settings'
          )
        ),
        h('div', { className: 'user-footer' },
          h('span', { className: 'user-name', title: userEmail }, displayUsername),
          h('button', { className: 'mini-icon-btn', title: 'Log Out', onClick: handleLogout },
            h(LogOut, { size: 15 })
          )
        )
      )
    ),

    h('main', { className: 'main-canvas' },
      h('div', { className: 'canvas-header' },
        h('h1', { className: 'category-heading' }, activeView),
        h('div', { className: 'top-right-controls' },
          h('input', {
            ref: fileInputRef,
            type: 'file',
            accept: 'image/*',
            style: { display: 'none' },
            onChange: handleBgUpload
          }),
          h('button', {
            className: 'icon-btn',
            title: 'Upload Custom Background',
            onClick: () => fileInputRef.current?.click()
          }, h(ImageIcon, { size: 18 })),
          h('button', {
            className: 'icon-btn',
            title: 'Toggle Dark/Light Mode',
            onClick: toggleTheme
          }, theme === 'light' ? h(Moon, { size: 18 }) : h(Sun, { size: 18 }))
        )
      ),

      (!dismissedReminder && dueSoonTasks.length > 0) && h('div', { className: 'reminder-banner' },
        h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
          h(Bell, { size: 16 }),
          'Reminder: You have ' + dueSoonTasks.length + ' scheduled task' + (dueSoonTasks.length > 1 ? 's' : '') + ' due today or overdue (' + dueSoonTasks.map((t) => t.content).join(', ') + ').'
        ),
        h('button', { className: 'mini-icon-btn', onClick: () => setDismissedReminder(true), title: 'Dismiss' },
          h(X, { size: 15 })
        )
      ),

      activeView === 'Settings'
        ? h('div', { className: 'tasks-container' },
            h('h3', { style: { marginBottom: '12px', fontWeight: 600 } }, 'Manage Categories'),
            h('p', { style: { color: 'var(--muted)', fontSize: '0.9rem', marginBottom: '16px' } },
              'Remove custom categories below.'
            ),
            h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '10px' } },
              categories.map((cat) =>
                h('div', { key: cat, className: 'pill-btn', style: { gap: '10px' } },
                  cat,
                  h(X, { size: 14, style: { cursor: 'pointer' }, onClick: () => handleDeleteCategory(cat) })
                )
              )
            )
          )
        : h('div', { className: 'tasks-container' },
            h('form', { className: 'add-task-bar', onSubmit: handleAddTask },
              h('input', {
                ref: newTaskInputRef,
                className: 'add-task-input',
                placeholder: 'Add a task to ' + activeView + '...',
                value: newTaskText,
                onChange: (e) => setNewTaskText(e.target.value)
              }),
              h('input', {
                type: 'date',
                className: 'date-input',
                title: 'Schedule target completion date',
                value: newTaskDate,
                onChange: (e) => setNewTaskDate(e.target.value)
              }),
              h('button', { type: 'submit', className: 'pill-btn primary' }, 'Add Task')
            ),

            h('div', { className: 'task-list' },
              visibleTasks.length === 0 && h('p', {
                style: { color: 'var(--muted)', textAlign: 'center', padding: '24px 0', fontSize: '0.92rem' }
              }, 'No tasks in ' + activeView + ' yet. Add one above!'),

              visibleTasks.map((task, idx) => {
                const isRunning = runningTaskId === task.id;
                const isUrgent = task.due_date && task.due_date <= todayStr && !task.is_completed;

                return h('div', {
                  key: task.id,
                  draggable: true,
                  onDragStart: () => setDragIndex(idx),
                  onDragOver: (e) => e.preventDefault(),
                  onDrop: () => handleDrop(visibleTasks, idx),
                  className: 'task-row ' + (dragIndex === idx ? 'dragging ' : '') + (task.pastel_color !== 'none' ? 'pastel-' + task.pastel_color : '')
                },
                  h('div', { className: 'drag-handle', title: 'Drag to reorder' },
                    h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'currentColor' },
                      h('rect', { x: 2, y: 3, width: 12, height: 1.6, rx: 0.8 }),
                      h('rect', { x: 2, y: 7.2, width: 12, height: 1.6, rx: 0.8 }),
                      h('rect', { x: 2, y: 11.4, width: 12, height: 1.6, rx: 0.8 })
                    )
                  ),

                  h('input', {
                    type: 'checkbox',
                    className: 'task-checkbox',
                    checked: task.is_completed,
                    onChange: () => toggleTaskComplete(task)
                  }),

                  h('div', { className: 'task-main-info' },
                    h('span', { className: 'task-text ' + (task.is_completed ? 'done' : '') }, task.content),
                    h('div', { className: 'task-meta-badges' },
                      task.due_date && h('span', { className: 'meta-badge ' + (isUrgent ? 'urgent' : '') },
                        h(Calendar, { size: 12 }), ' Due: ' + task.due_date
                      ),
                      (task.is_completed && (task.elapsed_seconds || 0) > 0) && h('span', { className: 'meta-badge recorded' },
                        h(CheckCircle2, { size: 12 }), ' Completed in ' + formatTime(task.elapsed_seconds)
                      )
                    )
                  ),

                  h('div', { className: 'task-controls' },
                    h('div', { className: 'color-dots' },
                      h('span', { className: 'color-dot', style: { background: '#ffd1dc' }, onClick: () => setPastelColor(task, 'pink'), title: 'Pastel Pink' }),
                      h('span', { className: 'color-dot', style: { background: '#ccf3e1' }, onClick: () => setPastelColor(task, 'mint'), title: 'Pastel Mint' }),
                      h('span', { className: 'color-dot', style: { background: '#e2d4ff' }, onClick: () => setPastelColor(task, 'lavender'), title: 'Pastel Lavender' }),
                      h('span', { className: 'color-dot', style: { background: '#fef3c7' }, onClick: () => setPastelColor(task, 'yellow'), title: 'Pastel Yellow' })
                    ),

                    h('div', { className: 'task-timer-pill ' + (isRunning ? 'running' : '') },
                      formatTime(task.elapsed_seconds || 0),
                      h('button', {
                        className: 'mini-icon-btn',
                        style: { width: 22, height: 22 },
                        onClick: () => toggleTaskTimer(task),
                        title: isRunning ? 'Pause' : 'Start / Resume'
                      }, isRunning ? h(Pause, { size: 13 }) : h(Play, { size: 13 })),
                      h('button', {
                        className: 'mini-icon-btn',
                        style: { width: 22, height: 22 },
                        onClick: () => openTaskFloatingWindow(task),
                        title: 'Keep on top floating window'
                      }, h(PictureInPicture2, { size: 13 }))
                    ),

                    h('label', {
                      className: 'mini-icon-btn',
                      title: 'Schedule completion date',
                      style: { position: 'relative', cursor: 'pointer' }
                    },
                      h(Calendar, { size: 15 }),
                      h('input', {
                        type: 'date',
                        value: task.due_date || '',
                        onChange: (e) => updateTaskDate(task.id, e.target.value),
                        style: { position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%' }
                      })
                    ),

                    h('button', {
                      className: 'mini-icon-btn',
                      title: 'Delete task',
                      onClick: () => deleteTask(task.id)
                    }, h(Trash2, { size: 15 }))
                  )
                );
              })
            )
          )
    )
  );
}
