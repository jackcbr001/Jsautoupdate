import express from 'express';
import cors from 'cors';
import { supabase } from './supabase-client.js';
import { engine } from './torrent-engine.js';
import { jobManager } from './job-manager.js';
import { syncWorker } from './sync-worker.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// ─── API Routes ───

// GET all jobs
app.get('/api/jobs', async (req, res) => {
  const { data, error } = await supabase
    .from('jobs')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) return res.status(500).json({ error: error.message });

  // Enrich with live stats
  const jobs = data.map(job => {
    const stats = engine.getStats(job.id);
    return { ...job, ...(stats || {}) };
  });

  res.json(jobs);
});

// GET single job with live stats
app.get('/api/jobs/:id', async (req, res) => {
  const { data: job, error } = await supabase
    .from('jobs')
    .select('*')
    .eq('id', req.params.id)
    .single();

  if (error) return res.status(404).json({ error: 'Job not found' });

  const stats = engine.getStats(job.id);
  res.json({ ...job, ...(stats || {}) });
});

// POST create new job
app.post('/api/jobs', async (req, res) => {
  const { name, local_path } = req.body;
  if (!name || !local_path) {
    return res.status(400).json({ error: 'name and local_path required' });
  }

  try {
    const job = await jobManager.createJob({ name, localPath: local_path });
    res.status(201).json(job);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT update job
app.put('/api/jobs/:id', async (req, res) => {
  try {
    await jobManager.updateJob(req.params.id, req.body);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST pause job
app.post('/api/jobs/:id/pause', async (req, res) => {
  await jobManager.pauseJob(req.params.id);
  res.json({ success: true });
});

// POST resume job
app.post('/api/jobs/:id/resume', async (req, res) => {
  await jobManager.resumeJob(req.params.id);
  res.json({ success: true });
});

// DELETE job
app.delete('/api/jobs/:id', async (req, res) => {
  await jobManager.deleteJob(req.params.id);
  res.json({ success: true });
});

// GET engine stats (all)
app.get('/api/stats', (req, res) => {
  res.json(engine.getAllStats());
});

// GET magnet URI for a job
app.get('/api/jobs/:id/magnet', async (req, res) => {
  const { data: job } = await supabase
    .from('jobs')
    .select('magnet_uri, info_hash')
    .eq('id', req.params.id)
    .single();

  if (!job) return res.status(404).json({ error: 'Job not found' });
  res.json({ magnetURI: job.magnet_uri, infoHash: job.info_hash });
});

// ─── Init & Start ───
async function bootstrap() {
  // Stats sync every 5 seconds
  setInterval(() => jobManager.syncStats(), 5000);

  // Load existing jobs
  await jobManager.initialize();

  app.listen(PORT, () => {
    console.log(`🔄 Torrent Sync API running on port ${PORT}`);
  });
}

bootstrap().catch(console.error);