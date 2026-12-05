import { googleLogout } from '@react-oauth/google';
import { useEffect, useState } from 'react';
import { filtersFromQuery, filtersToQuery, getJobs, hasActiveFilters, logout, PAGE_SIZE, type Job, type JobFilters, type User } from '../api';
import { AddJobForm } from '../components/AddJobForm';
import { FilterBar } from '../components/FilterBar';
import { JobList } from '../components/JobList';
import { ProfilePanel } from '../components/ProfilePanel';
import { Pagination } from '../components/Pagination';

export function JobsPage({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<JobFilters>(() => filtersFromQuery(window.location.search));
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const qs = filtersToQuery(filters);
    window.history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname);

    let ignore = false;
    getJobs(filters)
      .then((data) => {
        if (ignore) return;
        // Landed past the last page (e.g. the last job on it changed status) → step back
        if (data.items.length === 0 && data.page > 1) {
          setFilters((f) => ({ ...f, page: data.page > 2 ? data.page - 1 : undefined }));
          return;
        }
        setJobs(data.items);
        setTotal(data.total);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!ignore) setError(err instanceof Error ? err.message : 'Could not load jobs');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [filters, reloadKey]);

  function handleUpdated(updated: Job) {
    if (filters.status && updated.status !== filters.status) {
      setReloadKey((k) => k + 1); // left this filter → refetch so the page stays full
      return;
    }
    setJobs((prev) => prev.map((j) => (j._id === updated._id ? updated : j)));
  }

  async function handleLogout() {
    await logout().catch(() => {}); // clear the cookie; ignore network errors
    googleLogout();
    onLogout();
  }

  const hasFilters = hasActiveFilters(filters);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <main className="mx-auto grid max-w-3xl gap-6 px-4 pt-8 pb-16">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">JobRadar</h1>
            <p className="mt-1 text-slate-500 dark:text-slate-400">
              Paste a job post. AI extracts the details, your profile decides the score.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {user.picture && (
              <img src={user.picture} alt="" referrerPolicy="no-referrer" className="size-8 rounded-full" />
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="text-sm text-slate-500 hover:underline dark:text-slate-400"
            >
              Sign out
            </button>
          </div>
        </header>

        <ProfilePanel onSaved={() => setReloadKey((k) => k + 1)} />

        <AddJobForm onAdded={() => setReloadKey((k) => k + 1)} />

        <FilterBar filters={filters} onChange={setFilters} />

        {loading && <p className="text-slate-500">Loading jobs…</p>}
        {error && <p className="text-red-600 dark:text-red-400">{error} (is the API running on :3000?)</p>}
        {!loading && !error && (
          <>
            <JobList
              jobs={jobs}
              onUpdated={handleUpdated}
              emptyText={hasFilters ? 'No jobs match these filters.' : 'No jobs yet. Paste a post above to get started.'}
            />
            <Pagination
              page={filters.page ?? 1}
              total={total}
              pageSize={PAGE_SIZE}
              onChange={(p) => setFilters((f) => ({ ...f, page: p > 1 ? p : undefined }))}
            />
          </>
        )}
      </main>
    </div>
  );
}