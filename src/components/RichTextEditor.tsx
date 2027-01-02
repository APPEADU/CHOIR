import React, { useEffect, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Palette,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
} from 'lucide-react';

const ALLOWED_TAGS = [
  'p',
  'br',
  'div',
  'span',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'strike',
  'h1',
  'h2',
  'h3',
  'h4',
  'ul',
  'ol',
  'li',
  'blockquote',
  'font',
];

const COLOR_SWATCHES = [
  { label: 'Slate (Default)', value: '#1E293B' },
  { label: 'Soprano Blue', value: '#1D4ED8' },
  { label: 'Alto Emerald', value: '#047857' },
  { label: 'Tenor Gold', value: '#B45309' },
  { label: 'Bass Violet', value: '#6D28D9' },
  { label: 'Chorus Crimson', value: '#BE123C' },
];

const ALLOWED_COLOR_REGEX = /^(#[0-9a-fA-F]{3,6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))$/;
const ALLOWED_ALIGN_SET = new Set(['left', 'center', 'right', 'justify']);

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hasHtmlTags(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

/** Convert legacy plain-text lyrics or stored HTML into safe sanitized HTML for the editor. */
export function toSafeEditorHtml(raw?: string): string {
  if (!raw) return '';
  if (!hasHtmlTags(raw)) {
    return escapeHtml(raw).replace(/\r\n|\r|\n/g, '<br>');
  }
  return sanitizeLyricsHtml(raw);
}

/** Sanitize HTML strictly to safe formatting tags and safe inline color/align styles. */
export function sanitizeLyricsHtml(dirty: string): string {
  if (!dirty) return '';
  const cleaned = DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS,
    ALLOWED_ATTR: ['style', 'color', 'align'],
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'svg', 'img', 'a', 'form', 'input'],
  });

  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return cleaned;
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${cleaned}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  root.querySelectorAll('*').forEach((el) => {
    const rawStyle = el.getAttribute('style') || '';
    const safeStyles: string[] = [];
    if (rawStyle) {
      rawStyle.split(';').forEach((decl) => {
        const colonIdx = decl.indexOf(':');
        if (colonIdx === -1) return;
        const prop = decl.slice(0, colonIdx).trim().toLowerCase();
        const val = decl.slice(colonIdx + 1).trim();
        if (prop === 'color' && ALLOWED_COLOR_REGEX.test(val)) {
          safeStyles.push(`color: ${val}`);
        } else if (prop === 'text-align' && ALLOWED_ALIGN_SET.has(val.toLowerCase())) {
          safeStyles.push(`text-align: ${val.toLowerCase()}`);
        } else if (prop === 'font-weight' && /^(bold|normal|[4-7]00)$/.test(val.toLowerCase())) {
          safeStyles.push(`font-weight: ${val.toLowerCase()}`);
        } else if (prop === 'font-style' && /^(italic|normal)$/.test(val.toLowerCase())) {
          safeStyles.push(`font-style: ${val.toLowerCase()}`);
        } else if (prop === 'text-decoration' && /^(underline|line-through|none)$/.test(val.toLowerCase())) {
          safeStyles.push(`text-decoration: ${val.toLowerCase()}`);
        }
      });
    }

    const legacyColor = el.getAttribute('color');
    if (legacyColor && ALLOWED_COLOR_REGEX.test(legacyColor.trim()) && !safeStyles.some((s) => s.startsWith('color:'))) {
      safeStyles.push(`color: ${legacyColor.trim()}`);
    }
    const legacyAlign = el.getAttribute('align');
    if (legacyAlign && ALLOWED_ALIGN_SET.has(legacyAlign.trim().toLowerCase()) && !safeStyles.some((s) => s.startsWith('text-align:'))) {
      safeStyles.push(`text-align: ${legacyAlign.trim().toLowerCase()}`);
    }

    el.removeAttribute('color');
    el.removeAttribute('align');
    if (safeStyles.length > 0) {
      el.setAttribute('style', safeStyles.join('; '));
    } else {
      el.removeAttribute('style');
    }
  });

  return root.innerHTML;
}

/** Check whether sanitized HTML actually has visible text. */
export function hasVisibleLyrics(raw?: string): boolean {
  if (!raw) return false;
  if (!hasHtmlTags(raw)) return raw.trim().length > 0;
  const text = raw.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').trim();
  return text.length > 0;
}

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  resetKey?: string;
  maxLength?: number;
  placeholder?: string;
}

export function RichTextEditor({
  value,
  onChange,
  resetKey,
  maxLength = 20000,
  placeholder = 'Type or paste song lyrics here. Use the toolbar to bold Verse/Chorus labels, color voice cues (SATB), align text, or indent refrains.',
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const [showColors, setShowColors] = useState(false);
  const [isEmpty, setIsEmpty] = useState(!hasVisibleLyrics(value));

  // Hydrate contentEditable only when mounting or switching the edited record
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const safeHtml = toSafeEditorHtml(value);
    el.innerHTML = safeHtml;
    setIsEmpty(!hasVisibleLyrics(safeHtml));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const safe = sanitizeLyricsHtml(el.innerHTML);
    const empty = !hasVisibleLyrics(safe);
    setIsEmpty(empty);
    onChange(empty ? '' : safe);
  };

  const exec = (command: string, commandValue?: string) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(command, false, commandValue);
    emitChange();
  };

  const toggleHeading = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const block = (document.queryCommandValue('formatBlock') || '').toLowerCase();
    document.execCommand('formatBlock', false, block.includes('h3') ? 'p' : 'h3');
    emitChange();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const htmlData = e.clipboardData.getData('text/html');
    const textData = e.clipboardData.getData('text/plain');
    if (htmlData) {
      const safe = sanitizeLyricsHtml(htmlData);
      document.execCommand('insertHTML', false, safe);
    } else if (textData) {
      document.execCommand('insertText', false, textData);
    }
    emitChange();
  };

  const btnClass =
    'p-1.5 rounded-md text-slate-700 hover:bg-blue-100/80 hover:text-[#122B56] transition-colors cursor-pointer';

  const charCount = value.length;
  const overLimit = charCount > maxLength;

  return (
    <div className="rounded-xl border border-slate-300 bg-white overflow-hidden focus-within:border-[#122B56] focus-within:ring-2 focus-within:ring-[#122B56]/15 transition-all">
      {/* Toolbar */}
      <div className="relative flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-gradient-to-r from-[#F4F7FB] via-[#F9FBFF] to-[#FBF7EE] px-2 py-1.5">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('bold')}
          className={btnClass}
          title="Bold"
          aria-label="Bold"
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('italic')}
          className={btnClass}
          title="Italic"
          aria-label="Italic"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('underline')}
          className={btnClass}
          title="Underline"
          aria-label="Underline"
        >
          <Underline className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('strikeThrough')}
          className={btnClass}
          title="Strikethrough"
          aria-label="Strikethrough"
        >
          <Strikethrough className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-4 bg-slate-300 mx-1" aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={toggleHeading}
          className={btnClass}
          title="Section Heading (Verse / Chorus)"
          aria-label="Section heading"
        >
          <Heading3 className="w-3.5 h-3.5" />
        </button>

        <div className="relative">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setShowColors((v) => !v)}
            className={btnClass}
            title="Text Color (Voice Cues)"
            aria-label="Text color"
          >
            <Palette className="w-3.5 h-3.5" />
          </button>
          {showColors && (
            <div className="absolute left-0 top-full mt-1 z-20 flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch.value}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    exec('foreColor', swatch.value);
                    setShowColors(false);
                  }}
                  title={swatch.label}
                  aria-label={swatch.label}
                  className="w-5 h-5 rounded-full border border-slate-300 hover:scale-110 transition-transform cursor-pointer"
                  style={{ backgroundColor: swatch.value }}
                />
              ))}
            </div>
          )}
        </div>

        <span className="w-px h-4 bg-slate-300 mx-1" aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('justifyLeft')}
          className={btnClass}
          title="Align Left"
          aria-label="Align left"
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('justifyCenter')}
          className={btnClass}
          title="Align Center"
          aria-label="Align center"
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('justifyRight')}
          className={btnClass}
          title="Align Right"
          aria-label="Align right"
        >
          <AlignRight className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-4 bg-slate-300 mx-1" aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('insertUnorderedList')}
          className={btnClass}
          title="Bullet List"
          aria-label="Bullet list"
        >
          <List className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('insertOrderedList')}
          className={btnClass}
          title="Numbered List"
          aria-label="Numbered list"
        >
          <ListOrdered className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('formatBlock', 'blockquote')}
          className={btnClass}
          title="Indent Refrain / Chorus"
          aria-label="Indent refrain"
        >
          <Quote className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-4 bg-slate-300 mx-1" aria-hidden="true" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('undo')}
          className={btnClass}
          title="Undo"
          aria-label="Undo"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('redo')}
          className={btnClass}
          title="Redo"
          aria-label="Redo"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => exec('removeFormat')}
          className={btnClass}
          title="Clear Formatting"
          aria-label="Clear formatting"
        >
          <RemoveFormatting className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Editable Surface */}
      <div className="relative">
        {isEmpty && (
          <div className="pointer-events-none absolute inset-x-4 top-3 text-xs text-slate-400 leading-relaxed">
            {placeholder}
          </div>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={emitChange}
          onBlur={() => {
            setShowColors(false);
            emitChange();
          }}
          onPaste={handlePaste}
          className="min-h-[190px] max-h-[380px] overflow-y-auto px-4 py-3 text-sm font-serif leading-relaxed text-slate-900 outline-none [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-[#122B56] [&_h3]:mt-3 [&_h3]:mb-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-amber-400 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-slate-700 [&_blockquote]:my-1.5"
        />
      </div>

      {/* Status Footer */}
      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-3 py-1 text-[11px]">
        <span className="text-slate-500">
          Tip: Highlight text and pick a color to tag Soprano, Alto, Tenor, Bass, or Chorus cues.
        </span>
        <span className={overLimit ? 'font-semibold text-red-600' : 'text-slate-500 tabular-nums'}>
          {charCount.toLocaleString()} / {maxLength.toLocaleString()}
        </span>
      </div>
    </div>
  );
}

/** Render sanitized HTML lyrics safely as React nodes without raw HTML injection. */
function domNodeToReact(node: ChildNode, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const children = Array.from(el.childNodes).map((child, idx) => domNodeToReact(child, `${key}-${idx}`));

  const styleObj: React.CSSProperties = {};
  const styleAttr = el.getAttribute('style') || '';
  if (styleAttr) {
    styleAttr.split(';').forEach((decl) => {
      const colonIdx = decl.indexOf(':');
      if (colonIdx === -1) return;
      const prop = decl.slice(0, colonIdx).trim().toLowerCase();
      const val = decl.slice(colonIdx + 1).trim();
      if (prop === 'color' && ALLOWED_COLOR_REGEX.test(val)) {
        styleObj.color = val;
      } else if (prop === 'text-align' && ALLOWED_ALIGN_SET.has(val.toLowerCase())) {
        styleObj.textAlign = val.toLowerCase() as React.CSSProperties['textAlign'];
      } else if (prop === 'font-weight' && /^(bold|normal|[4-7]00)$/.test(val.toLowerCase())) {
        styleObj.fontWeight = val.toLowerCase() as React.CSSProperties['fontWeight'];
      } else if (prop === 'font-style' && /^(italic|normal)$/.test(val.toLowerCase())) {
        styleObj.fontStyle = val.toLowerCase() as React.CSSProperties['fontStyle'];
      } else if (prop === 'text-decoration' && /^(underline|line-through|none)$/.test(val.toLowerCase())) {
        styleObj.textDecoration = val.toLowerCase();
      }
    });
  }

  const props: Record<string, unknown> = { key };
  if (Object.keys(styleObj).length > 0) {
    props.style = styleObj;
  }

  switch (tag) {
    case 'br':
      return <br key={key} />;
    case 'p':
      return <p {...props} className="my-1">{children}</p>;
    case 'div':
      return <div {...props}>{children}</div>;
    case 'span':
    case 'font':
      return <span {...props}>{children}</span>;
    case 'strong':
    case 'b':
      return <strong {...props} className="font-semibold">{children}</strong>;
    case 'em':
    case 'i':
      return <em {...props} className="italic">{children}</em>;
    case 'u':
      return <u {...props} className="underline">{children}</u>;
    case 's':
    case 'strike':
      return <s {...props} className="line-through">{children}</s>;
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
      return <h3 {...props} className="text-lg font-semibold text-[#122B56] mt-3 mb-1">{children}</h3>;
    case 'ul':
      return <ul {...props} className="list-disc pl-5 my-1.5 space-y-0.5">{children}</ul>;
    case 'ol':
      return <ol {...props} className="list-decimal pl-5 my-1.5 space-y-0.5">{children}</ol>;
    case 'li':
      return <li {...props}>{children}</li>;
    case 'blockquote':
      return (
        <blockquote {...props} className="border-l-2 border-amber-400 pl-3.5 italic text-slate-700 my-2">
          {children}
        </blockquote>
      );
    default:
      return <React.Fragment key={key}>{children}</React.Fragment>;
  }
}

export function LyricsDisplay({ lyrics }: { lyrics?: string }) {
  if (!hasVisibleLyrics(lyrics)) {
    return <p className="text-slate-500 text-sm">No lyrics entered for this song yet.</p>;
  }

  if (!hasHtmlTags(lyrics || '')) {
    return <div className="whitespace-pre-wrap">{lyrics}</div>;
  }

  const safeHtml = sanitizeLyricsHtml(lyrics || '');
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return <div className="whitespace-pre-wrap">{safeHtml.replace(/<[^>]*>/g, '')}</div>;
  }

  const doc = new DOMParser().parseFromString(`<div>${safeHtml}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return null;

  return <>{Array.from(root.childNodes).map((child, idx) => domNodeToReact(child, `lyr-${idx}`))}</>;
}
