import React from 'react';
import { JobCard } from './JobCard';

export const JobList = ({ jobs, onPause, onResume, onDelete, onCopyMagnet }) => {
  return (
    <div className="space-y-1">
      {/* Table header */}
      <div className="grid grid-cols-12 gap-4 px-4 py-2 text-xs text-gray-500 uppercase tracking-wider border-b border-gray-800">
        <div className="col-span-4">Name</div>
        <div className="col-span-1">Size</div>
        <div className="col-span-1">Status</div>
        <div className="col-span-1">Progress</div>
        <div className="col-span-1">Peers</div>
        <div className="col-span-1">DL</div>
        <div className="col-span-1">UL</div>
        <div className="col-span-1">Ratio</div>
        <div className="col-span-1">Actions</div>
      </div>

      {jobs.length === 0 ? (
        <div className="text-center py-20 text-gray-600">
          <p className="text-lg mb-2">No sync jobs yet</p>
          <p className="text-sm">Click "Add Job" to start syncing a folder</p>
        </div>
      ) : (
        jobs.map(job => (
          <JobCard
            key={job.id}
            job={job}
            onPause={onPause}
            onResume={onResume}
            onDelete={onDelete}
            onCopyMagnet={onCopyMagnet}
          />
        ))
      )}
    </div>
  );
};