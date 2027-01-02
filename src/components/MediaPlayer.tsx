import React from 'react';
import { ExternalLink, Headphones, Video } from 'lucide-react';
import { VoiceCategory } from '../types';
import { getYouTubeEmbedUrl } from '../lib/utils';

export const SATB_VOICES: VoiceCategory[] = ['Soprano', 'Alto', 'Tenor', 'Bass'];

export const VOICE_THEME: Record<
  VoiceCategory,
  {
    surface: string;
    border: string;
    text: string;
    dot: string;
    activeTab: string;
    idleTab: string;
    badge: string;
  }
> = {
  Soprano: {
    surface: 'from-[#EFF6FF] to-white',
    border: 'border-blue-200',
    text: 'text-blue-800',
    dot: 'bg-blue-600',
    activeTab: 'bg-blue-700 text-white border-blue-700',
    idleTab: 'bg-white text-blue-800 border-blue-200 hover:bg-blue-50',
    badge: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  Alto: {
    surface: 'from-[#ECFDF5] to-white',
    border: 'border-emerald-200',
    text: 'text-emerald-800',
    dot: 'bg-emerald-600',
    activeTab: 'bg-emerald-700 text-white border-emerald-700',
    idleTab: 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  Tenor: {
    surface: 'from-[#FFFBEB] to-white',
    border: 'border-amber-200',
    text: 'text-amber-800',
    dot: 'bg-amber-500',
    activeTab: 'bg-amber-600 text-white border-amber-600',
    idleTab: 'bg-white text-amber-800 border-amber-200 hover:bg-amber-50',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  Bass: {
    surface: 'from-[#F5F3FF] to-white',
    border: 'border-violet-200',
    text: 'text-violet-800',
    dot: 'bg-violet-600',
    activeTab: 'bg-violet-700 text-white border-violet-700',
    idleTab: 'bg-white text-violet-800 border-violet-200 hover:bg-violet-50',
    badge: 'bg-violet-50 text-violet-800 border-violet-200',
  },
};

/** Allow only safe http:// or https:// URLs before rendering links or embeds. */
export function isSafeHttpUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Convert standard YouTube / Shorts / Live URLs to embeddable iframe URLs. */
function resolveYouTubeEmbed(url: string): string | null {
  const existing = getYouTubeEmbedUrl(url);
  if (existing && isSafeHttpUrl(existing)) return existing;
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtube.com')) {
      const shortsMatch = u.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{6,})/);
      if (shortsMatch) return `https://www.youtube.com/embed/${shortsMatch[1]}`;
      const liveMatch = u.pathname.match(/^\/live\/([A-Za-z0-9_-]{6,})/);
      if (liveMatch) return `https://www.youtube.com/embed/${liveMatch[1]}`;
    }
  } catch {
    return null;
  }
  return null;
}

/** Convert Google Drive share links into embeddable /preview URLs. */
export function getGoogleDriveEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (!u.hostname.includes('drive.google.com')) return null;
    const fileMatch = u.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/);
    if (fileMatch) return `https://drive.google.com/file/d/${fileMatch[1]}/preview`;
    const idParam = u.searchParams.get('id');
    if (idParam && /^[A-Za-z0-9_-]+$/.test(idParam)) {
      return `https://drive.google.com/file/d/${idParam}/preview`;
    }
  } catch {
    return null;
  }
  return null;
}

function isDirectAudioUrl(url: string): boolean {
  try {
    const path = new URL(url).pathname.toLowerCase();
    return /\.(mp3|wav|ogg|m4a|aac|flac)$/.test(path);
  } catch {
    return false;
  }
}

function isDirectVideoUrl(url: string): boolean {
  try {
    const path = new URL(url).pathname.toLowerCase();
    return /\.(mp4|webm|mov|m4v|ogv)$/.test(path);
  } catch {
    return false;
  }
}

interface InlineMediaPlayerProps {
  url: string;
  kind: 'audio' | 'video';
  title: string;
  compact?: boolean;
}

export function InlineMediaPlayer({ url, kind, title, compact = false }: InlineMediaPlayerProps) {
  const trimmed = url.trim();
  if (!isSafeHttpUrl(trimmed)) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
        Invalid media link. Please update this resource with a valid https:// URL.
      </div>
    );
  }

  const ytEmbed = resolveYouTubeEmbed(trimmed);
  const driveEmbed = getGoogleDriveEmbedUrl(trimmed);
  const directAudio = kind === 'audio' && isDirectAudioUrl(trimmed);
  const directVideo = kind === 'video' && isDirectVideoUrl(trimmed);

  return (
    <div className="space-y-2">
      {directAudio ? (
        <audio controls preload="metadata" src={trimmed} className="w-full h-10" aria-label={title}>
          Your browser does not support inline audio playback.
        </audio>
      ) : directVideo ? (
        <video
          controls
          preload="metadata"
          src={trimmed}
          className={`w-full rounded-lg bg-slate-950 ${compact ? 'max-h-[240px]' : 'max-h-[360px]'}`}
          aria-label={title}
        >
          Your browser does not support inline video playback.
        </video>
      ) : ytEmbed ? (
        <div className="relative w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-950 aspect-video">
          <iframe
            src={ytEmbed}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="absolute inset-0 w-full h-full"
          />
        </div>
      ) : driveEmbed ? (
        <iframe
          src={driveEmbed}
          title={title}
          allow="autoplay; fullscreen"
          className={`w-full rounded-lg border border-slate-200 bg-white ${
            kind === 'audio' ? (compact ? 'h-24' : 'h-28') : compact ? 'h-56' : 'h-72'
          }`}
        />
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs text-slate-700 min-w-0">
            {kind === 'audio' ? (
              <Headphones className="w-4 h-4 text-[#122B56] shrink-0" />
            ) : (
              <Video className="w-4 h-4 text-[#122B56] shrink-0" />
            )}
            <span className="truncate font-medium">{title}</span>
          </div>
          <a
            href={trimmed}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#122B56] text-white rounded-lg hover:bg-[#1B3E7A] shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open {kind === 'audio' ? 'Audio' : 'Video'}
          </a>
        </div>
      )}

      {(directAudio || directVideo || ytEmbed || driveEmbed) && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
          <span className="truncate">{title}</span>
          <a
            href={trimmed}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#122B56] font-medium hover:underline shrink-0"
          >
            <ExternalLink className="w-3 h-3" /> Open externally
          </a>
        </div>
      )}
    </div>
  );
}
