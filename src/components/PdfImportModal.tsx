'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  FileText,
  FileUp,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { RevisionStage, TopicPriority } from '@/types/study';
import { NewTopicInput } from '@/components/AddTopicForm';
import { useAnimatedMount } from '@/hooks/useAnimatedMount';
import { useSlidingIndicator } from '@/hooks/useSlidingIndicator';

interface PdfImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportTopics: (topics: NewTopicInput[]) => void;
  existingSubjects?: string[];
  defaultSubject?: string;
}

interface ParsedRow {
  rowId: string;
  selected: boolean;
  title: string;
  subject: string;
  estimatedHours: number;
  priority: TopicPriority;
  weightage?: number;
  revisionStage: RevisionStage;
  notes?: string;
}

interface ParseDefaults {
  subject: string;
  hours: number;
  priority: TopicPriority;
  stage: RevisionStage;
}

const VALID_PRIORITIES: TopicPriority[] = ['high', 'medium', 'low'];
const VALID_STAGES: RevisionStage[] = ['first_pass', 'rev_1', 'rev_2'];

function makeRowId(index: number): string {
  return `import-row-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;
}

function roundHalfOrOne(value: number, fallback: number): number {
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.max(0.5, Number(value.toFixed(1)));
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function normalizePriority(raw: string | undefined, fallback: TopicPriority): TopicPriority {
  if (!raw) return fallback;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned.startsWith('hi')) return 'high';
  if (cleaned.startsWith('lo')) return 'low';
  if (cleaned.startsWith('med')) return 'medium';
  return VALID_PRIORITIES.includes(cleaned as TopicPriority)
    ? (cleaned as TopicPriority)
    : fallback;
}

function normalizeStage(raw: string | undefined, fallback: RevisionStage): RevisionStage {
  if (!raw) return fallback;
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, '_');
  if (cleaned.includes('rev_2') || cleaned.includes('2nd') || cleaned === 'r2') {
    return 'rev_2';
  }
  if (cleaned.includes('rev_1') || cleaned.includes('rev1') || cleaned === 'r1') {
    return 'rev_1';
  }
  if (cleaned.includes('first') || cleaned.includes('1st')) {
    return 'first_pass';
  }
  return VALID_STAGES.includes(cleaned as RevisionStage)
    ? (cleaned as RevisionStage)
    : fallback;
}

function decodePdfLiteralString(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === 'n') {
        out += '\n';
        i += 1;
      } else if (next === 'r') {
        out += '\r';
        i += 1;
      } else if (next === 't') {
        out += '\t';
        i += 1;
      } else if (next === 'b') {
        out += '\b';
        i += 1;
      } else if (next === 'f') {
        out += '\f';
        i += 1;
      } else if (next === '\n' || next === '\r') {
        i += next === '\r' && raw[i + 2] === '\n' ? 2 : 1;
      } else if (/[0-7]/.test(next)) {
        const oct = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)?.[0] ?? next;
        out += String.fromCharCode(Number.parseInt(oct, 8));
        i += oct.length;
      } else {
        out += next;
        i += 1;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function decodePdfHexString(hex: string): string {
  const clean = hex.replace(/\s+/g, '');
  if (clean.length < 2) return '';
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean;
  const bytes = new Uint8Array(padded.length / 2);
  for (let i = 0; i < padded.length; i += 2) {
    bytes[i / 2] = Number.parseInt(padded.slice(i, i + 2), 16) || 0;
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return out;
  }
  return new TextDecoder('latin1').decode(bytes);
}

function extractTextFromPdfContentStream(content: string): string[] {
  const lines: string[] = [];
  const blockRegex = /BT[\s\S]*?ET/g;
  const blocks = content.match(blockRegex);
  if (!blocks) return lines;

  for (const block of blocks) {
    let currentLine = '';
    const tokenRegex =
      /(\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]*>)\s*(Tj|'|")|\[([\s\S]*?)\]\s*TJ|\b(T\*|Td|TD|Tm)\b/g;

    let match: RegExpExecArray | null;
    while ((match = tokenRegex.exec(block)) !== null) {
      if (match[1]) {
        const token = match[1];
        const op = match[2];
        if (op === "'" || op === '"') {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = '';
        }
        currentLine += token.startsWith('(')
          ? decodePdfLiteralString(token.slice(1, -1))
          : decodePdfHexString(token.slice(1, -1));
      } else if (match[3] !== undefined) {
        const arrayBody = match[3];
        const innerRegex = /\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]*>|-?\d+(?:\.\d+)?/g;
        let inner: RegExpExecArray | null;
        while ((inner = innerRegex.exec(arrayBody)) !== null) {
          const part = inner[0];
          if (part.startsWith('(')) {
            currentLine += decodePdfLiteralString(part.slice(1, -1));
          } else if (part.startsWith('<')) {
            currentLine += decodePdfHexString(part.slice(1, -1));
          } else {
            const kern = Number.parseFloat(part);
            if (Number.isFinite(kern) && kern < -120 && !currentLine.endsWith(' ')) {
              currentLine += ' ';
            }
          }
        }
      } else if (match[4]) {
        if (currentLine.trim()) {
          lines.push(currentLine.trim());
          currentLine = '';
        }
      }
    }

    if (currentLine.trim()) {
      lines.push(currentLine.trim());
    }
  }

  return lines;
}

async function tryInflateStream(
  rawBytes: Uint8Array,
  format: 'deflate' | 'deflate-raw'
): Promise<string | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const safeCopy = new Uint8Array(rawBytes.byteLength);
    safeCopy.set(rawBytes);
    const stream = new Blob([safeCopy])
      .stream()
      .pipeThrough(new DecompressionStream(format));
    const inflatedBuffer = await new Response(stream).arrayBuffer();
    return new TextDecoder('latin1').decode(inflatedBuffer);
  } catch {
    return null;
  }
}

async function extractTextFromPdfBuffer(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const latin = new TextDecoder('latin1').decode(bytes);
  const collected: string[] = [];

  let cursor = 0;
  while (cursor < latin.length) {
    const streamKeyword = latin.indexOf('stream', cursor);
    if (streamKeyword === -1) break;

    const afterKeyword = streamKeyword + 6;
    let dataStart = -1;
    if (latin[afterKeyword] === '\r' && latin[afterKeyword + 1] === '\n') {
      dataStart = afterKeyword + 2;
    } else if (latin[afterKeyword] === '\n' || latin[afterKeyword] === '\r') {
      dataStart = afterKeyword + 1;
    } else {
      cursor = afterKeyword;
      continue;
    }

    const endStream = latin.indexOf('endstream', dataStart);
    if (endStream === -1) break;

    let dataEnd = endStream;
    while (
      dataEnd > dataStart &&
      (bytes[dataEnd - 1] === 0x0a || bytes[dataEnd - 1] === 0x0d)
    ) {
      dataEnd -= 1;
    }

    const headerSlice = latin.slice(Math.max(0, streamKeyword - 500), streamKeyword);
    const isFlate = /\/FlateDecode\b/.test(headerSlice);
    const slice = bytes.subarray(dataStart, dataEnd);

    let decoded: string | null = null;
    if (isFlate) {
      decoded = await tryInflateStream(slice, 'deflate');
      if (!decoded) {
        decoded = await tryInflateStream(slice, 'deflate-raw');
      }
    } else {
      decoded = latin.slice(dataStart, dataEnd);
    }

    if (decoded && decoded.includes('BT') && decoded.includes('ET')) {
      collected.push(...extractTextFromPdfContentStream(decoded));
    }

    cursor = endStream + 9;
  }

  return collected
    .map((line) => line.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 2)
    .join('\n');
}

function parseSyllabusText(rawText: string, defaults: ParseDefaults): ParsedRow[] {
  const rawLines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (rawLines.length === 0) return [];

  const fallbackSubject = defaults.subject.trim() || 'General';

  // Detect CSV structure when first row has comma-separated headers
  const firstCells = parseCsvLine(rawLines[0]).map((c) => c.toLowerCase());
  const looksLikeCsvHeader =
    firstCells.length >= 2 &&
    firstCells.some((c) => c.includes('topic') || c.includes('title')) &&
    firstCells.some(
      (c) =>
        c.includes('subject') ||
        c.includes('hour') ||
        c.includes('priority') ||
        c.includes('module')
    );

  if (looksLikeCsvHeader) {
    const idxTitle = firstCells.findIndex((c) => c.includes('topic') || c.includes('title'));
    const idxSubject = firstCells.findIndex(
      (c) => c.includes('subject') || c.includes('module') || c.includes('unit')
    );
    const idxHours = firstCells.findIndex((c) => c.includes('hour') || c.includes('est'));
    const idxPriority = firstCells.findIndex((c) => c.includes('priority'));
    const idxWeight = firstCells.findIndex(
      (c) => c.includes('weight') || c.includes('mark') || c.includes('%')
    );
    const idxStage = firstCells.findIndex((c) => c.includes('stage') || c.includes('rev'));
    const idxNotes = firstCells.findIndex((c) => c.includes('note'));

    const rows: ParsedRow[] = [];
    for (let i = 1; i < rawLines.length; i += 1) {
      const cells = parseCsvLine(rawLines[i]);
      const title = idxTitle >= 0 ? (cells[idxTitle] ?? '').trim() : '';
      if (!title) continue;

      const parsedHours =
        idxHours >= 0 ? Number.parseFloat((cells[idxHours] ?? '').replace(/[^\d.]/g, '')) : NaN;
      const parsedWeight =
        idxWeight >= 0 ? Number.parseFloat((cells[idxWeight] ?? '').replace(/[^\d.]/g, '')) : NaN;

      rows.push({
        rowId: makeRowId(i),
        selected: true,
        title,
        subject:
          idxSubject >= 0 && cells[idxSubject]?.trim()
            ? cells[idxSubject].trim()
            : fallbackSubject,
        estimatedHours: roundHalfOrOne(parsedHours, defaults.hours),
        priority: normalizePriority(idxPriority >= 0 ? cells[idxPriority] : undefined, defaults.priority),
        weightage:
          Number.isFinite(parsedWeight) && parsedWeight > 0
            ? Number(parsedWeight.toFixed(1))
            : undefined,
        revisionStage: normalizeStage(idxStage >= 0 ? cells[idxStage] : undefined, defaults.stage),
        notes: idxNotes >= 0 && cells[idxNotes]?.trim() ? cells[idxNotes].trim() : undefined,
      });
    }
    if (rows.length > 0) return rows;
  }

  // Smart outline parser for PDF / TXT / pasted syllabus text
  let currentSubject = fallbackSubject;
  const rows: ParsedRow[] = [];
  const headerFallbackCandidates: string[] = [];

  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];

    // Skip pure page numbers or divider lines
    if (/^(page\s*\d+(\s*of\s*\d+)?|\d+|[-=_*•·]+)$/i.test(line)) {
      continue;
    }

    const moduleMatch = line.match(
      /^(?:subject|course|unit|module|chapter|section)\s*\d*\s*[:\-–—]\s*(.+)$/i
    );
    if (moduleMatch && moduleMatch[1].trim().length <= 80) {
      currentSubject = moduleMatch[1].trim().replace(/[:;]+$/, '');
      headerFallbackCandidates.push(line);
      continue;
    }

    if (
      line.endsWith(':') &&
      line.length <= 65 &&
      !/\b\d+(?:\.\d+)?\s*(?:h|hr|hrs|hour|hours)\b/i.test(line)
    ) {
      currentSubject = line.slice(0, -1).trim();
      headerFallbackCandidates.push(line.slice(0, -1).trim());
      continue;
    }

    let cleaned = line.replace(/^(?:[-*•·◦▪▸►]|\d+[.)]|[a-zA-Z][.)])\s+/, '').trim();
    if (cleaned.length < 2) continue;

    // Extract inline hours, e.g. "(2.5h)", "3 hrs", "1.5 hours"
    let estimatedHours = defaults.hours;
    const hoursMatch = cleaned.match(
      /\(?(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\)?/i
    );
    if (hoursMatch) {
      estimatedHours = roundHalfOrOne(Number.parseFloat(hoursMatch[1]), defaults.hours);
      cleaned = cleaned.replace(hoursMatch[0], ' ');
    }

    // Extract inline marks/weightage, e.g. "(10 marks)", "15%"
    let weightage: number | undefined;
    const weightMatch = cleaned.match(/\(?\b(\d+(?:\.\d+)?)\s*(?:marks?|pts?|%)\)?/i);
    if (weightMatch) {
      const val = Number.parseFloat(weightMatch[1]);
      if (Number.isFinite(val) && val > 0) {
        weightage = Number(val.toFixed(1));
      }
      cleaned = cleaned.replace(weightMatch[0], ' ');
    }

    cleaned = cleaned.replace(/\s*[-–—|,;]+\s*$/, '').replace(/\s+/g, ' ').trim();
    if (cleaned.length < 2) continue;

    rows.push({
      rowId: makeRowId(i),
      selected: true,
      title: cleaned,
      subject: currentSubject,
      estimatedHours,
      priority: defaults.priority,
      weightage,
      revisionStage: defaults.stage,
    });
  }

  // Fallback if the pasted text only contained Module/Unit header lines
  if (rows.length === 0 && headerFallbackCandidates.length > 0) {
    return headerFallbackCandidates.map((title, idx) => ({
      rowId: makeRowId(idx),
      selected: true,
      title,
      subject: fallbackSubject,
      estimatedHours: defaults.hours,
      priority: defaults.priority,
      revisionStage: defaults.stage,
    }));
  }

  return rows;
}

export function PdfImportModal(props: PdfImportModalProps) {
  const { shouldRender, isVisible } = useAnimatedMount(props.isOpen, 150);

  if (!shouldRender) return null;

  return <PdfImportModalContent {...props} isVisible={isVisible} />;
}

interface PdfImportModalContentProps extends PdfImportModalProps {
  isVisible: boolean;
}

function PdfImportModalContent({
  isOpen,
  isVisible,
  onClose,
  onImportTopics,
  existingSubjects = [],
  defaultSubject = '',
}: PdfImportModalContentProps) {
  const [activeTab, setActiveTab] = useState<'upload' | 'paste'>('upload');
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRawText, setShowRawText] = useState(false);
  const [rows, setRows] = useState<ParsedRow[]>([]);

  const [fallbackSubject, setFallbackSubject] = useState(defaultSubject);
  const [defaultHoursInput, setDefaultHoursInput] = useState('2');
  const [defaultPriority, setDefaultPriority] = useState<TopicPriority>('medium');
  const [defaultStage, setDefaultStage] = useState<RevisionStage>('first_pass');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const tabTrack = useSlidingIndicator(activeTab);

  const modalTitleId = useId();
  const fallbackSubjectId = useId();
  const subjectDatalistId = useId();
  const defaultHoursId = useId();
  const defaultPriorityId = useId();
  const defaultStageId = useId();

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const currentDefaults = useMemo<ParseDefaults>(() => {
    const parsedHours = Number.parseFloat(defaultHoursInput);
    return {
      subject: fallbackSubject.trim() || 'General',
      hours: roundHalfOrOne(parsedHours, 2),
      priority: defaultPriority,
      stage: defaultStage,
    };
  }, [fallbackSubject, defaultHoursInput, defaultPriority, defaultStage]);

  const selectedCount = useMemo(
    () => rows.filter((row) => row.selected && row.title.trim().length > 0).length,
    [rows]
  );

  const allSelected = rows.length > 0 && rows.every((row) => row.selected);

  const runParse = (text: string) => {
    const parsed = parseSyllabusText(text, currentDefaults);
    setRows(parsed);
    if (parsed.length === 0) {
      setError(
        'No topics detected in that text. Check formatting or try editing the raw text below.'
      );
    } else {
      setError(null);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    setFileName(file.name);
    setIsParsing(true);

    try {
      const lower = file.name.toLowerCase();
      let extracted = '';

      if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
        const buffer = await file.arrayBuffer();
        extracted = await extractTextFromPdfBuffer(buffer);
        if (!extracted.trim()) {
          setRawText('');
          setRows([]);
          setShowRawText(true);
          setError(
            'No readable text found in this PDF. It may be scanned or use custom font encoding — copy and paste the outline in the Paste tab instead.'
          );
          return;
        }
      } else {
        extracted = await file.text();
      }

      setRawText(extracted);
      runParse(extracted);
    } catch {
      setError('Could not read that file. Try a plain .txt/.csv file or paste the outline directly.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleToggleAll = () => {
    const next = !allSelected;
    setRows((prev) => prev.map((row) => ({ ...row, selected: next })));
  };

  const handleUpdateRow = (rowId: string, updates: Partial<ParsedRow>) => {
    setRows((prev) =>
      prev.map((row) => (row.rowId === rowId ? { ...row, ...updates } : row))
    );
  };

  const handleDeleteRow = (rowId: string) => {
    setRows((prev) => prev.filter((row) => row.rowId !== rowId));
  };

  const handleAddBlankRow = () => {
    setRows((prev) => [
      ...prev,
      {
        rowId: makeRowId(prev.length),
        selected: true,
        title: '',
        subject: currentDefaults.subject,
        estimatedHours: currentDefaults.hours,
        priority: currentDefaults.priority,
        revisionStage: currentDefaults.stage,
      },
    ]);
  };

  const handleImport = () => {
    const payload: NewTopicInput[] = rows
      .filter((row) => row.selected && row.title.trim().length > 0)
      .map((row) => ({
        title: row.title.trim(),
        subject: row.subject.trim() || currentDefaults.subject,
        estimatedHours: roundHalfOrOne(row.estimatedHours, currentDefaults.hours),
        priority: row.priority,
        weightage:
          typeof row.weightage === 'number' &&
          Number.isFinite(row.weightage) &&
          row.weightage > 0
            ? Number(row.weightage.toFixed(1))
            : undefined,
        revisionStage: row.revisionStage,
        notes: row.notes?.trim() || undefined,
      }));

    if (payload.length === 0) return;
    onImportTopics(payload);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={modalTitleId}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      className={`no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-xs transition-opacity sm:p-5 ${
        isVisible
          ? 'opacity-100 duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)]'
          : 'pointer-events-none opacity-0 duration-[150ms] ease-[cubic-bezier(0.23,1,0.32,1)]'
      }`}
    >
      <div
        className={`flex max-h-[92vh] w-full max-w-4xl origin-center flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl transition-[transform,opacity] dark:border-[#1E293B] dark:bg-[#0F172A] ${
          isVisible
            ? 'translate-y-0 scale-100 opacity-100 duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)]'
            : 'translate-y-2 scale-[0.96] opacity-0 duration-[150ms] ease-[cubic-bezier(0.23,1,0.32,1)]'
        }`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4 dark:border-[#1E293B]">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#4F46E5] dark:bg-indigo-950/60 dark:text-indigo-300">
              <FileUp className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2
                id={modalTitleId}
                className="text-base font-semibold text-[#0F172A] dark:text-white"
              >
                Import Syllabus Topics
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Upload a PDF, TXT, or CSV file — or paste an outline to review before adding.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="btn-press rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-[#1E293B] dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Sliding Input Method Tablist */}
          <div
            ref={tabTrack.containerRef}
            role="tablist"
            aria-label="Import source"
            className="relative grid grid-cols-2 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-1 dark:border-[#1E293B] dark:bg-[#0B1120]"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 rounded-lg bg-[#4F46E5] shadow-xs"
              style={tabTrack.indicatorStyle}
            />

            <button
              ref={tabTrack.registerRef('upload')}
              type="button"
              role="tab"
              aria-selected={activeTab === 'upload'}
              onClick={() => setActiveTab('upload')}
              className={`btn-press relative z-10 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${
                activeTab === 'upload'
                  ? tabTrack.ready
                    ? 'text-white'
                    : 'bg-[#4F46E5] text-white shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload PDF / Text / CSV</span>
            </button>

            <button
              ref={tabTrack.registerRef('paste')}
              type="button"
              role="tab"
              aria-selected={activeTab === 'paste'}
              onClick={() => setActiveTab('paste')}
              className={`btn-press relative z-10 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${
                activeTab === 'paste'
                  ? tabTrack.ready
                    ? 'text-white'
                    : 'bg-[#4F46E5] text-white shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Paste Syllabus Outline</span>
            </button>
          </div>

          {/* Default Parsing Settings */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:grid-cols-2 lg:grid-cols-4 dark:border-[#1E293B] dark:bg-[#0B1120]">
            <div>
              <label
                htmlFor={fallbackSubjectId}
                className="mb-1 block text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400"
              >
                Default Subject
              </label>
              <input
                id={fallbackSubjectId}
                list={subjectDatalistId}
                type="text"
                value={fallbackSubject}
                onChange={(e) => setFallbackSubject(e.target.value)}
                placeholder="e.g. Networks"
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] transition-colors focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:focus:border-indigo-400"
              />
              <datalist id={subjectDatalistId}>
                {existingSubjects.map((subj) => (
                  <option key={subj} value={subj} />
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor={defaultHoursId}
                className="mb-1 block text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400"
              >
                Default Hours
              </label>
              <input
                id={defaultHoursId}
                type="number"
                min="0.5"
                step="0.5"
                value={defaultHoursInput}
                onChange={(e) => setDefaultHoursInput(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-mono text-xs text-[#0F172A] transition-colors focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:focus:border-indigo-400"
              />
            </div>

            <div>
              <label
                htmlFor={defaultPriorityId}
                className="mb-1 block text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400"
              >
                Default Priority
              </label>
              <select
                id={defaultPriorityId}
                value={defaultPriority}
                onChange={(e) => setDefaultPriority(e.target.value as TopicPriority)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] transition-colors focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:focus:border-indigo-400"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div>
              <label
                htmlFor={defaultStageId}
                className="mb-1 block text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:text-slate-400"
              >
                Default Stage
              </label>
              <select
                id={defaultStageId}
                value={defaultStage}
                onChange={(e) => setDefaultStage(e.target.value as RevisionStage)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] transition-colors focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:focus:border-indigo-400"
              >
                <option value="first_pass">1st Pass</option>
                <option value="rev_1">Rev 1</option>
                <option value="rev_2">Rev 2</option>
              </select>
            </div>
          </div>

          {/* Active Input Area */}
          {activeTab === 'upload' ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-7 text-center transition-colors dark:border-[#334155] dark:bg-[#0B1120]">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.txt,.csv,.md,application/pdf,text/plain,text/csv"
                onChange={handleFileChange}
                className="sr-only"
              />
              {isParsing ? (
                <div className="flex flex-col items-center gap-2 text-xs font-medium text-[#4F46E5] dark:text-indigo-300">
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <span>Reading {fileName}...</span>
                </div>
              ) : (
                <>
                  <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#4F46E5] shadow-xs dark:bg-[#1E293B] dark:text-indigo-300">
                    <FileUp className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-semibold text-[#0F172A] dark:text-white">
                    {fileName ? `Loaded: ${fileName}` : 'Choose a syllabus file'}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                    Supports text-based PDF, CSV, TXT, and Markdown files locally in your browser.
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-press mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{fileName ? 'Choose Another File' : 'Choose File'}</span>
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <textarea
                rows={6}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={`Module 1: Operating Systems\n- Process Scheduling (2h, 10 marks)\n- Deadlocks & Banker's Algorithm (1.5h)\nModule 2: Memory Management\n- Paging and Segmentation (3h)`}
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-xs text-[#0F172A] transition-colors focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-[#0F172A]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                  Tip: Use <span className="font-mono">Module 1: ...</span> headings to group subjects, and <span className="font-mono">(2h)</span> / <span className="font-mono">10 marks</span> inline.
                </span>
                <button
                  type="button"
                  onClick={() => runParse(rawText)}
                  disabled={!rawText.trim()}
                  className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[#4F46E5] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Parse Topics</span>
                </button>
              </div>
            </div>
          )}

          {/* Error Feedback */}
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/50 dark:text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Collapsible Raw Text Inspector */}
          {rawText && activeTab === 'upload' && (
            <div className="rounded-xl border border-[#E2E8F0] dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => setShowRawText((prev) => !prev)}
                aria-expanded={showRawText}
                className="btn-press flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] dark:text-slate-300 dark:hover:bg-[#1E293B]/60"
              >
                <span>Inspect Raw Extracted Text</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-[220ms] ease-[cubic-bezier(0.23,1,0.32,1)] ${
                    showRawText ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </button>
              <div className="collapse-grid" data-open={showRawText ? 'true' : 'false'}>
                <div className="collapse-inner" inert={!showRawText}>
                  <div className="space-y-2 border-t border-[#E2E8F0] p-3 dark:border-[#1E293B]">
                    <textarea
                      rows={5}
                      value={rawText}
                      onChange={(e) => setRawText(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 font-mono text-[11px] text-[#0F172A] transition-colors focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-slate-200 dark:focus:border-indigo-400"
                    />
                    <button
                      type="button"
                      onClick={() => runParse(rawText)}
                      className="btn-press inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-200 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Re-parse Edited Text</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Editable Preview Table */}
          {rows.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0F172A] dark:text-white">
                  Review Extracted Topics ({selectedCount} of {rows.length} selected)
                </span>
                <button
                  type="button"
                  onClick={handleAddBlankRow}
                  className="btn-press inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#475569] hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Row</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-[#1E293B]">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead className="bg-[#F8FAFC] text-[11px] font-semibold tracking-wider text-[#64748B] uppercase dark:bg-[#0B1120] dark:text-slate-400">
                    <tr>
                      <th className="w-9 px-2.5 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={handleToggleAll}
                          aria-label="Select all extracted topics"
                          className="h-3.5 w-3.5 rounded accent-[#4F46E5]"
                        />
                      </th>
                      <th className="px-2 py-2.5">Topic Title</th>
                      <th className="w-36 px-2 py-2.5">Subject</th>
                      <th className="w-20 px-2 py-2.5">Hrs</th>
                      <th className="w-24 px-2 py-2.5">Priority</th>
                      <th className="w-20 px-2 py-2.5">Marks</th>
                      <th className="w-28 px-2 py-2.5">Stage</th>
                      <th className="w-10 px-2 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
                    {rows.map((row) => (
                      <tr
                        key={row.rowId}
                        className={
                          row.selected
                            ? 'bg-white dark:bg-[#0F172A]'
                            : 'bg-[#F8FAFC]/60 opacity-60 dark:bg-[#0B1120]/50'
                        }
                      >
                        <td className="px-2.5 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) =>
                              handleUpdateRow(row.rowId, { selected: e.target.checked })
                            }
                            aria-label={`Select ${row.title || 'row'}`}
                            className="h-3.5 w-3.5 rounded accent-[#4F46E5]"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            value={row.title}
                            onChange={(e) =>
                              handleUpdateRow(row.rowId, { title: e.target.value })
                            }
                            placeholder="Topic title"
                            className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-xs text-[#0F172A] transition-colors focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:focus:border-indigo-400 dark:focus:bg-[#0B1120]"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            value={row.subject}
                            onChange={(e) =>
                              handleUpdateRow(row.rowId, { subject: e.target.value })
                            }
                            className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-xs text-[#0F172A] transition-colors focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:focus:border-indigo-400 dark:focus:bg-[#0B1120]"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            min="0.5"
                            step="0.5"
                            value={row.estimatedHours}
                            onChange={(e) =>
                              handleUpdateRow(row.rowId, {
                                estimatedHours: roundHalfOrOne(
                                  Number.parseFloat(e.target.value),
                                  0.5
                                ),
                              })
                            }
                            className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 font-mono text-xs text-[#0F172A] transition-colors focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:focus:border-indigo-400 dark:focus:bg-[#0B1120]"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <select
                            value={row.priority}
                            onChange={(e) =>
                              handleUpdateRow(row.rowId, {
                                priority: e.target.value as TopicPriority,
                              })
                            }
                            className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-1 text-xs text-[#0F172A] transition-colors focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:focus:border-indigo-400 dark:focus:bg-[#0B1120]"
                          >
                            <option value="high">High</option>
                            <option value="medium">Medium</option>
                            <option value="low">Low</option>
                          </select>
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={row.weightage ?? ''}
                            placeholder="—"
                            onChange={(e) => {
                              const parsed = Number.parseFloat(e.target.value);
                              handleUpdateRow(row.rowId, {
                                weightage:
                                  Number.isFinite(parsed) && parsed > 0
                                    ? Number(parsed.toFixed(1))
                                    : undefined,
                              });
                            }}
                            className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 font-mono text-xs text-[#0F172A] transition-colors focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:focus:border-indigo-400 dark:focus:bg-[#0B1120]"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <select
                            value={row.revisionStage}
                            onChange={(e) =>
                              handleUpdateRow(row.rowId, {
                                revisionStage: e.target.value as RevisionStage,
                              })
                            }
                            className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-1 text-xs text-[#0F172A] transition-colors focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-white dark:focus:border-indigo-400 dark:focus:bg-[#0B1120]"
                          >
                            <option value="first_pass">1st Pass</option>
                            <option value="rev_1">Rev 1</option>
                            <option value="rev_2">Rev 2</option>
                          </select>
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(row.rowId)}
                            aria-label="Remove row"
                            className="btn-press rounded-md p-1 text-[#94A3B8] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 dark:border-[#1E293B] dark:bg-[#0B1120]">
          <button
            type="button"
            onClick={onClose}
            className="btn-press rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#0F172A] dark:text-slate-300 dark:hover:bg-[#1E293B]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={selectedCount === 0}
            className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            <span>
              Import {selectedCount} {selectedCount === 1 ? 'Topic' : 'Topics'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}