import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Copy, Loader2, Plus, Search } from 'lucide-react';
import api from '../api';
import { Button, Card, Input, Pill } from '../components/ui';
import { TAG_OPTIONS, getTagLabel, getTotalDurationMin } from '../constants/playbooks';

export default function Home({ scope = 'browse' }) {
  const isPersonal = scope === 'mine';

  const [playbooks, setPlaybooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('');
  const [grade, setGrade] = useState('');
  const [tag, setTag] = useState('');

  const fetchPlaybooks = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (isPersonal) params.scope = 'mine';
      if (search.trim()) params.search = search.trim();
      if (subject.trim()) params.subject = subject.trim();
      if (grade.trim()) params.grade = grade.trim();
      if (tag) params.tag = tag;

      const res = await api.get('/playbooks', { params });
      const items = res.data.playbooks || [];
      setPlaybooks(items);
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to load playbooks.');
    } finally {
      setLoading(false);
    }
  }, [isPersonal, search, subject, grade, tag]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchPlaybooks();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchPlaybooks]);

  const hasFilters = useMemo(
    () => Boolean(search.trim() || subject.trim() || grade.trim() || tag),
    [search, subject, grade, tag]
  );

  function clearFilters() {
    setSearch('');
    setSubject('');
    setGrade('');
    setTag('');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1>{isPersonal ? 'My playbooks' : 'Lesson playbooks'}</h1>
            <Pill tone="neutral">{isPersonal ? 'Private & shared' : 'Shared & yours'}</Pill>
          </div>
          <p className="text-[15px] text-[var(--muted)]">
            {isPersonal
              ? 'Manage your private drafts and shared lesson playbooks.'
              : 'Browse shared lesson playbooks and your own drafts.'}
          </p>
        </div>

        <Link to="/playbooks/new">
          <Button variant="secondary" className="w-full sm:w-auto">
            <Plus className="w-4 h-4" aria-hidden="true" />
            New playbook
          </Button>
        </Link>
      </div>

      <Card padding="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="sm:col-span-2 relative">
            <Search
              className="w-4 h-4 text-[var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <Input
              aria-label="Search playbooks"
              placeholder="Search by title, topic, or block..."
              className="pl-10"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div>
            <Input
              aria-label="Filter by subject"
              type="text"
              placeholder="Subject (all)"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>

          <div>
            <Input
              aria-label="Filter by grade"
              type="text"
              placeholder="Grade (all)"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
            />
          </div>

          <div>
            <select
              aria-label="Filter by tag"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-[15px] bg-[var(--card)] text-[var(--text)] border border-[var(--border)] rounded-[8px] focus:border-[var(--accent)]"
            >
              <option value="">All tags</option>
              {TAG_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasFilters && (
          <div className="mt-3 flex justify-end">
            <Button variant="text" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        )}
      </Card>

      {loading ? (
        <Card className="py-12 flex items-center justify-center">
          <div className="flex items-center gap-2.5 text-[15px] text-[var(--muted)]">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Loading playbooks...</span>
          </div>
        </Card>
      ) : error ? (
        <Card className="py-10 text-center space-y-4">
          <p className="text-[15px] text-[var(--error)]">{error}</p>
          <Button variant="secondary" onClick={fetchPlaybooks}>
            Try again
          </Button>
        </Card>
      ) : playbooks.length === 0 ? (
        <Card className="py-12 text-center">
          <div className="max-w-md mx-auto space-y-4">
            <p className="text-[15px] text-[var(--muted)]">
              {hasFilters
                ? 'No playbooks match these filters.'
                : isPersonal
                ? 'You have not created any playbooks yet.'
                : 'No playbooks are available yet.'}
            </p>
            {hasFilters ? (
              <Button variant="secondary" onClick={clearFilters}>
                Reset filters
              </Button>
            ) : (
              <Link to="/playbooks/new" className="inline-block">
                <Button variant="secondary">Create a playbook</Button>
              </Link>
            )}
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {playbooks.map((playbook) => {
            const totalDuration = getTotalDurationMin(playbook.blocks);
            const authorName = playbook.author?.name || 'Teacher';
            const forkCount = playbook.forkCount || 0;

            return (
              <Card
                key={playbook._id}
                className="flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-[13px] text-[var(--muted)]">
                      {playbook.subject} · {playbook.gradeLevel}
                    </div>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      {isPersonal && (playbook.forkedFrom || playbook.forkedFromTitle) && (
                        <Pill tone="neutral">Your version</Pill>
                      )}
                      <Pill tone={playbook.visibility === 'shared' ? 'accent' : 'neutral'}>
                        {playbook.visibility === 'shared' ? 'Shared' : 'Private'}
                      </Pill>
                    </div>
                  </div>

                  <h2 className="text-[18px] font-semibold text-[var(--text)] leading-snug">
                    {playbook.title}
                  </h2>

                  <p className="text-sm text-[var(--muted)]">By {authorName}</p>

                  {playbook.tags?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {playbook.tags.map((item) => (
                        <Pill key={item} tone="neutral">
                          {getTagLabel(item)}
                        </Pill>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-[var(--border)] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-[13px] text-[var(--muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      {totalDuration} min
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      Forked {forkCount} {forkCount === 1 ? 'time' : 'times'}
                    </span>
                  </div>

                  <Link to={`/playbooks/${playbook._id}`}>
                    <Button variant="secondary" className="min-h-[44px] px-3.5">
                      View
                    </Button>
                  </Link>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
