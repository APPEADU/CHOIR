import React, { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { Plus, Search, FileText, Headphones, Video, Trash2, BookOpen } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { MUSIC_CATEGORIES, ROLE_GROUPS } from '../../lib/constants';
import { MusicResource } from '../../types';
import { canAccess, logAudit, safeDocId } from '../../lib/utils';
import {
  EmptyState,
  Modal,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  TextStatus,
  inputClass,
  labelClass,
} from '../UI';

const BLANK: Omit<MusicResource, 'id'> = {
  title: '',
  composer: '',
  category: MUSIC_CATEGORIES[0],
  language: 'English',
  difficulty: 'Intermediate',
  voiceArrangements: 'SATB',
  lyrics: '',
  scoreUrl: '',
  audioUrl: '',
  videoUrl: '',
  approved: true,
};

export function MusicLibraryView() {
  const { userAccount, notify } = useApp();
  const isStaff = canAccess(userAccount?.role, ROLE_GROUPS.musicStaff);

  const [songs, setSongs] = useState<MusicResource[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [selected, setSelected] = useState<MusicResource | null>(null);
  const [form, setForm] = useState<Omit<MusicResource, 'id'>>(BLANK);

  const load = async () => {
    setLoading(true);
    try {
      const q = isStaff
        ? query(collection(db, 'musicResources'), limit(200))
        : query(collection(db, 'musicResources'), where('approved', '==', true), limit(200));
      const snap = await getDocs(q);
      setSongs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MusicResource, 'id'>) })).sort((a, b) => a.title.localeCompare(b.title)));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'musicResources');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStaff]);

  const filtered = songs.filter((s) => {
    const q = search.toLowerCase();
    const matchSearch = !q || s.title.toLowerCase().includes(q) || s.composer.toLowerCase().includes(q) || (s.language || '').toLowerCase().includes(q);
    const matchCat = categoryFilter === 'All' || s.category === categoryFilter;
    return matchSearch && matchCat;
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'musicResources', safeDocId('mus')), { ...form, createdAt: new Date().toISOString() });
      await logAudit('Music Library', 'Added Song', `${form.title} — ${form.composer}`, userAccount?.displayName);
      setModalOpen(false);
      setForm(BLANK);
      notify('Song added to digital music library.', 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'musicResources');
    }
  };

  const handleDelete = async (s: MusicResource) => {
    try {
      await deleteDoc(doc(db, 'musicResources', s.id));
      notify('Song removed.', 'info');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `musicResources/${s.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Digital Music Library"
        subtitle="Manage sacred hymns, anthems, Ghanaian choral arrangements, lyrics, scores, audio, and practice videos."
        actions={isStaff && <PrimaryButton onClick={() => setModalOpen(true)}><Plus className="w-3.5 h-3.5" /> Add Music Resource</PrimaryButton>}
      />

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by song title, composer, or language..." className={`${inputClass} pl-9`} />
        </div>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={`${inputClass} sm:w-56`}>
          <option value="All">All Categories</option>
          {MUSIC_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="h-48 bg-slate-200 rounded-xl animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState title="No Music Resources Found" description="The Choir Librarian and Music Director can upload approved songs and lyrics here." />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((s) => (
            <div key={s.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                  <span>{s.category} · {s.language || 'English'}</span>
                  <TextStatus status={s.approved ? 'Approved' : 'Pending'} />
                </div>
                <h3 className="text-xl font-serif font-semibold text-slate-900">{s.title}</h3>
                <div className="text-xs text-slate-600 mt-0.5">{s.composer}</div>
                <div className="text-xs text-slate-500 mt-2">
                  Arrangement: {s.voiceArrangements || 'SATB'} · Level: {s.difficulty || 'Intermediate'}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-slate-100">
                <button onClick={() => setSelected(s)} className="inline-flex items-center gap-1.5 text-xs font-medium text-[#122B56] hover:underline cursor-pointer">
                  <BookOpen className="w-3.5 h-3.5" /> View Lyrics & Files
                </button>
                {isStaff && (
                  <button onClick={() => handleDelete(s)} className="p-1.5 text-red-500 hover:text-red-700 cursor-pointer" title="Delete song">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Music Resource">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2"><label className={labelClass}>Song Title *</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputClass} /></div>
            <div><label className={labelClass}>Composer / Arranger *</label><input required value={form.composer} onChange={(e) => setForm({ ...form, composer: e.target.value })} className={inputClass} /></div>
            <div>
              <label className={labelClass}>Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputClass}>
                {MUSIC_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div><label className={labelClass}>Language</label><input value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} placeholder="English, Twi, Ga..." className={inputClass} /></div>
            <div>
              <label className={labelClass}>Difficulty</label>
              <select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value as MusicResource['difficulty'] })} className={inputClass}>
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
            <div className="sm:col-span-2"><label className={labelClass}>Voice Arrangements</label><input value={form.voiceArrangements} onChange={(e) => setForm({ ...form, voiceArrangements: e.target.value })} placeholder="SATB + Organ" className={inputClass} /></div>
            <div><label className={labelClass}>PDF Score URL</label><input value={form.scoreUrl} onChange={(e) => setForm({ ...form, scoreUrl: e.target.value })} placeholder="https://..." className={inputClass} /></div>
            <div><label className={labelClass}>Audio Recording URL</label><input value={form.audioUrl} onChange={(e) => setForm({ ...form, audioUrl: e.target.value })} placeholder="https://..." className={inputClass} /></div>
            <div className="sm:col-span-2"><label className={labelClass}>Video URL</label><input value={form.videoUrl} onChange={(e) => setForm({ ...form, videoUrl: e.target.value })} placeholder="https://youtube.com/..." className={inputClass} /></div>
            <div className="sm:col-span-2"><label className={labelClass}>Lyrics</label><textarea rows={5} value={form.lyrics} onChange={(e) => setForm({ ...form, lyrics: e.target.value })} className={inputClass} /></div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input type="checkbox" checked={form.approved} onChange={(e) => setForm({ ...form, approved: e.target.checked })} />
            Approve immediately for general choir member access
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton>
            <PrimaryButton type="submit">Save Resource</PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.title || ''}>
        {selected && (
          <div className="space-y-4">
            <div className="text-xs text-slate-500">
              {selected.composer} · {selected.category} · {selected.voiceArrangements} · {selected.language}
            </div>
            {(selected.scoreUrl || selected.audioUrl || selected.videoUrl) && (
              <div className="flex flex-wrap gap-2">
                {selected.scoreUrl && (
                  <a href={selected.scoreUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F4F7FB] text-[#122B56] rounded-lg border border-slate-200 hover:bg-[#E8EEF7]">
                    <FileText className="w-3.5 h-3.5" /> Open Sheet Music
                  </a>
                )}
                {selected.audioUrl && (
                  <a href={selected.audioUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F4F7FB] text-[#122B56] rounded-lg border border-slate-200 hover:bg-[#E8EEF7]">
                    <Headphones className="w-3.5 h-3.5" /> Practice Audio
                  </a>
                )}
                {selected.videoUrl && (
                  <a href={selected.videoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F4F7FB] text-[#122B56] rounded-lg border border-slate-200 hover:bg-[#E8EEF7]">
                    <Video className="w-3.5 h-3.5" /> Watch Video
                  </a>
                )}
              </div>
            )}
            <div className="bg-[#FBF9F5] border border-slate-200 rounded-lg p-5 whitespace-pre-wrap font-serif text-base leading-relaxed text-slate-800">
              {selected.lyrics || 'No lyrics entered for this song yet.'}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
