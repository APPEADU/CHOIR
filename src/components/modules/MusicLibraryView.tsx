import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Plus,
  Search,
  FileText,
  Headphones,
  Video,
  Trash2,
  BookOpen,
  Upload,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  X,
} from 'lucide-react';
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

const MAX_PDF_BYTES = 5 * 1024 * 1024; // 5 MB
const CHUNK_SIZE = 500_000; // 500 KB base64 text per chunk (safely under Firestore 1 MiB limit)
const MAX_CHUNKS = 20;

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

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read the selected PDF file.'));
    reader.readAsDataURL(file);
  });
}

function base64ToPdfBlobUrl(base64: string): string {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'application/pdf' });
  return URL.createObjectURL(blob);
}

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

  // PDF upload state (Add modal)
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfError, setPdfError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // PDF viewer/download state (Detail modal)
  const [pdfBlobUrl, setPdfBlobUrl] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfLoadError, setPdfLoadError] = useState('');
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const q = isStaff
        ? query(collection(db, 'musicResources'), limit(200))
        : query(collection(db, 'musicResources'), where('approved', '==', true), limit(200));
      const snap = await getDocs(q);
      setSongs(
        snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MusicResource, 'id'>) }))
          .sort((a, b) => a.title.localeCompare(b.title))
      );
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

  // Revoke any active object URL when switching songs or unmounting
  useEffect(() => {
    return () => {
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    };
  }, [pdfBlobUrl]);

  const resetAddModal = () => {
    setModalOpen(false);
    setForm(BLANK);
    setPdfFile(null);
    setPdfError('');
    setDragActive(false);
    setUploadStatus('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const closeDetailModal = () => {
    setSelected(null);
    if (pdfBlobUrl) {
      URL.revokeObjectURL(pdfBlobUrl);
      setPdfBlobUrl('');
    }
    setPdfLoadError('');
    setShowPdfPreview(false);
  };

  const validateAndSetPdf = (file: File | null) => {
    setPdfError('');
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setPdfError('Please select a valid PDF file (.pdf).');
      return;
    }
    if (file.size === 0) {
      setPdfError('The selected PDF file appears to be empty.');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setPdfError('PDF file is too large. Please upload a file of 5 MB or smaller, or paste an external link below.');
      return;
    }
    setPdfFile(file);
  };

  const filtered = songs.filter((s) => {
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      s.title.toLowerCase().includes(q) ||
      s.composer.toLowerCase().includes(q) ||
      (s.language || '').toLowerCase().includes(q) ||
      (s.scoreFileName || '').toLowerCase().includes(q);
    const matchCat = categoryFilter === 'All' || s.category === categoryFilter;
    return matchSearch && matchCat;
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setPdfError('');

    const docId = safeDocId('mus');
    const writtenChunkIds: string[] = [];

    try {
      let scoreMeta: Partial<MusicResource> = {};

      if (pdfFile) {
        setUploadStatus('Reading PDF...');
        const base64 = await readFileAsBase64(pdfFile);
        const chunks: string[] = [];
        for (let i = 0; i < base64.length; i += CHUNK_SIZE) {
          chunks.push(base64.slice(i, i + CHUNK_SIZE));
        }
        if (chunks.length === 0 || chunks.length > MAX_CHUNKS) {
          setPdfError('This PDF exceeds the upload limit. Please compress it or paste an external PDF URL below.');
          setSaving(false);
          setUploadStatus('');
          return;
        }

        // Write chunks before parent doc so readers never see a song with missing PDF data
        for (let i = 0; i < chunks.length; i += 1) {
          setUploadStatus(`Uploading PDF (${i + 1}/${chunks.length})...`);
          const chunkId = `chunk_${String(i).padStart(3, '0')}`;
          await setDoc(doc(db, 'musicResources', docId, 'scoreChunks', chunkId), {
            index: i,
            data: chunks[i],
          });
          writtenChunkIds.push(chunkId);
        }

        scoreMeta = {
          scoreFileName: pdfFile.name.slice(0, 200),
          scoreFileSize: pdfFile.size,
          scoreChunkCount: chunks.length,
          scoreMimeType: 'application/pdf',
        };
      }

      setUploadStatus('Saving song...');
      const payload: Record<string, unknown> = {
        ...form,
        scoreUrl: (form.scoreUrl || '').trim().slice(0, 500),
        audioUrl: (form.audioUrl || '').trim().slice(0, 500),
        videoUrl: (form.videoUrl || '').trim().slice(0, 500),
        ...scoreMeta,
        createdAt: new Date().toISOString(),
      };

      await setDoc(doc(db, 'musicResources', docId), payload);
      await logAudit(
        'Music Library',
        'Added Song',
        `${form.title} — ${form.composer}${pdfFile ? ` (PDF: ${pdfFile.name})` : ''}`,
        userAccount?.displayName
      );
      resetAddModal();
      notify(
        pdfFile ? 'Song and PDF sheet music added to library.' : 'Song added to digital music library.',
        'success'
      );
      await load();
    } catch (err) {
      // Clean up any chunks uploaded before a failure
      if (writtenChunkIds.length > 0) {
        await Promise.all(
          writtenChunkIds.map((cid) =>
            deleteDoc(doc(db, 'musicResources', docId, 'scoreChunks', cid)).catch(() => undefined)
          )
        );
      }
      handleFirestoreError(err, OperationType.WRITE, 'musicResources');
    } finally {
      setSaving(false);
      setUploadStatus('');
    }
  };

  const ensurePdfLoaded = async (song: MusicResource): Promise<string | null> => {
    if (pdfBlobUrl) return pdfBlobUrl;
    if (!song.scoreChunkCount || song.scoreChunkCount <= 0) return null;

    setPdfLoading(true);
    setPdfLoadError('');
    try {
      const snap = await getDocs(
        query(collection(db, 'musicResources', song.id, 'scoreChunks'), orderBy('index', 'asc'), limit(MAX_CHUNKS))
      );
      if (snap.empty) {
        setPdfLoadError('The PDF file could not be found. Please re-upload it.');
        return null;
      }
      const base64 = snap.docs
        .map((d) => d.data() as { index: number; data: string })
        .sort((a, b) => a.index - b.index)
        .map((c) => c.data)
        .join('');
      const url = base64ToPdfBlobUrl(base64);
      setPdfBlobUrl(url);
      return url;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `musicResources/${song.id}/scoreChunks`);
      return null;
    } finally {
      setPdfLoading(false);
    }
  };

  const handleTogglePreview = async (song: MusicResource) => {
    if (showPdfPreview) {
      setShowPdfPreview(false);
      return;
    }
    const url = await ensurePdfLoaded(song);
    if (url) setShowPdfPreview(true);
  };

  const handleDownloadPdf = async (song: MusicResource) => {
    const url = await ensurePdfLoaded(song);
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = song.scoreFileName || `${song.title.replace(/[^\w\s-]/g, '').trim() || 'sheet-music'}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleDelete = async (s: MusicResource) => {
    try {
      if (s.scoreChunkCount && s.scoreChunkCount > 0) {
        const chunkSnap = await getDocs(
          query(collection(db, 'musicResources', s.id, 'scoreChunks'), limit(MAX_CHUNKS))
        );
        if (!chunkSnap.empty) {
          const batch = writeBatch(db);
          chunkSnap.docs.forEach((c) => batch.delete(c.ref));
          batch.delete(doc(db, 'musicResources', s.id));
          await batch.commit();
        } else {
          await deleteDoc(doc(db, 'musicResources', s.id));
        }
      } else {
        await deleteDoc(doc(db, 'musicResources', s.id));
      }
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
        actions={
          isStaff && (
            <PrimaryButton onClick={() => setModalOpen(true)}>
              <Plus className="w-3.5 h-3.5" /> Add Music Resource
            </PrimaryButton>
          )
        }
      />

      <div className="bg-gradient-to-r from-[#EFF5FF] via-[#F8FAFF] to-[#FBF7EE] border border-blue-200/80 rounded-xl p-4 flex flex-col sm:flex-row gap-3 shadow-sm">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-blue-600 absolute left-3 top-2.5 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by song title, composer, or language..."
            className={`${inputClass} pl-9`}
          />
        </div>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={`${inputClass} sm:w-56`}>
          <option value="All">All Categories</option>
          {MUSIC_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-48 bg-slate-200 rounded-xl animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No Music Resources Found"
          description="The Choir Librarian and Music Director can upload approved songs, PDF sheet music, and lyrics here."
        />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((s, idx) => {
            const hasPdf = Boolean((s.scoreChunkCount && s.scoreChunkCount > 0) || s.scoreUrl);
            const cardThemes = [
              { surface: 'from-[#EFF6FF] via-[#F9FBFF] to-white border-blue-200/80', bar: 'from-[#1D4ED8] to-[#3B82F6]', accent: 'text-blue-700' },
              { surface: 'from-[#F5F3FF] via-[#FAF9FF] to-white border-violet-200/80', bar: 'from-[#6D28D9] to-[#8B5CF6]', accent: 'text-violet-700' },
              { surface: 'from-[#ECFDF5] via-[#F5FDF9] to-white border-emerald-200/80', bar: 'from-[#059669] to-[#10B981]', accent: 'text-emerald-700' },
              { surface: 'from-[#FFFBEB] via-[#FFFDF5] to-white border-amber-200/80', bar: 'from-[#B4842E] to-[#F59E0B]', accent: 'text-amber-700' },
              { surface: 'from-[#F0FDFA] via-[#F7FEFC] to-white border-teal-200/80', bar: 'from-[#0F766E] to-[#14B8A6]', accent: 'text-teal-700' },
              { surface: 'from-[#FFF1F2] via-[#FFF8F9] to-white border-rose-200/80', bar: 'from-[#BE123C] to-[#FB7185]', accent: 'text-rose-700' },
            ];
            const theme = cardThemes[idx % cardThemes.length];
            return (
              <div key={s.id} className={`bg-gradient-to-br ${theme.surface} border rounded-xl overflow-hidden shadow-sm flex flex-col justify-between`}>
                <div className={`h-1.5 bg-gradient-to-r ${theme.bar}`} />
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className={`font-semibold ${theme.accent}`}>
                        {s.category} · {s.language || 'English'}
                      </span>
                      <TextStatus status={s.approved ? 'Approved' : 'Pending'} />
                    </div>
                    <h3 className="text-xl font-serif font-semibold text-slate-900">{s.title}</h3>
                    <div className="text-xs font-medium text-slate-700 mt-0.5">{s.composer}</div>
                    <div className="text-xs text-slate-600 mt-2">
                      Arrangement: <span className="font-medium text-slate-800">{s.voiceArrangements || 'SATB'}</span> · Level: {s.difficulty || 'Intermediate'}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-slate-200/70">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        onClick={() => {
                          setSelected(s);
                          setShowPdfPreview(false);
                          setPdfLoadError('');
                        }}
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${theme.accent} hover:underline cursor-pointer`}
                      >
                        <BookOpen className="w-3.5 h-3.5 shrink-0" /> View Lyrics & Files
                      </button>
                      {hasPdf && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <FileText className="w-3 h-3 shrink-0" /> PDF
                        </span>
                      )}
                    </div>
                    {isStaff && (
                      <button
                        onClick={() => handleDelete(s)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 hover:text-rose-800 cursor-pointer"
                        title="Delete song"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => (!saving ? resetAddModal() : undefined)} title="Add Music Resource">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className={labelClass}>Song Title *</label>
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Composer / Arranger *</label>
              <input required value={form.composer} onChange={(e) => setForm({ ...form, composer: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputClass}>
                {MUSIC_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Language</label>
              <input
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
                placeholder="English, Twi, Ga..."
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Difficulty</label>
              <select
                value={form.difficulty}
                onChange={(e) => setForm({ ...form, difficulty: e.target.value as MusicResource['difficulty'] })}
                className={inputClass}
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Voice Arrangements</label>
              <input
                value={form.voiceArrangements}
                onChange={(e) => setForm({ ...form, voiceArrangements: e.target.value })}
                placeholder="SATB + Organ"
                className={inputClass}
              />
            </div>

            {/* PDF Upload Area */}
            <div className="sm:col-span-2">
              <label className={labelClass}>Upload Sheet Music (PDF)</label>
              {pdfFile ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="w-5 h-5 text-emerald-700 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">{pdfFile.name}</div>
                      <div className="text-[11px] text-emerald-700">{formatFileSize(pdfFile.size)} · Ready to upload</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setPdfFile(null);
                      setPdfError('');
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-red-600 cursor-pointer disabled:opacity-50"
                  >
                    <X className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
              ) : (
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    validateAndSetPdf(e.dataTransfer.files?.[0] || null);
                  }}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center cursor-pointer transition-colors ${
                    dragActive
                      ? 'border-[#122B56] bg-[#E8EEF7]'
                      : 'border-slate-300 bg-[#F4F7FB]/60 hover:border-[#122B56] hover:bg-[#F4F7FB]'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="sr-only"
                    onChange={(e) => validateAndSetPdf(e.target.files?.[0] || null)}
                  />
                  <Upload className="w-5 h-5 text-[#122B56] pointer-events-none" />
                  <span className="text-sm font-medium text-[#122B56] pointer-events-none">
                    Click to upload PDF or drag and drop
                  </span>
                  <span className="text-[11px] text-slate-500 pointer-events-none">
                    Sheet music, choir score, or hymn booklet (.pdf, max 5 MB)
                  </span>
                </label>
              )}
              {pdfError && <p className="mt-1.5 text-xs text-red-600">{pdfError}</p>}
            </div>

            <div>
              <label className={labelClass}>PDF Score URL (Optional)</label>
              <input
                value={form.scoreUrl}
                onChange={(e) => setForm({ ...form, scoreUrl: e.target.value })}
                placeholder="https://..."
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Audio Recording URL</label>
              <input
                value={form.audioUrl}
                onChange={(e) => setForm({ ...form, audioUrl: e.target.value })}
                placeholder="https://..."
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Video URL</label>
              <input
                value={form.videoUrl}
                onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                placeholder="https://youtube.com/..."
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Lyrics</label>
              <textarea rows={5} value={form.lyrics} onChange={(e) => setForm({ ...form, lyrics: e.target.value })} className={inputClass} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input type="checkbox" checked={form.approved} onChange={(e) => setForm({ ...form, approved: e.target.checked })} />
            Approve immediately for general choir member access
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton disabled={saving} onClick={resetAddModal}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> {uploadStatus || 'Saving...'}
                </>
              ) : (
                'Save Resource'
              )}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(selected)} onClose={closeDetailModal} title={selected?.title || ''}>
        {selected && (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-xl border border-blue-200/80 bg-gradient-to-br from-[#EFF6FF] to-white p-2.5">
                <dt className="text-[10px] uppercase tracking-wide font-semibold text-blue-700">Composer</dt>
                <dd className="font-semibold text-slate-900 mt-0.5 truncate">{selected.composer}</dd>
              </div>
              <div className="rounded-xl border border-violet-200/80 bg-gradient-to-br from-[#F5F3FF] to-white p-2.5">
                <dt className="text-[10px] uppercase tracking-wide font-semibold text-violet-700">Category</dt>
                <dd className="font-semibold text-slate-900 mt-0.5 truncate">{selected.category}</dd>
              </div>
              <div className="rounded-xl border border-emerald-200/80 bg-gradient-to-br from-[#ECFDF5] to-white p-2.5">
                <dt className="text-[10px] uppercase tracking-wide font-semibold text-emerald-700">Voices</dt>
                <dd className="font-semibold text-slate-900 mt-0.5 truncate">{selected.voiceArrangements || 'SATB'}</dd>
              </div>
              <div className="rounded-xl border border-amber-200/80 bg-gradient-to-br from-[#FFFBEB] to-white p-2.5">
                <dt className="text-[10px] uppercase tracking-wide font-semibold text-amber-700">Language</dt>
                <dd className="font-semibold text-slate-900 mt-0.5 truncate">{selected.language || 'English'}</dd>
              </div>
            </dl>

            {((selected.scoreChunkCount && selected.scoreChunkCount > 0) ||
              selected.scoreUrl ||
              selected.audioUrl ||
              selected.videoUrl) && (
              <div className="flex flex-wrap gap-2">
                {selected.scoreChunkCount && selected.scoreChunkCount > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={pdfLoading}
                      onClick={() => handleTogglePreview(selected)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#122B56] text-white rounded-lg hover:bg-[#1B3E7A] cursor-pointer disabled:opacity-60"
                    >
                      {pdfLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : showPdfPreview ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                      {showPdfPreview ? 'Hide PDF' : 'Preview PDF'}
                    </button>
                    <button
                      type="button"
                      disabled={pdfLoading}
                      onClick={() => handleDownloadPdf(selected)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F4F7FB] text-[#122B56] rounded-lg border border-slate-200 hover:bg-[#E8EEF7] cursor-pointer disabled:opacity-60"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PDF
                      {selected.scoreFileSize ? ` (${formatFileSize(selected.scoreFileSize)})` : ''}
                    </button>
                    {pdfBlobUrl && (
                      <a
                        href={pdfBlobUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F4F7FB] text-[#122B56] rounded-lg border border-slate-200 hover:bg-[#E8EEF7]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Open in Tab
                      </a>
                    )}
                  </>
                )}
                {selected.scoreUrl && (
                  <a
                    href={selected.scoreUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F4F7FB] text-[#122B56] rounded-lg border border-slate-200 hover:bg-[#E8EEF7]"
                  >
                    <FileText className="w-3.5 h-3.5" /> Open Sheet Music Link
                  </a>
                )}
                {selected.audioUrl && (
                  <a
                    href={selected.audioUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F4F7FB] text-[#122B56] rounded-lg border border-slate-200 hover:bg-[#E8EEF7]"
                  >
                    <Headphones className="w-3.5 h-3.5" /> Practice Audio
                  </a>
                )}
                {selected.videoUrl && (
                  <a
                    href={selected.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F4F7FB] text-[#122B56] rounded-lg border border-slate-200 hover:bg-[#E8EEF7]"
                  >
                    <Video className="w-3.5 h-3.5" /> Watch Video
                  </a>
                )}
              </div>
            )}

            {selected.scoreFileName && (
              <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-emerald-700" />
                Attached PDF: <span className="font-medium text-slate-700">{selected.scoreFileName}</span>
                {selected.scoreFileSize ? ` (${formatFileSize(selected.scoreFileSize)})` : ''}
              </div>
            )}

            {pdfLoadError && <p className="text-xs text-red-600">{pdfLoadError}</p>}

            {showPdfPreview && pdfBlobUrl && (
              <iframe
                title={selected.scoreFileName || `${selected.title} Sheet Music`}
                src={pdfBlobUrl}
                className="w-full h-[460px] rounded-lg border border-slate-200 bg-white"
              />
            )}

            <div className="bg-gradient-to-br from-[#FFFDF7] via-[#FBF9F5] to-[#F4F8FF] border border-amber-200/80 rounded-xl p-5 whitespace-pre-wrap font-serif text-base leading-relaxed text-slate-800 shadow-inner">
              {selected.lyrics || 'No lyrics entered for this song yet.'}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
