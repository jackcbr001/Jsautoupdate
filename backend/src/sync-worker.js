import { createTorrent } from 'create-torrent';
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { supabase } from './supabase-client.js';
import { engine } from './torrent-engine.js';
import chokidar from 'chokidar';

class SyncWorker {
  constructor() {
    this.watchers = new Map(); // jobId -> chokidar.FSWatcher
    this.debounceTimers = new Map(); // jobId -> setTimeout
  }

  // Start watching a job's folder for changes
  async startWatching(job) {
    // Kill existing watcher
    this.stopWatching(job.id);

    const watcher = chokidar.watch(job.local_path, {
      persistent: true,
      ignoreInitial: true,
      awaitWriteFinish: {
        stabilityThreshold: 2000,
        pollInterval: 500
      }
    });

    const handler = async (event, filePath) => {
      // Debounce: wait for file operations to settle
      if (this.debounceTimers.has(job.id)) {
        clearTimeout(this.debounceTimers.get(job.id));
      }
      this.debounceTimers.set(job.id, setTimeout(() => {
        this._handleChange(job);
      }, 5000)); // 5 second debounce
    };

    watcher.on('add', handler.bind(null, 'add'));
    watcher.on('change', handler.bind(null, 'change'));
    watcher.on('unlink', handler.bind(null, 'unlink'));
    watcher.on('unlinkDir', handler.bind(null, 'unlinkDir'));

    this.watchers.set(job.id, watcher);
    console.log(`[Sync] Watching ${job.local_path} for changes`);
  }

  stopWatching(jobId) {
    if (this.watchers.has(jobId)) {
      this.watchers.get(jobId).close();
      this.watchers.delete(jobId);
    }
    if (this.debounceTimers.has(jobId)) {
      clearTimeout(this.debounceTimers.get(jobId));
      this.debounceTimers.delete(jobId);
    }
  }

  async _handleChange(job) {
    console.log(`[Sync] Change detected in ${job.name}, re-scanning...`);

    try {
      // 1️⃣ Scan current file state
      const currentFiles = await this._scanFolder(job.local_path);

      // 2️⃣ Get old file state from DB
      const { data: oldFiles } = await supabase
        .from('job_files')
        .select('*')
        .eq('job_id', job.id);

      // 3️⃣ Compute diff
      const diff = this._computeDiff(oldFiles || [], currentFiles);

      if (diff.changed.length === 0 && diff.added.length === 0 && diff.removed.length === 0) {
        console.log(`[Sync] No actual changes for ${job.name}`);
        return;
      }

      console.log(`[Sync] ${job.name}: ${diff.added.length} added, ${diff.changed.length} changed, ${diff.removed.length} removed`);

      // 4️⃣ Destroy old torrent
      engine.destroy(job.id);

      // 5️⃣ Re-create torrent from updated folder
      const result = await engine.seed(job.id, job.local_path);

      // 6️⃣ Update DB with new magnet URI and file list
      await supabase.from('jobs').update({
        magnet_uri: result.magnetURI,
        info_hash: result.infoHash,
        total_files: result.files.length,
        total_size: result.files.reduce((s, f) => s + f.length, 0),
        updated_at: new Date()
      }).eq('id', job.id);

      // 7️⃣ Replace file tracking records
      await supabase.from('job_files').delete().eq('job_id', job.id);

      const newFileRecords = currentFiles.map(f => ({
        job_id: job.id,
        file_path: f.relativePath,
        file_size: f.size,
        file_hash: f.hash,
        modified_at: f.mtime
      }));

      // Batch insert
      for (let i = 0; i < newFileRecords.length; i += 100) {
        await supabase.from('job_files').insert(newFileRecords.slice(i, i + 100));
      }

      console.log(`[Sync] ${job.name} re-seeded with new magnet: ${result.magnetURI.substring(0, 60)}...`);

    } catch (err) {
      console.error(`[Sync] Error syncing ${job.name}:`, err);
      await supabase.from('jobs').update({
        status: 'error',
        updated_at: new Date()
      }).eq('id', job.id);
    }
  }

  async _scanFolder(folderPath) {
    const files = [];

    async function walk(dir, baseDir) {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (!entry.name.startsWith('.')) { // skip hidden
            await walk(fullPath, baseDir);
          }
        } else if (entry.isFile() && !entry.name.startsWith('.')) {
          const stat = await fs.stat(fullPath);
          const relativePath = path.relative(baseDir, fullPath);
          const hash = await this._hashFile(fullPath);
          files.push({
            fullPath,
            relativePath,
            size: stat.size,
            mtime: stat.mtime,
            hash
          });
        }
      }
    }

    await walk(folderPath, folderPath);
    return files;
  }

  _hashFile(filePath) {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = require('fs').createReadStream(filePath);
      stream.on('data', d => hash.update(d));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });
  }

  _computeDiff(oldFiles, newFiles) {
    const oldMap = new Map(oldFiles.map(f => [f.file_path, f]));
    const newMap = new Map(newFiles.map(f => [f.relativePath, f]));

    const added = [];
    const changed = [];
    const removed = [];

    for (const [relPath, file] of newMap) {
      if (!oldMap.has(relPath)) {
        added.push(file);
      } else {
        const old = oldMap.get(relPath);
        if (old.file_size !== file.size || old.file_hash !== file.hash) {
          changed.push(file);
        }
      }
    }

    for (const [relPath] of oldMap) {
      if (!newMap.has(relPath)) {
        removed.push(relPath);
      }
    }

    return { added, changed, removed };
  }
}

export const syncWorker = new SyncWorker();