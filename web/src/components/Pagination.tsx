const buttonClass =
    'rounded-md border border-slate-300 px-3 py-1.5 hover:bg-slate-100 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent dark:border-slate-700 dark:hover:bg-slate-800';

export function Pagination({ page, total, pageSize, onChange }: {
    page: number;
    total: number;
    pageSize: number;
    onChange: (page: number) => void;
}) {
    const pages = Math.ceil(total / pageSize);
    if (pages <= 1) return null;

    return (
        <nav className="flex items-center justify-between text-sm" aria-label="Pagination">
            <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)} className={buttonClass}>
                ← Previous
            </button>
            <span className="text-slate-500 dark:text-slate-400">
                Page {page} of {pages} · {total} jobs
            </span>
            <button type="button" disabled={page >= pages} onClick={() => onChange(page + 1)} className={buttonClass}>
                Next →
            </button>
        </nav>
    );
}