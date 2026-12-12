require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const upload = multer({ storage: multer.memoryStorage() });

app.use(cors({
  origin: true,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

const getAuthClient = (req) => {
  const token = req.headers.authorization?.replace('Bearer ', '');
  return createClient(supabaseUrl, supabaseKey, {
    global: { headers: token ? { Authorization: `Bearer ${token}` } : {} }
  });
};

// 1. AUTH: Sign Up
app.post('/api/signup', async (req, res) => {
  const { email, password } = req.body;
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) return res.status(400).json({ error: error.message });

  if (data.user) {
    await supabase.from('profiles').insert([{ id: data.user.id }]);
    await supabase.from('task_lists').insert([{ user_id: data.user.id, title: 'Your Tasks' }]);
  }
  res.json(data);
});

// 2. AUTH: Log In
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

// 3. WORKSPACE: Load profile, categories, and tasks
app.get('/api/workspace', async (req, res) => {
  const client = getAuthClient(req);
  const { data: { user }, error: authErr } = await client.auth.getUser();
  if (authErr || !user) return res.status(401).json({ error: 'Unauthorized' });

  let { data: profile } = await client.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (!profile) {
    const { data: newProf } = await client.from('profiles').insert([{ id: user.id }]).select().single();
    profile = newProf;
  }

  let { data: list } = await client.from('task_lists').select('*').eq('user_id', user.id).limit(1).maybeSingle();
  if (!list) {
    const { data: newList } = await client.from('task_lists').insert([{ user_id: user.id, title: 'Your Tasks' }]).select().single();
    list = newList;
  }

  const { data: tasks } = await client
    .from('tasks')
    .select('*')
    .eq('user_id', user.id)
    .order('position', { ascending: true });

  res.json({ userEmail: user.email, profile, list, tasks: tasks || [] });
});

// 4. SETTINGS: Update Theme or Custom Categories
app.patch('/api/profile', async (req, res) => {
  const client = getAuthClient(req);
  const { data: { user } } = await client.auth.getUser();
  if (!user) return res.status(401).json({ error: 'Unauthorized' });

  const { data, error } = await client.from('profiles').update(req.body).eq('id', user.id).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

// 5. BACKGROUND: Upload custom background image
app.post('/api/profile/background', upload.single('image'), async (req, res) => {
  const client = getAuthClient(req);
  const { data: { user } } = await client.auth.getUser();
  if (!user || !req.file) return res.status(400).json({ error: 'Missing user or file' });

  const fileExt = req.file.originalname.split('.').pop();
  const filePath = `${user.id}-${Date.now()}.${fileExt}`;

  const { error: uploadError } = await client.storage
    .from('backgrounds')
    .upload(filePath, req.file.buffer, { contentType: req.file.mimetype });

  if (uploadError) return res.status(400).json({ error: uploadError.message });

  const { data: { publicUrl } } = client.storage.from('backgrounds').getPublicUrl(filePath);
  await client.from('profiles').update({ background_url: publicUrl }).eq('id', user.id);

  res.json({ background_url: publicUrl });
});

// 6. TASKS: Create a new task with category and optional due date
app.post('/api/tasks', async (req, res) => {
  const client = getAuthClient(req);
  const { data: { user }, error: authErr } = await client.auth.getUser();
  if (authErr || !user) return res.status(401).json({ error: 'Unauthorized' });

  let { list_id, content, position, category, due_date } = req.body;

  if (!list_id) {
    let { data: existingList } = await client.from('task_lists').select('id').eq('user_id', user.id).limit(1).maybeSingle();
    if (!existingList) {
      const { data: createdList } = await client.from('task_lists').insert([{ user_id: user.id, title: 'Your Tasks' }]).select('id').single();
      existingList = createdList;
    }
    list_id = existingList.id;
  }

  const { data, error } = await client
    .from('tasks')
    .insert([{
      list_id,
      user_id: user.id,
      content,
      position: position || 0,
      category: category || 'Your Tasks',
      due_date: due_date || null,
      elapsed_seconds: 0
    }])
    .select()
    .single();

  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

// 7. TASKS: Update task (completion, recorded time, due_date, pastel_color, etc.)
app.patch('/api/tasks/:id', async (req, res) => {
  const client = getAuthClient(req);
  const { data, error } = await client.from('tasks').update(req.body).eq('id', req.params.id).select().single();
  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});

// 8. TASKS: Save drag-and-drop order
app.put('/api/tasks/reorder', async (req, res) => {
  const client = getAuthClient(req);
  const { orderedTasks } = req.body;
  for (const item of orderedTasks) {
    await client.from('tasks').update({ position: item.position }).eq('id', item.id);
  }
  res.json({ success: true });
});

// 9. TASKS: Delete a task
app.delete('/api/tasks/:id', async (req, res) => {
  const client = getAuthClient(req);
  const { error } = await client.from('tasks').delete().eq('id', req.params.id);
  if (error) return res.status(400).json({ error: error.message });
  res.json({ success: true });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, '0.0.0.0', () => console.log(`API Server running cleanly on port ${PORT}`));

