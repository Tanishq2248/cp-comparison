import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X, Sparkles, User, Users, Check, Edit3, AlertTriangle } from 'lucide-react';
import { EMPTY_PROFILES, sanitizeProfile } from '../utils/profileStorage.js';

const EMPTY_FORM = { name: '', leetcode: '', codechef: '', codeforces: '' };

export function ProfileManagerModal({ open, onClose, profiles, onChangeProfiles, onLoadSample }) {
  const [meForm, setMeForm] = useState(EMPTY_FORM);
  const [newComp, setNewComp] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (profiles?.me) {
      setMeForm({
        name: profiles.me.name || 'Me',
        leetcode: profiles.me.handles?.leetcode || '',
        codechef: profiles.me.handles?.codechef || '',
        codeforces: profiles.me.handles?.codeforces || '',
      });
    }
    setError('');
    setNotice('');
  }, [profiles, open]);

  if (!open) return null;

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 2500);
  };

  const handleSaveMe = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const nextMe = sanitizeProfile({
        name: meForm.name.trim() || 'Me',
        handles: {
          leetcode: meForm.leetcode.trim(),
          codechef: meForm.codechef.trim(),
          codeforces: meForm.codeforces.trim(),
        },
      }, { isMe: true });
      await onChangeProfiles({ ...profiles, isSample: false, me: nextMe });
      flash('Saved your profile handles (stored in your browser).');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddCompetitor = async (e) => {
    e.preventDefault();
    if (!newComp.name.trim()) {
      setError('Please enter a competitor name.');
      return;
    }
    if ((profiles?.competitors?.length || 0) >= 10) {
      setError('Up to 10 competitors can be compared at once.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const added = sanitizeProfile({
        name: newComp.name.trim(),
        handles: {
          leetcode: newComp.leetcode.trim(),
          codechef: newComp.codechef.trim(),
          codeforces: newComp.codeforces.trim(),
        },
      }, { isMe: false });
      await onChangeProfiles({
        ...profiles,
        isSample: false,
        competitors: [...(profiles?.competitors || []), added],
      });
      setNewComp(EMPTY_FORM);
      flash('Added competitor.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (comp) => {
    setEditingId(comp.id);
    setEditForm({
      name: comp.name || '',
      leetcode: comp.handles?.leetcode || '',
      codechef: comp.handles?.codechef || '',
      codeforces: comp.handles?.codeforces || '',
    });
  };

  const handleSaveEdit = async (id) => {
    if (!editForm.name.trim()) {
      setError('Name cannot be empty.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const updated = sanitizeProfile({
        id,
        name: editForm.name.trim(),
        handles: {
          leetcode: editForm.leetcode.trim(),
          codechef: editForm.codechef.trim(),
          codeforces: editForm.codeforces.trim(),
        },
      }, { isMe: false });
      const nextComps = (profiles?.competitors || []).map((c) => (c.id === id ? updated : c));
      await onChangeProfiles({ ...profiles, isSample: false, competitors: nextComps });
      setEditingId(null);
      flash('Updated competitor.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id) => {
    setBusy(true);
    setError('');
    try {
      const nextComps = (profiles?.competitors || []).filter((c) => c.id !== id);
      await onChangeProfiles({ ...profiles, competitors: nextComps });
      flash('Removed competitor.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLoadSample = async () => {
    setBusy(true);
    setError('');
    try {
      await onLoadSample();
      flash('Loaded sample real public handles.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleClearAll = async () => {
    setBusy(true);
    setError('');
    try {
      await onChangeProfiles(structuredClone(EMPTY_PROFILES));
      flash('Cleared all handles.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="panel w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Manage Accounts & Competitors</h2>
            <p className="text-xs text-muted mt-0.5">
              Handles are saved privately in your browser (not shared with other visitors). Passwords are never requested.
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-elevated hover:text-ink transition">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-6">
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
            </div>
          )}
          {notice && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300 flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0" /> {notice}
            </div>
          )}

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-elevated/70 border border-line px-3.5 py-2.5">
            <span className="text-xs text-muted">
              Want to preview live data before entering your handles?
            </span>
            <div className="flex items-center gap-2">
              <button onClick={handleLoadSample} disabled={busy} className="btn-secondary text-xs py-1.5 px-2.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" /> Load Sample Public Handles
              </button>
              <button onClick={handleClearAll} disabled={busy} className="btn-secondary text-xs py-1.5 px-2.5 text-rose-400">
                Clear All
              </button>
            </div>
          </div>

          {/* My Profile */}
          <form onSubmit={handleSaveMe} className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <User className="h-4 w-4 text-accent" /> My Accounts
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="text-[11px] font-medium text-muted block mb-1">Display Name</label>
                <input
                  className="input-field"
                  value={meForm.name}
                  onChange={(e) => setMeForm({ ...meForm, name: e.target.value })}
                  placeholder="Me"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-amber-400 block mb-1">LeetCode Username</label>
                <input
                  className="input-field font-mono text-xs"
                  value={meForm.leetcode}
                  onChange={(e) => setMeForm({ ...meForm, leetcode: e.target.value })}
                  placeholder="e.g. neal_wu"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-orange-400 block mb-1">CodeChef Username</label>
                <input
                  className="input-field font-mono text-xs"
                  value={meForm.codechef}
                  onChange={(e) => setMeForm({ ...meForm, codechef: e.target.value })}
                  placeholder="e.g. gennady.korotkevich"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-blue-400 block mb-1">Codeforces Handle</label>
                <input
                  className="input-field font-mono text-xs"
                  value={meForm.codeforces}
                  onChange={(e) => setMeForm({ ...meForm, codeforces: e.target.value })}
                  placeholder="e.g. tourist"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={busy} className="btn-primary text-xs py-1.5 px-3">
                <Check className="h-3.5 w-3.5" /> Save My Handles
              </button>
            </div>
          </form>

          {/* Existing Competitors */}
          <div className="space-y-3 border-t border-line pt-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Users className="h-4 w-4 text-emerald-400" /> Competitors ({profiles?.competitors?.length || 0})
            </div>

            {(!profiles?.competitors || profiles.competitors.length === 0) ? (
              <p className="rounded-lg border border-dashed border-line px-4 py-5 text-center text-xs text-subtle">
                No competitors added yet. Use the form below to add someone to compare with.
              </p>
            ) : (
              <div className="space-y-2.5">
                {profiles.competitors.map((comp) => {
                  const isEditing = editingId === comp.id;
                  if (isEditing) {
                    return (
                      <div key={comp.id} className="rounded-lg border border-accent/40 bg-elevated/60 p-3 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          <input
                            className="input-field text-xs"
                            value={editForm.name}
                            onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                            placeholder="Name"
                          />
                          <input
                            className="input-field font-mono text-xs"
                            value={editForm.leetcode}
                            onChange={(e) => setEditForm({ ...editForm, leetcode: e.target.value })}
                            placeholder="LeetCode"
                          />
                          <input
                            className="input-field font-mono text-xs"
                            value={editForm.codechef}
                            onChange={(e) => setEditForm({ ...editForm, codechef: e.target.value })}
                            placeholder="CodeChef"
                          />
                          <input
                            className="input-field font-mono text-xs"
                            value={editForm.codeforces}
                            onChange={(e) => setEditForm({ ...editForm, codeforces: e.target.value })}
                            placeholder="Codeforces"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button onClick={() => setEditingId(null)} className="btn-secondary text-xs py-1 px-2.5">
                            Cancel
                          </button>
                          <button onClick={() => handleSaveEdit(comp.id)} disabled={busy} className="btn-primary text-xs py-1 px-2.5">
                            Save
                          </button>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={comp.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-canvas/60 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-ink">{comp.name}</div>
                        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs font-mono text-muted">
                          <span>LC: <strong className="text-amber-400">{comp.handles?.leetcode || '—'}</strong></span>
                          <span>CC: <strong className="text-orange-400">{comp.handles?.codechef || '—'}</strong></span>
                          <span>CF: <strong className="text-blue-400">{comp.handles?.codeforces || '—'}</strong></span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => startEdit(comp)}
                          disabled={busy}
                          className="rounded-md p-1.5 text-muted hover:text-ink hover:bg-elevated transition"
                          title="Edit competitor"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(comp.id)}
                          disabled={busy}
                          className="rounded-md p-1.5 text-muted hover:text-rose-400 hover:bg-rose-500/10 transition"
                          title="Remove competitor"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Add Competitor Form */}
            <form onSubmit={handleAddCompetitor} className="rounded-lg border border-dashed border-line bg-elevated/30 p-3.5 space-y-3">
              <div className="text-xs font-semibold text-ink">Add New Competitor</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <input
                  className="input-field text-xs"
                  value={newComp.name}
                  onChange={(e) => setNewComp({ ...newComp, name: e.target.value })}
                  placeholder="Name (required)"
                />
                <input
                  className="input-field font-mono text-xs"
                  value={newComp.leetcode}
                  onChange={(e) => setNewComp({ ...newComp, leetcode: e.target.value })}
                  placeholder="LeetCode username"
                />
                <input
                  className="input-field font-mono text-xs"
                  value={newComp.codechef}
                  onChange={(e) => setNewComp({ ...newComp, codechef: e.target.value })}
                  placeholder="CodeChef username"
                />
                <input
                  className="input-field font-mono text-xs"
                  value={newComp.codeforces}
                  onChange={(e) => setNewComp({ ...newComp, codeforces: e.target.value })}
                  placeholder="Codeforces handle"
                />
              </div>
              <div className="flex justify-end">
                <button type="submit" disabled={busy} className="btn-primary text-xs py-1.5 px-3">
                  <Plus className="h-3.5 w-3.5" /> Add Competitor
                </button>
              </div>
            </form>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3 bg-elevated/40">
          <button onClick={onClose} className="btn-secondary text-xs">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
