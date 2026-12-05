import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { extractResume, getProfile, rescoreJobs, updateProfile, type Profile } from '../api';

// Inputs hold strings; convert to the API shape only on save
interface FormState {
    skills: string;
    avoidSkills: string;
    yearsExperience: string;
    minSalary: string;
    acceptsOnsite: boolean;
    acceptsNightShift: boolean;
    resumeText: string; // not shown yet, but kept so saving doesn't erase it
}

const toForm = (p: Profile): FormState => ({
    skills: p.skills.join(', '),
    avoidSkills: p.avoidSkills.join(', '),
    yearsExperience: String(p.yearsExperience),
    minSalary: p.minSalary === null ? '' : String(p.minSalary),
    acceptsOnsite: p.acceptsOnsite,
    acceptsNightShift: p.acceptsNightShift,
    resumeText: p.resumeText,
});

const toList = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
const toInt = (s: string) => Math.max(0, Math.floor(Number(s) || 0));

const inputClass =
    'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800';

export function ProfilePanel({ onSaved }: { onSaved: () => void }) {
    const [form, setForm] = useState<FormState | null>(null);
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [reading, setReading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);

    useEffect(() => {
        getProfile()
            .then((p) => {
                setForm(toForm(p));
                if (p.skills.length === 0) setOpen(true); // first login: ask for a profile
            })
            .catch(() => setError('Could not load your profile.'));
    }, []);

    function set<K extends keyof FormState>(key: K, value: FormState[K]) {
        setForm((f) => (f ? { ...f, [key]: value } : f));
    }

    async function handleResume(e: ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file || !form) return;
        setReading(true);
        setError(null);
        setMessage(null);
        try {
            const facts = await extractResume(file);
            setForm((f) => {
                if (!f) return f;
                // Keep what the user already typed, add new skills, skip case-insensitive duplicates
                const all = [...toList(f.skills), ...facts.skills];
                const unique = all.filter(
                    (s, i) => all.findIndex((x) => x.toLowerCase() === s.toLowerCase()) === i,
                );
                return { ...f, skills: unique.join(', '), yearsExperience: String(facts.yearsExperience) };
            });
            setMessage('Filled from your resume. Review it, then click Save and rescore.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not read your resume.');
        } finally {
            setReading(false);
        }
    }

    async function handleSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!form) return;
        setSaving(true);
        setError(null);
        setMessage(null);
        try {
            // Send ONLY the DTO fields: forbidNonWhitelisted rejects _id, userId, __v...
            await updateProfile({
                resumeText: form.resumeText,
                skills: toList(form.skills),
                avoidSkills: toList(form.avoidSkills),
                yearsExperience: toInt(form.yearsExperience),
                minSalary: form.minSalary.trim() ? toInt(form.minSalary) : null,
                acceptsOnsite: form.acceptsOnsite,
                acceptsNightShift: form.acceptsNightShift,
            });
            const { rescored } = await rescoreJobs();
            setMessage(`Saved. Rescored ${rescored} job${rescored === 1 ? '' : 's'}.`);
            onSaved();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not save your profile.');
        } finally {
            setSaving(false);
        }
    }

    return (
        <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                className="flex w-full items-center justify-between px-4 py-3 text-left font-semibold"
            >
                Your profile
                <span className="text-sm text-slate-500">{open ? 'Hide' : 'Edit'}</span>
            </button>

            {open && !form && !error && <p className="px-4 pb-4 text-sm text-slate-500">Loading…</p>}

            {open && form && (
                <form onSubmit={handleSubmit} className="grid gap-4 border-t border-slate-200 p-4 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
                        <label
                            className={`cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold
                                hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800
                                ${reading || saving ? 'pointer-events-none opacity-50' : ''}`}
                        >
                            {reading ? 'Reading resume…' : 'Fill from resume (PDF)'}
                            <input
                                type="file"
                                accept="application/pdf"
                                onChange={handleResume}
                                disabled={reading || saving}
                                className="hidden"
                            />
                        </label>
                        <span className="text-slate-500">AI suggests skills and years. You review before saving.</span>
                    </div>
                    <label className="grid gap-1 text-sm">
                        <span className="font-medium">Skills (comma-separated)</span>
                        <textarea
                            rows={2}
                            value={form.skills}
                            onChange={(e) => set('skills', e.target.value)}
                            placeholder="TypeScript, React, ReactJS, Node.js, NestJS, AWS"
                            className={inputClass}
                        />
                        <span className="text-xs text-slate-500">Add spelling variants too (React, ReactJS).</span>
                    </label>

                    <label className="grid gap-1 text-sm">
                        <span className="font-medium">Skills to avoid</span>
                        <input
                            value={form.avoidSkills}
                            onChange={(e) => set('avoidSkills', e.target.value)}
                            placeholder="Angular"
                            className={inputClass}
                        />
                    </label>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <label className="grid gap-1 text-sm">
                            <span className="font-medium">Years of experience</span>
                            <input
                                type="number"
                                min={0}
                                step={1}
                                value={form.yearsExperience}
                                onChange={(e) => set('yearsExperience', e.target.value)}
                                className={inputClass}
                            />
                        </label>
                        <label className="grid gap-1 text-sm">
                            <span className="font-medium">Minimum monthly salary (PHP)</span>
                            <input
                                type="number"
                                min={0}
                                step={1000}
                                value={form.minSalary}
                                onChange={(e) => set('minSalary', e.target.value)}
                                placeholder="Leave empty if flexible"
                                className={inputClass}
                            />
                        </label>
                    </div>

                    <div className="flex flex-wrap gap-6 text-sm">
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                checked={form.acceptsOnsite}
                                onChange={(e) => set('acceptsOnsite', e.target.checked)}
                            />
                            I accept on-site work
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                checked={form.acceptsNightShift}
                                onChange={(e) => set('acceptsNightShift', e.target.checked)}
                            />
                            I accept night shift
                        </label>
                    </div>

                    <div className="flex items-center gap-3">
                        <button
                            type="submit"
                            disabled={saving || reading}
                            className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                            {saving ? 'Saving…' : 'Save and rescore'}
                        </button>
                        {message && <p className="text-sm text-green-700 dark:text-green-400">{message}</p>}
                    </div>
                </form>
            )}

            {error && <p className="px-4 pb-4 text-sm text-red-600 dark:text-red-400">{error}</p>}
        </section>
    );
}