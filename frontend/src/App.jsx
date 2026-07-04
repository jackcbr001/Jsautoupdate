import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from './lib/supabase';
import { JobList } from './components/JobList';
import { AddJobModal } from './components/AddJobModal';
import { StatsBar } from './components/StatsBar';
import { Toaster } from 'react-hot-toast';
import { Plus, RefreshCw } from 'lucide-react';

export default function App() {
  const [jobs, setJobs] = useState([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchJobs = useCallback(async () => {
    const { data } = await supabase
      .from('jobs')
      .select('*')
      .order('created_at', { ascending: false });
    if (data) setJobs(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchJobs();

    // Realtime subscription
    const channel = supabase
      .channel('jobs-changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'jobs' },
        () => fetchJobs()
      )
      .subscribe();

    // Stats polling every 3 seconds
    const interval = setInterval(fetchJobs, 3000);

    return () => {
      channel.unsubscribe();
      clearInterval(interval);
    };
  }, [fetchJobs]);

  const handleAdd = async (name, localPath) => {
    const res = await fetch(`${import.meta.env.VITE_API_URL}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, local_path: localPath })
    });
    if (res.ok) {
      setShowAddModal(false);
      fetchJobs();
    }
  };

  const handlePause = async (id) => {
    await fetch(`${import.meta.env.VITE_API_URL}/api/jobs/${id}/pause`, { method: 'POST' });
    fetchJobs();
  };

  const handleResume = async (id) => {
    await fetch(`${import.meta.env.VITE_API_URL}/api/jobs/${id}/resume`, { method: 'POST' });
    fetchJobs();
  };

  const handleDelete = async (id) => {
    await fetch(`${import.meta.env.VITE_API_URL}/api/jobs/${id}`, { method: 'DELETE' });
    fetchJobs();
  };

  const handleCopyMagnet = async (id) => {
    const res = await fetch(`${import.meta.env.VITE_API_URL}/api/jobs/${id}/magnet`);
    const data = await res.json();
    if (data.magnetURI) {
      await navigator.clipboard.writeText(data.magnetURI);
      toast.success('Magnet URI copied!');
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <Toaster position="top-right" />

      {/* Header */}
      <header className="border-b border-gray-800 bg-gray-900 px-6 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-green-500 rounded-lg flex items-center justify-center">
              <span className="text-black font-bold text-sm">TS</span>
            </div>
            <h1 className="text-xl font-bold">Torrent Sync</h1>
          </div>
          <div className="flex items-center gap-3">
            <StatsBar jobs={jobs} />
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-2 bg-green-600 hover:bg-green-500 px-4 py-2 rounded-lg text-sm font-medium transition"
            >
              <Plus size={16} /> Add Job
            </button>
            <button
              onClick={fetchJobs}
              className="p-2 hover:bg-gray-800 rounded-lg transition"
            >
              <RefreshCw size={18} />
            </button>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="max-w-7xl mx-auto px-6 py-6">
        {loading ? (
          <div className="text-center py-20 text-gray-500">Loading...</div>
        ) : (
          <JobList
            jobs={jobs}
            onPause={handlePause}
            onResume={handleResume}
            onDelete={handleDelete}
            onCopyMagnet={handleCopyMagnet}
          />
        )}
      </main>

      {/* Add Modal */}
      {showAddModal && (
        <AddJobModal
          onAdd={handleAdd}
          onClose={() => setShowAddModal(false)}
        />
      )}
    </div>
  );
}