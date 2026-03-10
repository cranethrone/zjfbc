const express = require('express');
const cors = require('cors');
const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'client')));

let db;

async function initDB() {
  const SQL = await initSqlJs();
  const dbPath = path.join(__dirname, 'lottery.db');
  
  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS lottery_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_cn TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL,
      sort_order INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS lottery_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lottery_type_id INTEGER NOT NULL,
      period TEXT NOT NULL,
      numbers TEXT NOT NULL,
      special_number TEXT,
      open_time DATETIME,
      live_url TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (lottery_type_id) REFERENCES lottery_types(id),
      UNIQUE(lottery_type_id, period)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'admin',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT UNIQUE NOT NULL,
      value TEXT
    )
  `);

  const typeCount = db.exec('SELECT COUNT(*) as count FROM lottery_types')[0]?.values[0][0] || 0;
  
  if (typeCount === 0) {
    db.run('INSERT INTO lottery_types (name, name_cn, code, sort_order) VALUES (?, ?, ?, ?)', ['新澳门六合彩', '新澳门六合彩', 'xam_lottery', 1]);
    db.run('INSERT INTO lottery_types (name, name_cn, code, sort_order) VALUES (?, ?, ?, ?)', ['澳门彩票', '澳门彩票', 'am_lottery', 2]);
    db.run('INSERT INTO lottery_types (name, name_cn, code, sort_order) VALUES (?, ?, ?, ?)', ['3分彩', '3分彩', '3m_cai', 3]);
    db.run('INSERT INTO lottery_types (name, name_cn, code, sort_order) VALUES (?, ?, ?, ?)', ['澳门PK10', '澳门PK10', 'am_pk10', 4]);
    db.run('INSERT INTO lottery_types (name, name_cn, code, sort_order) VALUES (?, ?, ?, ?)', ['澳门时时彩', '澳门时时彩', 'am_ssc', 5]);
    db.run('INSERT INTO lottery_types (name, name_cn, code, sort_order) VALUES (?, ?, ?, ?)', ['十二生肖', '十二生肖', 'shengxiao', 6]);

    db.run('INSERT INTO lottery_results (lottery_type_id, period, numbers, special_number, open_time) VALUES (?, ?, ?, ?, ?)', [1, '2026069', '49,02,01,26,38,21', '23', '2026-03-10 21:32:32']);
    db.run('INSERT INTO lottery_results (lottery_type_id, period, numbers, special_number, open_time) VALUES (?, ?, ?, ?, ?)', [1, '2026068', '49,02,01,26,38,21', '23', '2026-03-09 21:32:32']);
    db.run('INSERT INTO lottery_results (lottery_type_id, period, numbers, special_number, open_time) VALUES (?, ?, ?, ?, ?)', [1, '2026067', '15,30,06,01,26,09', '05', '2026-03-08 21:32:32']);
    db.run('INSERT INTO lottery_results (lottery_type_id, period, numbers, special_number, open_time) VALUES (?, ?, ?, ?, ?)', [1, '2026066', '24,20,36,44,02,28', '37', '2026-03-07 21:32:32']);

    db.run('INSERT INTO admin_users (username, password, role) VALUES (?, ?, ?)', ['admin', 'zjf002196', 'admin']);
    
    saveDB();
  }
}

function saveDB() {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(path.join(__dirname, 'lottery.db'), buffer);
}

function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  const results = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();
  return results;
}

function queryOne(sql, params = []) {
  const results = queryAll(sql, params);
  return results[0] || null;
}

function run(sql, params = []) {
  db.run(sql, params);
  saveDB();
  return { lastInsertRowid: db.exec('SELECT last_insert_rowid()')[0]?.values[0][0] };
}

app.get('/api/lottery-types', (req, res) => {
  const types = queryAll('SELECT * FROM lottery_types WHERE is_active = 1 ORDER BY sort_order');
  res.json(types);
});

app.get('/api/lottery-results/:typeCode', (req, res) => {
  const type = queryOne('SELECT * FROM lottery_types WHERE code = ?', [req.params.typeCode]);
  if (!type) return res.status(404).json({ error: 'Lottery type not found' });

  const results = queryAll(`
    SELECT id, lottery_type_id, period, numbers, special_number, open_time, live_url, created_at 
    FROM lottery_results 
    WHERE lottery_type_id = ? 
    ORDER BY open_time DESC 
    LIMIT 50
  `, [type.id]);

  res.json({ type, results });
});

app.get('/api/lottery-latest/:typeCode', (req, res) => {
  const type = queryOne('SELECT * FROM lottery_types WHERE code = ?', [req.params.typeCode]);
  if (!type) return res.status(404).json({ error: 'Lottery type not found' });

  const result = queryOne(`
    SELECT id, lottery_type_id, period, numbers, special_number, open_time, live_url, created_at 
    FROM lottery_results 
    WHERE lottery_type_id = ? 
    ORDER BY open_time DESC 
    LIMIT 1
  `, [type.id]);

  res.json({ type, result });
});

app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body;
  const user = queryOne('SELECT * FROM admin_users WHERE username = ? AND password = ?', [username, password]);
  
  if (user) {
    res.json({ success: true, user: { id: user.id, username: user.username, role: user.role } });
  } else {
    res.status(401).json({ success: false, message: 'Invalid credentials' });
  }
});

app.get('/api/admin/lottery-types', (req, res) => {
  const types = queryAll('SELECT * FROM lottery_types ORDER BY sort_order');
  res.json(types);
});

app.post('/api/admin/lottery-types', (req, res) => {
  const { name, name_cn, code, sort_order } = req.body;
  const result = run('INSERT INTO lottery_types (name, name_cn, code, sort_order) VALUES (?, ?, ?, ?)', [name, name_cn, code, sort_order || 0]);
  res.json({ id: result.lastInsertRowid });
});

app.put('/api/admin/lottery-types/:id', (req, res) => {
  const { name, name_cn, code, sort_order, is_active } = req.body;
  run('UPDATE lottery_types SET name = ?, name_cn = ?, code = ?, sort_order = ?, is_active = ? WHERE id = ?', 
    [name, name_cn, code, sort_order, is_active, req.params.id]);
  res.json({ success: true });
});

app.delete('/api/admin/lottery-types/:id', (req, res) => {
  run('DELETE FROM lottery_results WHERE lottery_type_id = ?', [req.params.id]);
  run('DELETE FROM lottery_types WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.get('/api/admin/results', (req, res) => {
  const results = queryAll(`
    SELECT lr.*, lt.name as lottery_name, lt.code as lottery_code
    FROM lottery_results lr
    JOIN lottery_types lt ON lr.lottery_type_id = lt.id
    ORDER BY lr.open_time DESC
    LIMIT 100
  `);
  res.json(results);
});

app.post('/api/admin/results', (req, res) => {
  const { lottery_type_id, period, numbers, special_number, open_time, live_url } = req.body;
  try {
    const existing = queryOne('SELECT id FROM lottery_results WHERE lottery_type_id = ? AND period = ?', [lottery_type_id, period]);
    if (existing) {
      run('UPDATE lottery_results SET numbers = ?, special_number = ?, open_time = ?, live_url = ? WHERE lottery_type_id = ? AND period = ?', 
        [numbers, special_number, open_time, live_url, lottery_type_id, period]);
      res.json({ id: existing.id, updated: true });
    } else {
      const result = run('INSERT INTO lottery_results (lottery_type_id, period, numbers, special_number, open_time, live_url) VALUES (?, ?, ?, ?, ?, ?)', 
        [lottery_type_id, period, numbers, special_number, open_time, live_url]);
      res.json({ id: result.lastInsertRowid });
    }
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/admin/results/:id', (req, res) => {
  const { period, numbers, special_number, open_time, live_url } = req.body;
  run('UPDATE lottery_results SET period = ?, numbers = ?, special_number = ?, open_time = ?, live_url = ? WHERE id = ?', 
    [period, numbers, special_number, open_time, live_url, req.params.id]);
  res.json({ success: true });
});

app.delete('/api/admin/results/:id', (req, res) => {
  run('DELETE FROM lottery_results WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.get('/api/admin/stats', (req, res) => {
  const typeCount = queryOne('SELECT COUNT(*) as count FROM lottery_types');
  const resultCount = queryOne('SELECT COUNT(*) as count FROM lottery_results');
  const latestResult = queryOne(`
    SELECT lr.*, lt.name as lottery_name
    FROM lottery_results lr
    JOIN lottery_types lt ON lr.lottery_type_id = lt.id
    ORDER BY lr.open_time DESC
    LIMIT 1
  `);
  
  res.json({
    typeCount: typeCount?.count || 0,
    resultCount: resultCount?.count || 0,
    latestResult
  });
});

app.get('/api/settings/live', (req, res) => {
  const liveUrl1 = queryOne('SELECT value FROM settings WHERE key = ?', ['live_stream_url_1']);
  const liveUrl2 = queryOne('SELECT value FROM settings WHERE key = ?', ['live_stream_url_2']);
  const liveUrl3 = queryOne('SELECT value FROM settings WHERE key = ?', ['live_stream_url_3']);
  res.json({
    liveUrl1: liveUrl1?.value || '',
    liveUrl2: liveUrl2?.value || '',
    liveUrl3: liveUrl3?.value || ''
  });
});

app.post('/api/admin/settings/live', (req, res) => {
  const { liveUrl1, liveUrl2, liveUrl3 } = req.body;
  
  // 保存直播地址1
  const existing1 = queryOne('SELECT id FROM settings WHERE key = ?', ['live_stream_url_1']);
  if (existing1) {
    run('UPDATE settings SET value = ? WHERE key = ?', [liveUrl1, 'live_stream_url_1']);
  } else {
    run('INSERT INTO settings (key, value) VALUES (?, ?)', ['live_stream_url_1', liveUrl1]);
  }
  
  // 保存直播地址2
  const existing2 = queryOne('SELECT id FROM settings WHERE key = ?', ['live_stream_url_2']);
  if (existing2) {
    run('UPDATE settings SET value = ? WHERE key = ?', [liveUrl2, 'live_stream_url_2']);
  } else {
    run('INSERT INTO settings (key, value) VALUES (?, ?)', ['live_stream_url_2', liveUrl2]);
  }
  
  // 保存直播地址3
  const existing3 = queryOne('SELECT id FROM settings WHERE key = ?', ['live_stream_url_3']);
  if (existing3) {
    run('UPDATE settings SET value = ? WHERE key = ?', [liveUrl3, 'live_stream_url_3']);
  } else {
    run('INSERT INTO settings (key, value) VALUES (?, ?)', ['live_stream_url_3', liveUrl3]);
  }
  
  res.json({ success: true, liveUrl1, liveUrl2, liveUrl3 });
});

app.post('/api/test-live', (req, res) => {
  const { url } = req.body;
  try {
    // 简单的直播流测试逻辑
    if (url.startsWith('rtmp://')) {
      // RTMP流测试
      res.json({ success: true, message: 'RTMP流格式正确' });
    } else if (url.startsWith('http://') || url.startsWith('https://')) {
      // HTTP流测试
      res.json({ success: true, message: 'HTTP流格式正确' });
    } else {
      res.json({ success: false, error: '不支持的流格式' });
    }
  } catch (error) {
    res.json({ success: false, error: error.message });
  }
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'client', 'admin.html'));
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'client', 'index.html'));
});

initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Admin panel: http://localhost:${PORT}/admin`);
    console.log(`Default admin credentials: admin / admin123`);
  });
}).catch(err => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});
