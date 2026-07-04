import React from 'react';
import { Play, Pause, Trash2, Link, FolderOpen } from 'lucide-react';

const statusColors = {
  seeding: 'text-green-400',
  downloading: 'text-blue-400',
  paused: 'text-yellow-400',
  idle: 'text-gray-400',
  error: 'text-red-400'
};

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function formatSpeed(bytesPerSec) {
  if (!bytesPerSec || bytesPerSec === 0) return '—';
  return formatBytes(bytesPerSec) + '/s';
}

export const JobCard = ({ job, onPause, onResume, onDelete, onCopyMagnet }) => {
  const progress = job.progress ? Math.round(job.progress * 100) : 0;

  return (
    <div className="grid grid-cols-12 gap-4 items-center px-4 py-3 hover:bg-gray-900/50 rounded-lg transition text-sm">
      {/* Name */}
      <div className="col-span-4 flex items-center gap-2">
        <FolderOpen size={16} className="text-gray-400 shrink-0" />
        <div className="min-w-0">
          <p className="truncate font-medium">{job.name}</p>
          <p className="text-xs text-gray-500 truncate">{job.local_path}</p>
        </div>
      </div>

      {/* Size */}
      <div className="col-span-1 text-gray-400">{formatBytes(job.total_size)}</div>

      {/* Status */}
      <div className="col-span-1">
        <span className={`font-medium capitalize ${statusColors[job.status] || 'text-gray-400'}`}>
          {job.status}
        </span>
      </div>

      {/* Progress */}
      <div className="col-span-1">
        <div className="flex items-center gap-2">
          <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-green-500 rounded-full transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="text-xs text-gray-500 w-8 text-right">{progress}%</span>
        </div>
      </div>

      {/* Peers */}
      <div className="col-span-1 text-gray-400">{job.numPeers || job.seeders || 0}</div>

      {/* DL Speed */}
      <div className="col-span-1 text-blue-400">{formatSpeed(job.download_speed)}</div>

      {/* UL Speed */}
      <div className="col-span-1 text-green-400">{formatSpeed(job.upload_speed)}</div>

      {/* Ratio */}
      <div className="col-span-1 text-gray-400">
        {job.ratio ? job.ratio.toFixed(2) : '0.00'}
      </div>

      {/* Actions */}
      <div className="col-span-1 flex items-center gap-1">
        {job.status === 'paused' ? (
          <button onClick={() => onResume(job.id)}
            className="p-1.5 hover:bg-gray-800 rounded transition" title="Resume">
            <Play size={14} className="text-green-400" />
          </button>
        ) : (
          <button onClick={() => onPause(job.id)}
            className="p-1.5 hover:bg-gray-800 rounded transition" title="Pause">
            <Pause size={14} className="text-yellow-400" />
          </button>
        )}
        <button onClick={() => onCopyMagnet(job.id)}
          className="p-1.5 hover:bg-gray-800 rounded transition" title="Copy Magnet URI">
          <Link size={14} className="text-blue-400" />
        </button>
        <button onClick={() => onDelete(job.id)}
          className="p-1.5 hover:bg-gray-800 rounded transition" title="Delete">
          <Trash2 size={14} className="text-red-400" />
        </button>
      </div>
    </div>
  );
};