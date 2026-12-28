import React, { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { Plus, Search, Trash2, Upload, Play, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { GALLERY_ALBUM_CATEGORIES, ROLE_GROUPS } from '../../lib/constants';
import { ArchiveItem, GalleryMedia, MemberDirectoryEntry } from '../../types';
import { canAccess, compressImageFile, formatDateGH, getYouTubeEmbedUrl, safeDocId, todayISO } from '../../lib/utils';
import { EmptyState, Modal, PageHeader, PrimaryButton, SafeImage, SecondaryButton, inputClass, labelClass } from '../UI';

/* ---------------- 1. MEMBERS' PHOTO GALLERY ---------------- */
export function MembersGalleryView() {
  const [entries, setEntries] = useState<MemberDirectoryEntry[]>([]);
  const [search, setSearch] = useState('');
  const [voice, setVoice] = useState('All');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const snap = await getDocs(query(collection(db, 'memberDirectory'), where('consentGallery', '==', true), limit(300)));
        setEntries(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MemberDirectoryEntry, 'id'>) })).sort((a, b) => a.fullName.localeCompare(b.fullName)));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const filtered = entries.filter((e) => {
    const q = search.toLowerCase();
    return (!q || e.fullName.toLowerCase().includes(q) || e.membershipId.toLowerCase().includes(q)) && (voice === 'All' || e.voiceCategory === voice);
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Members’ Photo Gallery"
        subtitle="Automatically synchronized with the Membership Register. Only consenting members are displayed."
      />
      <div className="bg-gradient-to-r from-[#EFF5FF] via-[#F8FAFF] to-[#FBF7EE] border border-blue-200/80 rounded-xl p-4 flex flex-col sm:flex-row gap-3 shadow-sm">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-blue-600 absolute left-3 top-2.5 pointer-events-none" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by member name or ID..." className={`${inputClass} pl-9`} />
        </div>
        <select value={voice} onChange={(e) => setVoice(e.target.value)} className={`${inputClass} sm:w-44`}>
          <option value="All">All Voice Parts</option>
          <option value="Soprano">Soprano</option>
          <option value="Alto">Alto</option>
          <option value="Tenor">Tenor</option>
          <option value="Bass">Bass</option>
        </select>
      </div>
      {loading ? <div className="h-48 bg-slate-200 rounded-xl animate-pulse" /> : filtered.length === 0 ? (
        <EmptyState title="No Member Photos Found" description="Update member profile photographs inside the Membership Register to display them here." />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
          {filtered.map((m) => {
            const voiceStyle =
              m.voiceCategory === 'Soprano'
                ? 'border-blue-200/80 from-[#EFF6FF] to-white text-blue-700'
                : m.voiceCategory === 'Alto'
                ? 'border-emerald-200/80 from-[#ECFDF5] to-white text-emerald-700'
                : m.voiceCategory === 'Tenor'
                ? 'border-amber-200/80 from-[#FFFBEB] to-white text-amber-700'
                : 'border-violet-200/80 from-[#F5F3FF] to-white text-violet-700';
            return (
              <div key={m.id} className={`bg-gradient-to-b ${voiceStyle} border rounded-xl overflow-hidden shadow-sm`}>
                <div className="aspect-square bg-slate-100">
                  <SafeImage src={m.photoUrl} alt={m.fullName} fallbackText={m.fullName} className="w-full h-full object-cover" />
                </div>
                <div className="p-3.5">
                  <div className="text-sm font-semibold text-slate-900 truncate">{m.fullName}</div>
                  <div className="text-xs font-semibold mt-0.5">{m.voiceCategory} · <span className="font-mono text-slate-600">{m.membershipId}</span></div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------------- 2. PERFORMANCE & EVENTS GALLERY ---------------- */
export function EventsGalleryView() {
  const { userAccount, notify } = useApp();
  const isStaff = canAccess(userAccount?.role, ROLE_GROUPS.galleryStaff);
  const [items, setItems] = useState<GalleryMedia[]>([]);
  const [filterType, setFilterType] = useState<'all' | 'photo' | 'video'>('all');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [form, setForm] = useState({ type: 'photo' as 'photo' | 'video', title: '', caption: '', url: '', date: todayISO(), venue: '', albumCategory: GALLERY_ALBUM_CATEGORIES[0] });

  const load = async () => {
    setLoading(true);
    try {
      const [phSnap, vSnap] = await Promise.all([
        getDocs(query(collection(db, 'galleryPhotos'), where('type', '==', 'photo'), limit(100))),
        getDocs(query(collection(db, 'galleryVideos'), where('type', '==', 'video'), limit(50))),
      ]);
      const combined = [
        ...phSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GalleryMedia, 'id'>) })),
        ...vSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GalleryMedia, 'id'>) })),
      ].sort((a, b) => b.date.localeCompare(a.date));
      setItems(combined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = items.filter((i) => filterType === 'all' || i.type === filterType);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageFile(file, 1000, 0.78);
      setForm((f) => ({ ...f, url }));
    } catch {
      notify('Could not process image.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const col = form.type === 'photo' ? 'galleryPhotos' : 'galleryVideos';
      await setDoc(doc(db, col, safeDocId(form.type === 'photo' ? 'ph' : 'vid')), {
        type: form.type,
        title: form.title.trim(),
        caption: form.caption.trim(),
        url: form.url.trim(),
        date: form.date,
        venue: form.venue.trim(),
        featuredOnHome: true,
      });
      setModalOpen(false);
      setForm({ type: 'photo', title: '', caption: '', url: '', date: todayISO(), venue: '', albumCategory: GALLERY_ALBUM_CATEGORIES[0] });
      notify('Gallery item published.', 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'galleryPhotos');
    }
  };

  const handleDelete = async (item: GalleryMedia) => {
    try {
      await deleteDoc(doc(db, item.type === 'photo' ? 'galleryPhotos' : 'galleryVideos', item.id));
      notify('Media item removed.', 'info');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, item.id);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Performance & Events Gallery"
        subtitle="Photographs and videos from Sabbath worship, concerts, festivals, outreach, and choir anniversaries."
        actions={
          <>
            <div className="inline-flex items-center gap-1 p-1 bg-white/15 border border-white/25 rounded-xl backdrop-blur-sm">
              {(['all', 'photo', 'video'] as const).map((t) => (
                <button key={t} onClick={() => setFilterType(t)} className={`px-3 py-1.5 text-xs font-semibold rounded-lg capitalize cursor-pointer transition-colors ${filterType === t ? 'bg-white text-[#12326B] shadow-sm' : 'text-blue-50 hover:bg-white/15'}`}>{t === 'all' ? 'All Media' : `${t}s`}</button>
              ))}
            </div>
            {isStaff && <PrimaryButton onClick={() => setModalOpen(true)}><Plus className="w-3.5 h-3.5" /> Add Media</PrimaryButton>}
          </>
        }
      />

      {loading ? <div className="h-48 bg-slate-200 rounded-xl animate-pulse" /> : filtered.length === 0 ? (
        <EmptyState title="No Gallery Media Yet" description="Upload event photographs or add YouTube/video links to showcase Moments With AESDAC Choir." />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((item, idx) => (
            <div key={item.id} className="bg-gradient-to-b from-white to-[#F4F8FF] border border-blue-200/80 rounded-xl overflow-hidden shadow-sm group">
              <button onClick={() => setLightboxIdx(idx)} className="w-full block aspect-[4/3] bg-slate-100 overflow-hidden cursor-pointer">
                {item.type === 'video' ? (
                  <div className="w-full h-full bg-gradient-to-br from-[#0A1833] via-[#12326B] to-[#1D4ED8] flex flex-col items-center justify-center text-white">
                    <Play className="w-10 h-10 text-[#FDE68A] mb-2" />
                    <span className="text-xs font-semibold">Play Recording</span>
                  </div>
                ) : (
                  <SafeImage src={item.url} alt={item.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                )}
              </button>
              <div className="p-4 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-blue-700">{formatDateGH(item.date)} {item.venue ? `· ${item.venue}` : ''}</div>
                  <div className="text-sm font-semibold text-slate-900 mt-0.5 truncate">{item.title}</div>
                  {item.caption && <p className="text-xs text-slate-600 mt-1 line-clamp-2">{item.caption}</p>}
                </div>
                {isStaff && (
                  <button onClick={() => handleDelete(item)} className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Upload Photo or Video">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div><label className={labelClass}>Media Type</label><select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as 'photo' | 'video' })} className={inputClass}><option value="photo">Photograph</option><option value="video">Video Recording</option></select></div>
            <div><label className={labelClass}>Date *</label><input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={inputClass} /></div>
          </div>
          <div><label className={labelClass}>Title *</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputClass} /></div>
          <div><label className={labelClass}>Venue</label><input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} className={inputClass} /></div>
          {form.type === 'photo' ? (
            <div>
              <label className={labelClass}>Upload Photo or Paste URL *</label>
              <div className="flex items-center gap-3 mb-2">
                <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                  <Upload className="w-3.5 h-3.5" /> Choose Image
                  <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
                </label>
                {form.url && <span className="text-xs text-emerald-700">Image ready</span>}
              </div>
              <input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="Or paste image URL" className={inputClass} required />
            </div>
          ) : (
            <div><label className={labelClass}>Video URL (YouTube or MP4) *</label><input required value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://youtube.com/watch?v=..." className={inputClass} /></div>
          )}
          <div><label className={labelClass}>Caption</label><textarea rows={2} value={form.caption} onChange={(e) => setForm({ ...form, caption: e.target.value })} className={inputClass} /></div>
          <div className="flex justify-end gap-2"><SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton><PrimaryButton type="submit">Publish Media</PrimaryButton></div>
        </form>
      </Modal>

      {lightboxIdx !== null && filtered[lightboxIdx] && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4" onClick={() => setLightboxIdx(null)}>
          <button onClick={() => setLightboxIdx(null)} className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white cursor-pointer"><X className="w-5 h-5" /></button>
          <button onClick={(e) => { e.stopPropagation(); setLightboxIdx((lightboxIdx - 1 + filtered.length) % filtered.length); }} className="absolute left-4 p-2 rounded-full bg-white/10 text-white cursor-pointer"><ChevronLeft className="w-6 h-6" /></button>
          <div className="max-w-4xl w-full text-center" onClick={(e) => e.stopPropagation()}>
            {filtered[lightboxIdx].type === 'video' ? (
              <div className="aspect-video bg-black rounded-lg overflow-hidden">
                {getYouTubeEmbedUrl(filtered[lightboxIdx].url) ? (
                  <iframe src={getYouTubeEmbedUrl(filtered[lightboxIdx].url) || ''} title={filtered[lightboxIdx].title} className="w-full h-full" allowFullScreen />
                ) : (
                  <video src={filtered[lightboxIdx].url} controls className="w-full h-full" />
                )}
              </div>
            ) : (
              <SafeImage src={filtered[lightboxIdx].url} alt={filtered[lightboxIdx].title} className="max-h-[75vh] mx-auto rounded-lg object-contain" />
            )}
            <div className="text-white mt-3 font-serif text-2xl">{filtered[lightboxIdx].title}</div>
          </div>
          <button onClick={(e) => { e.stopPropagation(); setLightboxIdx((lightboxIdx + 1) % filtered.length); }} className="absolute right-4 p-2 rounded-full bg-white/10 text-white cursor-pointer"><ChevronRight className="w-6 h-6" /></button>
        </div>
      )}
    </div>
  );
}

/* ---------------- 3. CHOIR HISTORY & ARCHIVES ---------------- */
export function ArchivesView() {
  const { userAccount, notify } = useApp();
  const isStaff = canAccess(userAccount?.role, ROLE_GROUPS.galleryStaff);
  const [items, setItems] = useState<ArchiveItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<Omit<ArchiveItem, 'id'>>({ year: String(new Date().getFullYear()), title: '', category: 'Milestone', description: '', imageUrl: '' });

  const load = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'archives'), where('year', '!=', ''), limit(150)));
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ArchiveItem, 'id'>) })).sort((a, b) => a.year.localeCompare(b.year)));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await compressImageFile(file, 900, 0.78);
      setForm((f) => ({ ...f, imageUrl: url }));
    } catch {
      notify('Invalid image.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'archives', safeDocId('arc')), form);
      setModalOpen(false);
      setForm({ year: String(new Date().getFullYear()), title: '', category: 'Milestone', description: '', imageUrl: '' });
      notify('Archive milestone recorded.', 'success');
      await load();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'archives');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Choir History & Archives"
        subtitle="Chronological preservation of founding photographs, former leaders, anniversaries, and institutional milestones."
        actions={isStaff && <PrimaryButton onClick={() => setModalOpen(true)}><Plus className="w-3.5 h-3.5" /> Add Archival Record</PrimaryButton>}
      />
      {loading ? <div className="h-48 bg-slate-200 rounded-xl animate-pulse" /> : items.length === 0 ? (
        <EmptyState title="No Archival Items Yet" description="Preserve the heritage of Ashongman Estate SDA Church Choir chronologically here." />
      ) : (
        <div className="space-y-6">
          {items.map((item, idx) => {
            const themes = [
              'from-[#FFFBEB] via-[#FFFDF5] to-white border-amber-200/80',
              'from-[#EFF6FF] via-[#F9FBFF] to-white border-blue-200/80',
              'from-[#ECFDF5] via-[#F5FDF9] to-white border-emerald-200/80',
            ];
            return (
              <div key={item.id} className={`bg-gradient-to-br ${themes[idx % themes.length]} border rounded-xl overflow-hidden shadow-sm grid md:grid-cols-12 items-stretch`}>
                {item.imageUrl && (
                  <div className="md:col-span-4 bg-slate-100 min-h-[190px]">
                    <SafeImage src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                  </div>
                )}
                <div className={`${item.imageUrl ? 'md:col-span-8' : 'md:col-span-12'} p-6 flex flex-col justify-center`}>
                  <div className="text-xs text-amber-700 font-semibold">
                    <span className="font-mono text-sm font-bold text-[#12326B]">{item.year}</span> · {item.category}
                  </div>
                  <h3 className="text-2xl font-serif font-semibold text-slate-900 mt-1">{item.title}</h3>
                  {item.description && <p className="text-sm text-slate-700 leading-relaxed mt-2">{item.description}</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Archival Milestone">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div><label className={labelClass}>Year *</label><input required value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} placeholder="1998" className={`${inputClass} font-mono`} /></div>
            <div><label className={labelClass}>Category</label><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputClass}>{['Founding Milestone', 'Milestone', 'Former Leader', 'Past Performance', 'Achievement', 'Institutional Document'].map((c) => <option key={c}>{c}</option>)}</select></div>
          </div>
          <div><label className={labelClass}>Title *</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputClass} /></div>
          <div>
            <label className={labelClass}>Archival Photograph</label>
            <label className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
              <Upload className="w-3.5 h-3.5" /> Upload Image
              <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
            </label>
            {form.imageUrl && <span className="text-xs text-emerald-700 ml-3">Uploaded</span>}
          </div>
          <div><label className={labelClass}>Historical Description</label><textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputClass} /></div>
          <div className="flex justify-end gap-2"><SecondaryButton onClick={() => setModalOpen(false)}>Cancel</SecondaryButton><PrimaryButton type="submit">Save Archive</PrimaryButton></div>
        </form>
      </Modal>
    </div>
  );
}
