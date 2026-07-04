import { supabase } from './supabase-client.js';
import { engine } from './torrent-engine.js';
import { syncWorker } from './sync-worker.js';

class JobManager {
  // Load all active jobs from DB and start them
  async initialize() {
    const { data: jobs, error } = await supabase
      .from('jobs')
      .select('*')
      .not('status', 'eq', 'paused');

    if (error) {
      console.error('Failed to load jobs:', error);
      return;
    }

    for (const job of jobs) {
      await this.startJob(job);
    }
    console.log(`Loaded ${jobs.length} jobs`);
  }

  async createJob({ name, localPath }) {
    // Validate path
    try {
      await fs.access(localPath);
    } catch {
      throw new Error(`Path does not exist: ${localPath}`);
    }

    // Create DB record
    const { data: job, error } = await supabase
      .from('jobs')
      .insert({
        name,
        local_path: localPath,
        status: 'idle'
      })
      .select()
      .single();

    if (error) throw error;

    // Start seeding
    await this.startJob(job);
    return job;
  }

  async startJob(job) {
    try {
      // Seed the folder
      const result = await engine.seed(job.id, job.local_path);

      // Update DB with torrent metadata
      await supabase.from('jobs').update({
        magnet_uri: result.magnetURI,
        info_hash: result.infoHash,
        status: 'seeding',
        total_files: result.files.length,
        total_size: result.files.reduce((s, f) => s + f.length, 0)
      }).eq('id', job.id);

      // Start file watcher
      await syncWorker.startWatching(job);

      console.log(`Job "${job.name}" started: ${result.magnetURI}`);
    } catch (err) {
      console.error(`Failed to start job ${job.name}:`, err);
      await supabase.from('jobs').update({
        status: 'error'
      }).eq('id', job.id);
    }
  }

  async pauseJob(jobId) {
    engine.pause(jobId);
    syncWorker.stopWatching(jobId);
    await supabase.from('jobs').update({
      status: 'paused',
      updated_at: new Date()
    }).eq('id', jobId);
  }

  async resumeJob(jobId) {
    engine.resume(jobId);
    const { data: job } = await supabase
      .from('jobs').select('*').eq('id', jobId).single();
    if (job) {
      await syncWorker.startWatching(job);
      await supabase.from('jobs').update({
        status: 'seeding',
        updated_at: new Date()
      }).eq('id', jobId);
    }
  }

  async deleteJob(jobId) {
    engine.destroy(jobId);
    syncWorker.stopWatching(jobId);
    await supabase.from('job_files').delete().eq('job_id', jobId);
    await supabase.from('jobs').delete().eq('id', jobId);
  }

  async updateJob(jobId, updates) {
    // If local_path changed, restart the torrent
    if (updates.local_path) {
      engine.destroy(jobId);
      syncWorker.stopWatching(jobId);
      const { data: job } = await supabase
        .from('jobs').select('*').eq('id', jobId).single();
      if (job) {
        await this.startJob({ ...job, local_path: updates.local_path });
      }
    }

    await supabase.from('jobs').update(updates).eq('id', jobId);
  }

  // Periodically push stats to DB
  async syncStats() {
    const allStats = engine.getAllStats();
    for (const [jobId, stats] of Object.entries(allStats)) {
      if (!stats) continue;
      await supabase.from('jobs').update({
        seeders: stats.numPeers,
        upload_speed: Math.round(stats.uploadSpeed),
        download_speed: Math.round(stats.downloadSpeed),
        uploaded: Math.round(stats.uploaded || 0),
        downloaded: Math.round(stats.downloaded || 0),
        ratio: stats.ratio || 0,
        status: stats.status,
        updated_at: new Date()
      }).eq('id', jobId);
    }
  }
}

export const jobManager = new JobManager();