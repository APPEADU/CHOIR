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
  Edit2,
  BookOpen,
  Upload,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Image as ImageIcon,
  Music2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { MUSIC_CATEGORIES, ROLE_GROUPS } from '../../lib/constants';
import { MusicResource, VoiceCategory } from '../../types';
import { canAccess, compressImageFile, logAudit, safeDocId } from '../../lib/utils';
import { InlineMediaPlayer, SATB_VOICES, VOICE_THEME, isSafeHttpUrl } from '../MediaPlayer';
import { LyricsDisplay, RichTextEditor, sanitizeLyricsHtml } from '../RichTextEditor';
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

const MAX_IMAGE_DATA_URL_LEN = 340_000;

const BLANK: Omit<MusicResource, 'id'> = {
  title: '',
  composer: '',
  category: MUSIC_CATEGORIES[0],
  language: 'English',
  difficulty: 'Intermediate',
  voiceArrangements: 'SATB',
  lyrics: '',
  scoreUrl: '',
  scoreImageUrl: '',
  scoreImageName: '',
  audioUrl: '',
  videoUrl: '',
  audioByVoice: {},
  videoByVoice: {},
  approved: true,
};

type MediaTab = 'Full' | VoiceCategory;

function cleanVoiceMap(
  raw?: Partial<Record<VoiceCategory, string>>
): Partial<Record<VoiceCategory, string>> {
  const cleaned: Partial<Record<VoiceCategory, string>> = {};
  if (!raw) return cleaned;
  for (const voice of SATB_VOICES) {
    const val = (raw[voice] || '').trim().slice(0, 500);
    if (val) cleaned[voice] = val;
  }
  return cleaned;
}

function getDefaultMediaTab(
  generalUrl: string | undefined,
  byVoice: Partial<Record<VoiceCategory, string>> | undefined,
  memberVoice?: VoiceCategory
): MediaTab {
  if (memberVoice && byVoice?.[memberVoice]) return memberVoice;
  if (generalUrl) return 'Full';
  const firstVoice = SATB_VOICES.find((v) => Boolean(byVoice?.[v]));
  return firstVoice || 'Full';
}

function countTracks(
  generalUrl: string | undefined,
  byVoice: Partial<Record<VoiceCategory, string>> | undefined
): number {
  let count = generalUrl && generalUrl.trim() ? 1 : 0;
  if (byVoice) {
    for (const v of SATB_VOICES) {
      if (byVoice[v] && byVoice[v]!.trim()) count += 1;
    }
  }
  return count;
}

async function compressSheetImage(file: File): Promise<string> {
  const attempts: Array<[number, number]> = [
    [1400, 0.82],
    [1200, 0.72],
    [1000, 0.64],
    [850, 0.56],
    [720, 0.5],
  ];
  let result = '';
  for (const [maxDim, quality] of attempts) {
    result = await compressImageFile(file, maxDim, quality);
    if (result.length <= MAX_IMAGE_DATA_URL_LEN) return result;
  }
  if (result.length > MAX_IMAGE_DATA_URL_LEN) {
    throw new Error('IMAGE_TOO_LARGE');
  }
  return result;
}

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
  const { userAccount, linkedMember, notify } = useApp();
  const isStaff = canAccess(userAccount?.role, ROLE_GROUPS.musicStaff);
  const memberVoice = linkedMember?.voiceCategory;

  const [songs, setSongs] = useState<MusicResource[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [voiceFilter, setVoiceFilter] = useState<'All' | 'MyVoice' | VoiceCategory>('All');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSong, setEditingSong] = useState<MusicResource | null>(null);
  const [selected, setSelected] = useState<MusicResource | null>(null);
  const [form, setForm] = useState<Omit<MusicResource, 'id'>>(BLANK);

  // PDF upload state (Add/Edit modal)
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [removeExistingPdf, setRemoveExistingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Picture upload state (Add/Edit modal)
  const [imageError, setImageError] = useState('');
  const [imageDragActive, setImageDragActive] = useState(false);
  const [processingImage, setProcessingImage] = useState(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  // SATB audio/video validation error
  const [mediaError, setMediaError] = useState('');

  // PDF, Image & Media viewer/download state (Detail modal)
  const [pdfBlobUrl, setPdfBlobUrl] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfLoadError, setPdfLoadError] = useState('');
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [showImagePreview, setShowImagePreview] = useState(true);
  const [activeAudioTab, setActiveAudioTab] = useState<MediaTab>('Full');
  const [activeVideoTab, setActiveVideoTab] = useState<MediaTab>('Full');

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

  const resetModal = () => {
    setModalOpen(false);
    setEditingSong(null);
    setForm(BLANK);
    setPdfFile(null);
    setRemoveExistingPdf(false);
    setPdfError('');
    setImageError('');
    setMediaError('');
    setDragActive(false);
    setImageDragActive(false);
    setUploadStatus('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (imageInputRef.current) imageInputRef.current.value = '';
  };

  const openAddModal = () => {
    setEditingSong(null);
    setForm({ ...BLANK, audioByVoice: {}, videoByVoice: {} });
    setPdfFile(null);
    setRemoveExistingPdf(false);
    setPdfError('');
    setImageError('');
    setMediaError('');
    setDragActive(false);
    setImageDragActive(false);
    setUploadStatus('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (imageInputRef.current) imageInputRef.current.value = '';
    setModalOpen(true);
  };

  const openEditModal = (song: MusicResource) => {
    setEditingSong(song);
    setForm({
      title: song.title,
      composer: song.composer,
      category: song.category,
      language: song.language || 'English',
      difficulty: song.difficulty || 'Intermediate',
      voiceArrangements: song.voiceArrangements || 'SATB',
      lyrics: song.lyrics || '',
      scoreUrl: song.scoreUrl || '',
      scoreImageUrl: song.scoreImageUrl || '',
      scoreImageName: song.scoreImageName || '',
      audioUrl: song.audioUrl || '',
      videoUrl: song.videoUrl || '',
      audioByVoice: { ...(song.audioByVoice || {}) },
      videoByVoice: { ...(song.videoByVoice || {}) },
      approved: Boolean(song.approved),
    });
    setPdfFile(null);
    setRemoveExistingPdf(false);
    setPdfError('');
    setImageError('');
    setMediaError('');
    setDragActive(false);
    setImageDragActive(false);
    setUploadStatus('');
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (imageInputRef.current) imageInputRef.current.value = '';
    setModalOpen(true);
  };

  const openSongDetail = (song: MusicResource) => {
    setSelected(song);
    setShowPdfPreview(false);
    setShowImagePreview(true);
    setPdfLoadError('');
    setActiveAudioTab(getDefaultMediaTab(song.audioUrl, song.audioByVoice, memberVoice));
    setActiveVideoTab(getDefaultMediaTab(song.videoUrl, song.videoByVoice, memberVoice));
  };

  const closeDetailModal = () => {
    setSelected(null);
    if (pdfBlobUrl) {
      URL.revokeObjectURL(pdfBlobUrl);
      setPdfBlobUrl('');
    }
    setPdfLoadError('');
    setShowPdfPreview(false);
    setShowImagePreview(true);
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
    setRemoveExistingPdf(false);
  };

  const validateAndSetImage = async (file: File | null) => {
    setImageError('');
    if (!file) return;
    const isImage = file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif)$/i.test(file.name);
    if (!isImage) {
      setImageError('Please select a valid picture file (JPG, PNG, or WebP).');
      return;
    }
    setProcessingImage(true);
    try {
      const dataUrl = await compressSheetImage(file);
      setForm((prev) => ({
        ...prev,
        scoreImageUrl: dataUrl,
        scoreImageName: file.name.slice(0, 200),
      }));
    } catch (err) {
      const msg = err instanceof Error && err.message === 'IMAGE_TOO_LARGE'
        ? 'Picture is still too large after compression. Please pick a smaller image.'
        : 'Could not process the selected image file.';
      setImageError(msg);
    } finally {
      setProcessingImage(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
    }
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
    const targetVoice = voiceFilter === 'MyVoice' ? memberVoice : voiceFilter === 'All' ? undefined : voiceFilter;
    const matchVoice =
      !targetVoice ||
      Boolean(s.audioByVoice?.[targetVoice] || s.videoByVoice?.[targetVoice]);
    return matchSearch && matchCat && matchVoice;
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || processingImage) return;
    setPdfError('');
    setImageError('');
    setMediaError('');

    const cleanedScoreUrl = (form.scoreUrl || '').trim().slice(0, 500);
    const cleanedAudioUrl = (form.audioUrl || '').trim().slice(0, 500);
    const cleanedVideoUrl = (form.videoUrl || '').trim().slice(0, 500);
    const cleanedAudioByVoice = cleanVoiceMap(form.audioByVoice);
    const cleanedVideoByVoice = cleanVoiceMap(form.videoByVoice);

    const urlsToValidate: Array<[string, string]> = [
      ['Sheet music URL', cleanedScoreUrl],
      ['Full choir audio URL', cleanedAudioUrl],
      ['Full choir video URL', cleanedVideoUrl],
      ...SATB_VOICES.map((v): [string, string] => [`${v} audio URL`, cleanedAudioByVoice[v] || '']),
      ...SATB_VOICES.map((v): [string, string] => [`${v} video URL`, cleanedVideoByVoice[v] || '']),
    ];
    for (const [label, value] of urlsToValidate) {
      if (value && !isSafeHttpUrl(value)) {
        setMediaError(`${label} must start with https:// or http://`);
        return;
      }
    }

    const sanitizedLyrics = form.lyrics ? sanitizeLyricsHtml(form.lyrics) : '';
    if (sanitizedLyrics.length > 20000) {
      setMediaError('Lyrics are too long after formatting (max 20,000 characters). Please shorten slightly.');
      return;
    }

    setSaving(true);
    const isEditing = Boolean(editingSong);
    const docId = editingSong ? editingSong.id : safeDocId('mus');
    const prevChunkCount = editingSong?.scoreChunkCount || 0;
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

        // Write new chunks before updating parent doc so readers never see missing PDF data
        for (let i = 0; i < chunks.length; i += 1) {
          setUploadStatus(`Uploading PDF (${i + 1}/${chunks.length})...`);
          const chunkId = `chunk_${String(i).padStart(3, '0')}`;
          await setDoc(doc(db, 'musicResources', docId, 'scoreChunks', chunkId), {
            index: i,
            data: chunks[i],
          });
          writtenChunkIds.push(chunkId);
        }

        // Remove any leftover trailing chunks from a larger previously uploaded PDF
        if (prevChunkCount > chunks.length) {
          const cleanupPromises: Promise<void>[] = [];
          for (let i = chunks.length; i < prevChunkCount; i += 1) {
            const oldChunkId = `chunk_${String(i).padStart(3, '0')}`;
            cleanupPromises.push(
              deleteDoc(doc(db, 'musicResources', docId, 'scoreChunks', oldChunkId)).catch(() => undefined)
            );
          }
          await Promise.all(cleanupPromises);
        }

        scoreMeta = {
          scoreFileName: pdfFile.name.slice(0, 200),
          scoreFileSize: pdfFile.size,
          scoreChunkCount: chunks.length,
          scoreMimeType: 'application/pdf',
        };
      } else if (isEditing && removeExistingPdf) {
        if (prevChunkCount > 0) {
          setUploadStatus('Removing old PDF...');
          const chunkSnap = await getDocs(
            query(collection(db, 'musicResources', docId, 'scoreChunks'), limit(MAX_CHUNKS))
          );
          if (!chunkSnap.empty) {
            await Promise.all(chunkSnap.docs.map((c) => deleteDoc(c.ref).catch(() => undefined)));
          }
        }
        scoreMeta = {
          scoreFileName: '',
          scoreFileSize: 0,
          scoreChunkCount: 0,
          scoreMimeType: '',
        };
      } else if (isEditing && editingSong) {
        scoreMeta = {
          ...(editingSong.scoreFileName ? { scoreFileName: editingSong.scoreFileName } : {}),
          ...(typeof editingSong.scoreFileSize === 'number' ? { scoreFileSize: editingSong.scoreFileSize } : {}),
          ...(typeof editingSong.scoreChunkCount === 'number' ? { scoreChunkCount: editingSong.scoreChunkCount } : {}),
          ...(editingSong.scoreMimeType ? { scoreMimeType: editingSong.scoreMimeType } : {}),
        };
      }

      const now = new Date().toISOString();
      setUploadStatus(isEditing ? 'Saving changes...' : 'Saving song...');
      const payload: Record<string, unknown> = {
        ...form,
        lyrics: sanitizedLyrics,
        scoreUrl: cleanedScoreUrl,
        scoreImageUrl: form.scoreImageUrl || '',
        scoreImageName: form.scoreImageUrl ? (form.scoreImageName || '').slice(0, 200) : '',
        audioUrl: cleanedAudioUrl,
        videoUrl: cleanedVideoUrl,
        audioByVoice: cleanedAudioByVoice,
        videoByVoice: cleanedVideoByVoice,
        ...scoreMeta,
        createdAt: editingSong?.createdAt || now,
        updatedAt: now,
        ...(editingSong?.isDemo ? { isDemo: true } : {}),
      };

      await setDoc(doc(db, 'musicResources', docId), payload);
      await logAudit(
        'Music Library',
        isEditing ? 'Updated Song' : 'Added Song',
        `${form.title} — ${form.composer}${pdfFile ? ` (PDF: ${pdfFile.name})` : ''}${
          form.scoreImageUrl ? ` (Image: ${form.scoreImageName || 'attached'})` : ''
        }`,
        userAccount?.displayName
      );
      const savedId = docId;
      resetModal();
      notify(
        isEditing
          ? 'Music resource updated.'
          : pdfFile || form.scoreImageUrl
            ? 'Song and sheet music added to library.'
            : 'Song added to digital music library.',
        'success'
      );
      await load();
      // Clear stale blob URL if currently viewed song was edited
      if (selected?.id === savedId) {
        closeDetailModal();
      }
    } catch (err) {
      // Only clean up newly written chunks on a brand-new song creation failure
      if (!isEditing && writtenChunkIds.length > 0) {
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
            <PrimaryButton onClick={openAddModal}>
              <Plus className="w-3.5 h-3.5" /> Add Music Resource
            </PrimaryButton>
          )
        }
      />

      <div className="bg-gradient-to-r from-[#EFF5FF] via-[#F8FAFF] to-[#FBF7EE] border border-blue-200/80 rounded-xl p-4 flex flex-col md:flex-row gap-3 shadow-sm">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-blue-600 absolute left-3 top-2.5 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by song title, composer, or language..."
            className={`${inputClass} pl-9`}
          />
        </div>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={`${inputClass} md:w-52`}>
          <option value="All">All Categories</option>
          {MUSIC_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={voiceFilter}
          onChange={(e) => setVoiceFilter(e.target.value as 'All' | 'MyVoice' | VoiceCategory)}
          className={`${inputClass} md:w-48`}
        >
          <option value="All">All Voices</option>
          {memberVoice && <option value="MyVoice">My Voice ({memberVoice})</option>}
          {SATB_VOICES.map((v) => (
            <option key={v} value={v}>
              {v} Tracks
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="h-48 bg-slate-200 rounded-xl animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No Music Resources Found"
          description={
            voiceFilter !== 'All'
              ? 'No songs have practice audio or video uploaded for the selected voice yet.'
              : 'The Choir Librarian and Music Director can upload approved songs, PDF sheet music, and lyrics here.'
          }
        />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((s, idx) => {
            const hasPdf = Boolean((s.scoreChunkCount && s.scoreChunkCount > 0) || s.scoreUrl);
            const hasImage = Boolean(s.scoreImageUrl);
            const audioCount = countTracks(s.audioUrl, s.audioByVoice);
            const videoCount = countTracks(s.videoUrl, s.videoByVoice);
            const myAudio = Boolean(memberVoice && s.audioByVoice?.[memberVoice]);
            const myVideo = Boolean(memberVoice && s.videoByVoice?.[memberVoice]);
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
                    {memberVoice && (myAudio || myVideo) && (
                      <div className={`mt-3 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold flex items-center justify-between gap-2 ${VOICE_THEME[memberVoice].badge}`}>
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <Music2 className="w-3.5 h-3.5 shrink-0" />
                          My Part ({memberVoice}): {[myAudio ? 'Audio' : '', myVideo ? 'Video' : ''].filter(Boolean).join(' & ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => openSongDetail(s)}
                          className="underline hover:opacity-80 shrink-0 cursor-pointer"
                        >
                          Play
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-slate-200/70">
                    <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                      <button
                        onClick={() => openSongDetail(s)}
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${theme.accent} hover:underline cursor-pointer`}
                      >
                        <BookOpen className="w-3.5 h-3.5 shrink-0" /> Open
                      </button>
                      {hasPdf && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700" title="PDF sheet music attached">
                          <FileText className="w-3 h-3 shrink-0" /> PDF
                        </span>
                      )}
                      {hasImage && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700" title="Sheet music picture attached">
                          <ImageIcon className="w-3 h-3 shrink-0" /> IMG
                        </span>
                      )}
                      {audioCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700" title={`${audioCount} audio track(s)`}>
                          <Headphones className="w-3 h-3 shrink-0" /> {audioCount}
                        </span>
                      )}
                      {videoCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700" title={`${videoCount} video recording(s)`}>
                          <Video className="w-3 h-3 shrink-0" /> {videoCount}
                        </span>
                      )}
                    </div>
                    {isStaff && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-50 hover:text-amber-900 cursor-pointer"
                          title="Edit song"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(s)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 hover:text-rose-800 cursor-pointer"
                          title="Delete song"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => (!saving ? resetModal() : undefined)}
        title={editingSong ? 'Edit Music Resource' : 'Add Music Resource'}
        maxWidth="max-w-2xl"
      >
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

            {/* Sheet Music Upload Columns: PDF & Picture */}
            <div className="sm:col-span-2 grid sm:grid-cols-2 gap-4">
              {/* Column 1: PDF Upload */}
              <div>
                <label className={labelClass}>Upload Sheet Music (PDF)</label>
                {pdfFile ? (
                  <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3 min-h-[132px]">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <FileText className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 break-words line-clamp-2">{pdfFile.name}</div>
                        <div className="text-[11px] text-emerald-700 mt-0.5">{formatFileSize(pdfFile.size)} · Ready to upload</div>
                      </div>
                    </div>
                    <div className="flex justify-end">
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
                  </div>
                ) : editingSong && !removeExistingPdf && editingSong.scoreChunkCount && editingSong.scoreChunkCount > 0 ? (
                  <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 px-3.5 py-3 min-h-[132px]">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <FileText className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 break-words line-clamp-2">
                          {editingSong.scoreFileName || 'Attached sheet music PDF'}
                        </div>
                        <div className="text-[11px] text-emerald-700 mt-0.5">
                          {editingSong.scoreFileSize ? `${formatFileSize(editingSong.scoreFileSize)} · ` : ''}Currently attached
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#122B56] bg-white border border-slate-200 rounded-lg hover:bg-blue-50 cursor-pointer">
                        <Upload className="w-3 h-3" /> Replace
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="application/pdf,.pdf"
                          className="sr-only"
                          onChange={(e) => validateAndSetPdf(e.target.files?.[0] || null)}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setRemoveExistingPdf(true)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-rose-600 hover:text-rose-800 cursor-pointer disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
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
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-3 py-5 min-h-[132px] text-center cursor-pointer transition-colors ${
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
                    <span className="text-xs font-semibold text-[#122B56] pointer-events-none">
                      Click or drop PDF
                    </span>
                    <span className="text-[11px] text-slate-500 pointer-events-none">
                      Sheet music score (.pdf, max 5 MB)
                    </span>
                  </label>
                )}
                {editingSong && removeExistingPdf && !pdfFile && (
                  <p className="mt-1 text-[11px] text-amber-700">
                    Existing PDF will be removed on save.{' '}
                    <button
                      type="button"
                      onClick={() => setRemoveExistingPdf(false)}
                      className="underline font-semibold cursor-pointer"
                    >
                      Undo
                    </button>
                  </p>
                )}
                {pdfError && <p className="mt-1.5 text-xs text-red-600">{pdfError}</p>}
              </div>

              {/* Column 2: Picture Upload */}
              <div>
                <label className={labelClass}>Upload Sheet Music Picture</label>
                {form.scoreImageUrl ? (
                  <div className="flex flex-col justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/50 p-2.5 min-h-[132px]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={form.scoreImageUrl}
                        alt={form.scoreImageName || 'Sheet music preview'}
                        className="w-16 h-16 object-cover rounded-lg border border-blue-200 bg-white shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 break-words line-clamp-2">
                          {form.scoreImageName || 'Sheet music picture'}
                        </div>
                        <div className="text-[11px] text-blue-700 mt-0.5">Picture attached</div>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#122B56] bg-white border border-slate-200 rounded-lg hover:bg-blue-50 cursor-pointer">
                        <Upload className="w-3 h-3" /> Replace
                        <input
                          ref={imageInputRef}
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => validateAndSetImage(e.target.files?.[0] || null)}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={saving || processingImage}
                        onClick={() => {
                          setForm((prev) => ({ ...prev, scoreImageUrl: '', scoreImageName: '' }));
                          setImageError('');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-rose-600 hover:text-rose-800 cursor-pointer disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setImageDragActive(true);
                    }}
                    onDragLeave={() => setImageDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setImageDragActive(false);
                      validateAndSetImage(e.dataTransfer.files?.[0] || null);
                    }}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-3 py-5 min-h-[132px] text-center cursor-pointer transition-colors ${
                      imageDragActive
                        ? 'border-blue-700 bg-blue-50'
                        : 'border-slate-300 bg-[#F4F7FB]/60 hover:border-blue-700 hover:bg-blue-50/40'
                    }`}
                  >
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => validateAndSetImage(e.target.files?.[0] || null)}
                    />
                    {processingImage ? (
                      <Loader2 className="w-5 h-5 text-blue-700 animate-spin pointer-events-none" />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-blue-700 pointer-events-none" />
                    )}
                    <span className="text-xs font-semibold text-blue-800 pointer-events-none">
                      {processingImage ? 'Optimizing picture...' : 'Click or drop picture'}
                    </span>
                    <span className="text-[11px] text-slate-500 pointer-events-none">
                      Photo of music sheet (JPG, PNG, WebP)
                    </span>
                  </label>
                )}
                {imageError && <p className="mt-1.5 text-xs text-red-600">{imageError}</p>}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass}>PDF Score URL (Optional)</label>
              <input
                value={form.scoreUrl}
                onChange={(e) => setForm({ ...form, scoreUrl: e.target.value })}
                placeholder="https://..."
                className={inputClass}
              />
            </div>

            {/* Audio Practice Tracks (Full Choir + SATB) */}
            <div className="sm:col-span-2 rounded-xl border border-indigo-200/80 bg-gradient-to-br from-[#EEF2FF]/70 via-white to-[#F8FAFF] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#122B56]">
                  <Headphones className="w-4 h-4 text-indigo-700" />
                  Audio Practice Tracks (Full Choir & SATB)
                </div>
                <span className="text-[11px] text-slate-500">MP3/M4A, Google Drive, or YouTube links</span>
              </div>
              <div>
                <label className={labelClass}>Full Choir / General Audio URL</label>
                <input
                  value={form.audioUrl}
                  onChange={(e) => setForm({ ...form, audioUrl: e.target.value })}
                  placeholder="https://... (Full SATB recording)"
                  className={inputClass}
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {SATB_VOICES.map((voice) => (
                  <div key={`audio-${voice}`}>
                    <label className={`flex items-center gap-1.5 text-xs font-semibold mb-1 ${VOICE_THEME[voice].text}`}>
                      <span className={`w-2 h-2 rounded-full ${VOICE_THEME[voice].dot}`} />
                      {voice} Audio URL
                    </label>
                    <input
                      value={form.audioByVoice?.[voice] || ''}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          audioByVoice: { ...(prev.audioByVoice || {}), [voice]: e.target.value },
                        }))
                      }
                      placeholder={`https://... (${voice} part)`}
                      className={inputClass}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Video Practice Recordings (Full Choir + SATB) */}
            <div className="sm:col-span-2 rounded-xl border border-rose-200/80 bg-gradient-to-br from-[#FFF1F2]/60 via-white to-[#FFF8F9] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#122B56]">
                  <Video className="w-4 h-4 text-rose-700" />
                  Video Practice Recordings (Full Choir & SATB)
                </div>
                <span className="text-[11px] text-slate-500">YouTube, Google Drive, or MP4 links</span>
              </div>
              <div>
                <label className={labelClass}>Full Choir / General Video URL</label>
                <input
                  value={form.videoUrl}
                  onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                  placeholder="https://youtube.com/... (Full choir video)"
                  className={inputClass}
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {SATB_VOICES.map((voice) => (
                  <div key={`video-${voice}`}>
                    <label className={`flex items-center gap-1.5 text-xs font-semibold mb-1 ${VOICE_THEME[voice].text}`}>
                      <span className={`w-2 h-2 rounded-full ${VOICE_THEME[voice].dot}`} />
                      {voice} Video URL
                    </label>
                    <input
                      value={form.videoByVoice?.[voice] || ''}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          videoByVoice: { ...(prev.videoByVoice || {}), [voice]: e.target.value },
                        }))
                      }
                      placeholder={`https://... (${voice} video)`}
                      className={inputClass}
                    />
                  </div>
                ))}
              </div>
            </div>

            {mediaError && (
              <div className="sm:col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {mediaError}
              </div>
            )}

            <div className="sm:col-span-2">
              <label className={labelClass}>Lyrics (Rich Text Editor)</label>
              <RichTextEditor
                key={modalOpen ? (editingSong?.id || 'new') : 'closed'}
                resetKey={modalOpen ? (editingSong?.id || 'new') : 'closed'}
                value={form.lyrics || ''}
                onChange={(html) => setForm((prev) => ({ ...prev, lyrics: html }))}
                maxLength={20000}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input type="checkbox" checked={form.approved} onChange={(e) => setForm({ ...form, approved: e.target.checked })} />
            Approve immediately for general choir member access
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <SecondaryButton disabled={saving} onClick={resetModal}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit" disabled={saving || processingImage}>
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> {uploadStatus || 'Saving...'}
                </>
              ) : editingSong ? (
                'Save Changes'
              ) : (
                'Save Resource'
              )}
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(selected)} onClose={closeDetailModal} title={selected?.title || ''} maxWidth="max-w-3xl">
        {selected && (() => {
          const hasAnyAudio = countTracks(selected.audioUrl, selected.audioByVoice) > 0;
          const hasAnyVideo = countTracks(selected.videoUrl, selected.videoByVoice) > 0;
          const myVoiceAudio = memberVoice ? selected.audioByVoice?.[memberVoice] : undefined;
          const myVoiceVideo = memberVoice ? selected.videoByVoice?.[memberVoice] : undefined;
          const currentAudioUrl =
            activeAudioTab === 'Full' ? selected.audioUrl : selected.audioByVoice?.[activeAudioTab];
          const currentVideoUrl =
            activeVideoTab === 'Full' ? selected.videoUrl : selected.videoByVoice?.[activeVideoTab];

          return (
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

              {/* Action Toolbar: Edit & Sheet Music */}
              {((selected.scoreChunkCount && selected.scoreChunkCount > 0) ||
                selected.scoreImageUrl ||
                selected.scoreUrl ||
                isStaff) && (
                <div className="flex flex-wrap gap-2">
                  {isStaff && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = selected;
                        closeDetailModal();
                        openEditModal(target);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-amber-50 text-amber-800 rounded-lg border border-amber-200 hover:bg-amber-100 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" /> Edit Resource
                    </button>
                  )}
                  {selected.scoreImageUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowImagePreview((v) => !v)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-700 text-white rounded-lg hover:bg-blue-800 cursor-pointer"
                      >
                        {showImagePreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        {showImagePreview ? 'Hide Picture' : 'Show Picture'}
                      </button>
                      <a
                        href={selected.scoreImageUrl}
                        download={
                          selected.scoreImageName ||
                          `${selected.title.replace(/[^\w\s-]/g, '').trim() || 'sheet-music'}.jpg`
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F4F7FB] text-[#122B56] rounded-lg border border-slate-200 hover:bg-[#E8EEF7]"
                      >
                        <Download className="w-3.5 h-3.5" /> Download Picture
                      </a>
                    </>
                  )}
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
                  {selected.scoreUrl && isSafeHttpUrl(selected.scoreUrl) && (
                    <a
                      href={selected.scoreUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F4F7FB] text-[#122B56] rounded-lg border border-slate-200 hover:bg-[#E8EEF7]"
                    >
                      <FileText className="w-3.5 h-3.5" /> Open Sheet Music Link
                    </a>
                  )}
                </div>
              )}

              {/* Highlighted My Voice Practice Card */}
              {memberVoice && (myVoiceAudio || myVoiceVideo) && (
                <div className={`rounded-xl border ${VOICE_THEME[memberVoice].border} bg-gradient-to-br ${VOICE_THEME[memberVoice].surface} p-4 space-y-3`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className={`flex items-center gap-2 text-xs font-semibold ${VOICE_THEME[memberVoice].text}`}>
                      <Music2 className="w-4 h-4 shrink-0" />
                      My Voice Practice — {memberVoice}
                    </div>
                    <span className="text-[11px] font-medium text-slate-600">
                      Linked to your registered voice
                    </span>
                  </div>
                  {myVoiceAudio && (
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-slate-700 flex items-center gap-1.5">
                        <Headphones className="w-3.5 h-3.5" /> {memberVoice} Audio Track
                      </div>
                      <InlineMediaPlayer
                        url={myVoiceAudio}
                        kind="audio"
                        title={`${selected.title} — ${memberVoice} Audio`}
                        compact
                      />
                    </div>
                  )}
                  {myVoiceVideo && (
                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-slate-700 flex items-center gap-1.5">
                        <Video className="w-3.5 h-3.5" /> {memberVoice} Video Recording
                      </div>
                      <InlineMediaPlayer
                        url={myVoiceVideo}
                        kind="video"
                        title={`${selected.title} — ${memberVoice} Video`}
                        compact
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Audio Section (Full Choir & SATB) */}
              {hasAnyAudio && (
                <div className="rounded-xl border border-indigo-200/80 bg-gradient-to-br from-[#EEF2FF]/50 via-white to-[#F8FAFF] p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#122B56]">
                    <Headphones className="w-4 h-4 text-indigo-700" />
                    Audio Practice Section (SATB)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['Full', ...SATB_VOICES] as MediaTab[]).map((tab) => {
                      const url = tab === 'Full' ? selected.audioUrl : selected.audioByVoice?.[tab];
                      const active = activeAudioTab === tab;
                      const isMine = memberVoice && tab === memberVoice;
                      const activeStyle =
                        tab === 'Full'
                          ? 'bg-[#122B56] text-white border-[#122B56]'
                          : VOICE_THEME[tab].activeTab;
                      const idleStyle =
                        tab === 'Full'
                          ? 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                          : VOICE_THEME[tab].idleTab;
                      return (
                        <button
                          key={`audio-tab-${tab}`}
                          type="button"
                          disabled={!url}
                          onClick={() => setActiveAudioTab(tab)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            active ? activeStyle : idleStyle
                          }`}
                        >
                          {tab === 'Full' ? 'Full Choir' : tab}
                          {isMine ? ' (You)' : ''}
                          {url && !active && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                tab === 'Full' ? 'bg-[#122B56]' : VOICE_THEME[tab].dot
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {currentAudioUrl ? (
                    <InlineMediaPlayer
                      url={currentAudioUrl}
                      kind="audio"
                      title={`${selected.title} — ${activeAudioTab === 'Full' ? 'Full Choir' : activeAudioTab} Audio`}
                    />
                  ) : (
                    <p className="text-xs text-slate-500">No audio uploaded for this part yet.</p>
                  )}
                </div>
              )}

              {/* Video Section (Full Choir & SATB) */}
              {hasAnyVideo && (
                <div className="rounded-xl border border-rose-200/80 bg-gradient-to-br from-[#FFF1F2]/50 via-white to-[#FFF8F9] p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#122B56]">
                    <Video className="w-4 h-4 text-rose-700" />
                    Video Practice Section (SATB)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['Full', ...SATB_VOICES] as MediaTab[]).map((tab) => {
                      const url = tab === 'Full' ? selected.videoUrl : selected.videoByVoice?.[tab];
                      const active = activeVideoTab === tab;
                      const isMine = memberVoice && tab === memberVoice;
                      const activeStyle =
                        tab === 'Full'
                          ? 'bg-[#122B56] text-white border-[#122B56]'
                          : VOICE_THEME[tab].activeTab;
                      const idleStyle =
                        tab === 'Full'
                          ? 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                          : VOICE_THEME[tab].idleTab;
                      return (
                        <button
                          key={`video-tab-${tab}`}
                          type="button"
                          disabled={!url}
                          onClick={() => setActiveVideoTab(tab)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            active ? activeStyle : idleStyle
                          }`}
                        >
                          {tab === 'Full' ? 'Full Choir' : tab}
                          {isMine ? ' (You)' : ''}
                          {url && !active && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                tab === 'Full' ? 'bg-[#122B56]' : VOICE_THEME[tab].dot
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {currentVideoUrl ? (
                    <InlineMediaPlayer
                      url={currentVideoUrl}
                      kind="video"
                      title={`${selected.title} — ${activeVideoTab === 'Full' ? 'Full Choir' : activeVideoTab} Video`}
                    />
                  ) : (
                    <p className="text-xs text-slate-500">No video uploaded for this part yet.</p>
                  )}
                </div>
              )}

              {(selected.scoreFileName || selected.scoreImageName) && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                  {selected.scoreFileName && (
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-emerald-700" />
                      Attached PDF: <span className="font-medium text-slate-700">{selected.scoreFileName}</span>
                      {selected.scoreFileSize ? ` (${formatFileSize(selected.scoreFileSize)})` : ''}
                    </span>
                  )}
                  {selected.scoreImageName && (
                    <span className="inline-flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-blue-700" />
                      Attached Picture: <span className="font-medium text-slate-700">{selected.scoreImageName}</span>
                    </span>
                  )}
                </div>
              )}

              {pdfLoadError && <p className="text-xs text-red-600">{pdfLoadError}</p>}

              {selected.scoreImageUrl && showImagePreview && (
                <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                  <img
                    src={selected.scoreImageUrl}
                    alt={selected.scoreImageName || `${selected.title} sheet music picture`}
                    className="w-full max-h-[520px] object-contain rounded-lg"
                  />
                </div>
              )}

              {showPdfPreview && pdfBlobUrl && (
                <iframe
                  title={selected.scoreFileName || `${selected.title} Sheet Music`}
                  src={pdfBlobUrl}
                  className="w-full h-[460px] rounded-lg border border-slate-200 bg-white"
                />
              )}

              <div className="bg-gradient-to-br from-[#FFFDF7] via-[#FBF9F5] to-[#F4F8FF] border border-amber-200/80 rounded-xl p-5 font-serif text-base leading-relaxed text-slate-800 shadow-inner">
                <LyricsDisplay lyrics={selected.lyrics} />
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
