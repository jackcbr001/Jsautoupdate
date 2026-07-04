import WebTorrent from 'webtorrent-hybrid';

class TorrentEngine {
  constructor() {
    this.client = new WebTorrent();
    this.jobs = new Map(); // jobId -> { torrent, watcher, status }
  }

  // Seed a folder → returns { magnetURI, infoHash }
  seed(jobId, folderPath) {
    return new Promise((resolve, reject) => {
      this.client.seed(folderPath, { name: jobId }, (torrent) => {
        const entry = {
          torrent,
          watcher: null,
          status: 'seeding',
          addedAt: Date.now()
        };
        this.jobs.set(jobId, entry);

        // Track stats
        torrent.on('upload', (bytes) => {
          entry.uploaded = (entry.uploaded || 0) + bytes;
        });
        torrent.on('download', (bytes) => {
          entry.downloaded = (entry.downloaded || 0) + bytes;
        });

        resolve({
          magnetURI: torrent.magnetURI,
          infoHash: torrent.infoHash,
          files: torrent.files.map(f => ({
            name: f.name,
            length: f.length
          }))
        });
      });
    });
  }

  // Download/monitor a torrent by magnet URI
  add(jobId, magnetURI, destPath) {
    return new Promise((resolve, reject) => {
      this.client.add(magnetURI, { path: destPath }, (torrent) => {
        const entry = {
          torrent,
          watcher: null,
          status: 'downloading',
          addedAt: Date.now()
        };
        this.jobs.set(jobId, entry);

        torrent.on('done', () => {
          entry.status = 'seeding';
          this._updateJobStatus(jobId, 'seeding');
        });

        torrent.on('noPeers', () => {
          // still seeding, just no peers
        });

        resolve({
          infoHash: torrent.infoHash,
          files: torrent.files.map(f => ({
            name: f.name,
            length: f.length
          }))
        });
      });
    });
  }

  pause(jobId) {
    const entry = this.jobs.get(jobId);
    if (entry && entry.torrent) {
      entry.torrent.pause();
      entry.status = 'paused';
    }
  }

  resume(jobId) {
    const entry = this.jobs.get(jobId);
    if (entry && entry.torrent) {
      entry.torrent.resume();
      entry.status = 'seeding';
    }
  }

  destroy(jobId) {
    const entry = this.jobs.get(jobId);
    if (entry) {
      if (entry.watcher) entry.watcher.close();
      if (entry.torrent) entry.torrent.destroy();
      this.jobs.delete(jobId);
    }
  }

  getStats(jobId) {
    const entry = this.jobs.get(jobId);
    if (!entry || !entry.torrent) return null;

    const t = entry.torrent;
    return {
      status: entry.status,
      magnetURI: t.magnetURI,
      infoHash: t.infoHash,
      downloaded: t.downloaded,
      uploaded: t.uploaded,
      downloadSpeed: t.downloadSpeed,
      uploadSpeed: t.uploadSpeed,
      progress: t.progress,
      ratio: t.downloaded > 0 ? t.uploaded / t.downloaded : 0,
      numPeers: t.numPeers,
      files: t.files.map(f => ({
        name: f.name,
        length: f.length,
        downloaded: f.downloaded,
        progress: f.progress
      }))
    };
  }

  getAllStats() {
    const stats = {};
    for (const [jobId] of this.jobs) {
      stats[jobId] = this.getStats(jobId);
    }
    return stats;
  }

  async _updateJobStatus(jobId, status) {
    const { error } = await supabase
      .from('jobs')
      .update({ status, updated_at: new Date() })
      .eq('id', jobId);
    if (error) console.error('Status update error:', error);
  }
}

export const engine = new TorrentEngine();