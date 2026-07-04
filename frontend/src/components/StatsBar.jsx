import React from 'react';
import { ArrowUp, ArrowDown, Users } from 'lucide-react';

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function formatSpeed(bytesPerSec) {
  if (!bytesPerSec || bytesPerSec === 0) return '0 B/s';
  return formatBytes(bytesPerSec) + '/s';
}

export const StatsBar = ({ jobs }) => {
  const totalDL = jobs.reduce((s, j) => s + (j.download_speed || 0), 0);
  const totalUL = jobs.reduce((s, j) => s + (j.upload_speed || 0), 0);
  const active = jobs.filter(j => j.status === 'seeding' || j.status === 'downloading').length;

  return (
    <div className="flex items-center gap-4 text-xs">
      <span className="text-gray-400">{jobs.length} jobs ({active} active)</span>
      <span className="flex items-center gap-1 text-blue-400">
        <ArrowDown size={14} /> {formatSpeed(totalDL)}
      </span>
      <span className="flex items-center gap-1 text-green-400">
        <ArrowUp size={14} /> {formatSpeed(totalUL)}
      </span>
    </div>
  );
};