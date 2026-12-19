'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  FileText,
  FileUp,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { RevisionStage, StudyTopic, TopicPriority } from '@/types/study';

export type ImportedTopicInput = Omit<StudyTopic, 'id' | 'createdAt' | 'status'>;

interface PdfImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportTopics: (topics: ImportedTopicInput[]) => void;
  existingSubjects?: string[];
  defaultSubject?: string;
}

type InputTab = 'upload' | 'paste';

interface DraftRow {
  rowId: string;
  selected: boolean;
  title: string;
  subject: string;
  estimatedHours: string;
  priority: TopicPriority;
  weightage: string;
  revisionStage: RevisionStage;
}

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_PARSED_TOPICS = 200;

const SAMPLE_SYLLABUS = `Operating Systems:
- Process Scheduling Algorithms (2.5h, high, 15 marks)
- Deadlocks & Banker's Algorithm (2h, high)
- Memory Management & Paging (3h, medium, 20 marks)

Database Management Systems:
- ER Modeling & Relational Algebra (2h)
- Normalization: 1NF, 2NF, 3NF & BCNF (3h, high, 15 marks)
- Transactions, ACID & Concurrency Control (2.5h, medium)

Computer Networks:
- TCP/IP & Congestion Control (2h, high)
- Routing Algorithms: Dijkstra & Bellman-Ford (2h, low)`;

const NOISE_LINE_REGEX =
  /^(?:page\s+\d+(?:\s+of\s+\d+)?|syllabus|table of contents|contents|references?|textbooks?|recommended books?|course outcomes?|course objectives?|prerequisites?|evaluation|grading|credits?\s*[:\-]?\s*\d+|total\s+(?:hours|marks)\s*[:\-]?\s*\d+|module\s+hours|\d+|[\W_]+)$/i;

const EXPLICIT_SUBJECT_REGEX = /^(?:subject|course|paper|topic group)\s*[:\-–—]\s*(.+)$/i;
const MARKDOWN_HEADING_REGEX = /^#{1,3}\s+(.+)$/;
const UNIT_HEADING_REGEX =
  /^(?:module|unit|chapter|section|part|week)\s*(?:[ivxlcdm]+|\d+)\s*[:\-–—.]\s*(.+)$/i;
const UNIT_BARE_REGEX = /^(?:module|unit|chapter|section|part|week)\s*(?:[ivxlcdm]+|\d+)\s*$/i;
const COLON_HEADING_REGEX = /^([A-Za-z][A-Za-z0-9 &/()'.+-]{1,42}):\s*$/;

function roundOne(value: number): number {
  return Math.round(value * 10) / 10;
}

function formatHours(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, roundOne(value)) : 0;
  return Number.isInteger(safe) ? String(safe) : safe.toFixed(1);
}

function makeRowId(): string {
  return `imp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// ---------------------------------------------------------------------------
// Zero-dependency browser PDF text extractor (FlateDecode + BT/ET operator scan)
// ---------------------------------------------------------------------------

function decodeHexString(hexRaw: string): string {
  const cleaned = hexRaw.replace(/\s+/g, '');
  if (!cleaned) return '';
  const padded = cleaned.length % 2 === 1 ? `${cleaned}0` : cleaned;
  const bytes = new Uint8Array(padded.length / 2);
  for (let i = 0; i < padded.length; i += 2) {
    const val = Number.parseInt(padded.slice(i, i + 2), 16);
    bytes[i / 2] = Number.isFinite(val) ? val : 0;
  }

  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    try {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    } catch {
      // Fallback below
    }
  }

  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    if (b >= 32 && b <= 126) {
      out += String.fromCharCode(b);
    } else if (b === 10 || b === 13 || b === 9) {
      out += ' ';
    } else if (b >= 160) {
      out += String.fromCharCode(b);
    }
  }
  return out;
}

function readPdfLiteralString(
  src: string,
  startIdx: number
): { value: string; nextIdx: number } {
  let i = startIdx + 1;
  let depth = 1;
  const bytes: number[] = [];

  while (i < src.length && depth > 0) {
    const ch = src.charCodeAt(i);

    if (ch === 92 /* \ */) {
      i += 1;
      if (i >= src.length) break;
      const esc = src[i];
      if (esc === 'n') {
        bytes.push(10);
      } else if (esc === 'r') {
        bytes.push(13);
      } else if (esc === 't') {
        bytes.push(9);
      } else if (esc === 'b') {
        bytes.push(8);
      } else if (esc === 'f') {
        bytes.push(12);
      } else if (esc === '\r') {
        if (src[i + 1] === '\n') i += 1;
      } else if (esc === '\n') {
        // Line continuation
      } else if (esc >= '0' && esc <= '7') {
        let octal = esc;
        if (i + 1 < src.length && src[i + 1] >= '0' && src[i + 1] <= '7') {
          i += 1;
          octal += src[i];
          if (i + 1 < src.length && src[i + 1] >= '0' && src[i + 1] <= '7') {
            i += 1;
            octal += src[i];
          }
        }
        bytes.push(Number.parseInt(octal, 8) & 0xff);
      } else {
        bytes.push(esc.charCodeAt(0) & 0xff);
      }
      i += 1;
      continue;
    }

    if (ch === 40 /* ( */) {
      depth += 1;
      bytes.push(ch);
      i += 1;
      continue;
    }

    if (ch === 41 /* ) */) {
      depth -= 1;
      if (depth > 0) bytes.push(ch);
      i += 1;
      continue;
    }

    bytes.push(ch & 0xff);
    i += 1;
  }

  // Handle UTF-16BE BOM inside literal string
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    try {
      const arr = new Uint8Array(bytes.length - 2);
      for (let k = 2; k < bytes.length; k += 1) arr[k - 2] = bytes[k];
      return {
        value: new TextDecoder('utf-16be').decode(arr),
        nextIdx: i,
      };
    } catch {
      // Fallback to byte loop
    }
  }

  let out = '';
  for (let k = 0; k < bytes.length; k += 1) {
    const b = bytes[k];
    if (b === 10 || b === 13 || b === 9) {
      out += ' ';
    } else if (b >= 32 && b <= 126) {
      out += String.fromCharCode(b);
    } else if (b >= 160) {
      out += String.fromCharCode(b);
    }
  }
  return { value: out, nextIdx: i };
}

function isReadableChunk(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  let printable = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    const c = trimmed.charCodeAt(i);
    if ((c >= 32 && c <= 126) || c === 10 || c === 13 || c === 9 || c >= 160) {
      printable += 1;
    }
  }
  return printable / trimmed.length > 0.78;
}

function extractTextFromPdfStream(streamText: string): string {
  const output: string[] = [];
  const hasBtEt = /\bBT\b/.test(streamText) && /\bET\b/.test(streamText);
  const blockRegex = /\bBT\b([\s\S]*?)\bET\b/g;
  const blocks: string[] = [];

  if (hasBtEt) {
    let match: RegExpExecArray | null;
    while ((match = blockRegex.exec(streamText)) !== null) {
      blocks.push(match[1]);
    }
  } else {
    return '';
  }

  for (const block of blocks) {
    let i = 0;
    let currentLine = '';
    let lastTmY: number | null = null;
    const recentNums: number[] = [];
    let pendingArray: string[] | null = null;
    let pendingText = '';

    const flushLine = () => {
      const cleaned = currentLine.replace(/[ \t]+/g, ' ').trim();
      if (cleaned && isReadableChunk(cleaned)) {
        output.push(cleaned);
      }
      currentLine = '';
    };

    while (i < block.length) {
      const ch = block[i];

      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n' || ch === '\f') {
        i += 1;
        continue;
      }

      if (ch === '%') {
        while (i < block.length && block[i] !== '\n' && block[i] !== '\r') i += 1;
        continue;
      }

      if (ch === '(') {
        const res = readPdfLiteralString(block, i);
        pendingText = res.value;
        i = res.nextIdx;
        continue;
      }

      if (ch === '<' && block[i + 1] !== '<') {
        const closeIdx = block.indexOf('>', i + 1);
        if (closeIdx === -1) break;
        pendingText = decodeHexString(block.slice(i + 1, closeIdx));
        i = closeIdx + 1;
        continue;
      }

      if (ch === '<' && block[i + 1] === '<') {
        i += 2;
        continue;
      }
      if (ch === '>' && block[i + 1] === '>') {
        i += 2;
        continue;
      }

      if (ch === '[') {
        pendingArray = [];
        i += 1;
        while (i < block.length && block[i] !== ']') {
          const inner = block[i];
          if (inner === ' ' || inner === '\t' || inner === '\r' || inner === '\n') {
            i += 1;
            continue;
          }
          if (inner === '(') {
            const res = readPdfLiteralString(block, i);
            pendingArray.push(res.value);
            i = res.nextIdx;
            continue;
          }
          if (inner === '<') {
            const closeIdx = block.indexOf('>', i + 1);
            if (closeIdx === -1) break;
            pendingArray.push(decodeHexString(block.slice(i + 1, closeIdx)));
            i = closeIdx + 1;
            continue;
          }
          if (inner === '-' || inner === '+' || inner === '.' || (inner >= '0' && inner <= '9')) {
            let numStr = '';
            while (
              i < block.length &&
              ((block[i] >= '0' && block[i] <= '9') ||
                block[i] === '-' ||
                block[i] === '+' ||
                block[i] === '.')
            ) {
              numStr += block[i];
              i += 1;
            }
            const kerning = Number.parseFloat(numStr);
            if (Number.isFinite(kerning) && kerning < -120) {
              pendingArray.push(' ');
            }
            continue;
          }
          i += 1;
        }
        if (i < block.length && block[i] === ']') i += 1;
        continue;
      }

      if (ch === '-' || ch === '+' || ch === '.' || (ch >= '0' && ch <= '9')) {
        let numStr = '';
        while (
          i < block.length &&
          ((block[i] >= '0' && block[i] <= '9') ||
            block[i] === '-' ||
            block[i] === '+' ||
            block[i] === '.')
        ) {
          numStr += block[i];
          i += 1;
        }
        const n = Number.parseFloat(numStr);
        if (Number.isFinite(n)) {
          recentNums.push(n);
          if (recentNums.length > 8) recentNums.shift();
        }
        continue;
      }

      if (ch === "'" || ch === '"') {
        flushLine();
        if (pendingText) {
          currentLine += pendingText;
          pendingText = '';
        }
        recentNums.length = 0;
        i += 1;
        continue;
      }

      // PDF Operator word
      let op = '';
      while (i < block.length && !/[\s()<>[\]{}/%]/.test(block[i])) {
        op += block[i];
        i += 1;
      }

      if (op === 'Tj') {
        if (pendingText) {
          currentLine += pendingText;
          pendingText = '';
        }
        recentNums.length = 0;
      } else if (op === 'TJ') {
        if (pendingArray) {
          currentLine += pendingArray.join('');
          pendingArray = null;
        }
        recentNums.length = 0;
      } else if (op === 'T*') {
        flushLine();
        recentNums.length = 0;
      } else if (op === 'Td' || op === 'TD') {
        const dy = recentNums.length >= 2 ? recentNums[recentNums.length - 1] : 0;
        if (Math.abs(dy) > 1) {
          flushLine();
        } else if (currentLine && !currentLine.endsWith(' ')) {
          currentLine += ' ';
        }
        recentNums.length = 0;
      } else if (op === 'Tm') {
        if (recentNums.length >= 6) {
          const y = recentNums[recentNums.length - 1];
          if (lastTmY !== null && Math.abs(y - lastTmY) > 2.5) {
            flushLine();
          } else if (currentLine && !currentLine.endsWith(' ')) {
            currentLine += ' ';
          }
          lastTmY = y;
        }
        recentNums.length = 0;
      } else if (op === 'BT' || op === 'ET') {
        flushLine();
        recentNums.length = 0;
      } else {
        recentNums.length = 0;
      }
    }

    flushLine();
  }

  return output.join('\n');
}

async function inflateBytes(
  source: Uint8Array,
  start: number,
  end: number
): Promise<Uint8Array | null> {
  if (end <= start || typeof DecompressionStream === 'undefined') {
    return null;
  }

  const copy = new Uint8Array(end - start);
  copy.set(source.subarray(start, end));

  for (const format of ['deflate', 'deflate-raw'] as const) {
    try {
      const stream = new Blob([copy])
        .stream()
        .pipeThrough(new DecompressionStream(format));
      const buffer = await new Response(stream).arrayBuffer();
      return new Uint8Array(buffer);
    } catch {
      // Try next format
    }
  }
  return null;
}

async function extractTextFromPdfFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const latin1 = new TextDecoder('latin1');
  const rawStr = latin1.decode(bytes);
  const chunks: string[] = [];

  let cursor = 0;
  let streamCount = 0;

  while (cursor < rawStr.length && streamCount < 600) {
    const streamToken = rawStr.indexOf('stream', cursor);
    if (streamToken === -1) break;

    const afterChar = rawStr[streamToken + 6];
    const isValidStart = afterChar === '\n' || afterChar === '\r';
    const beforeChar = streamToken > 0 ? rawStr[streamToken - 1] : '';
    const isStandaloneToken = beforeChar !== 'd'; // skip "endstream"

    if (!isValidStart || !isStandaloneToken) {
      cursor = streamToken + 6;
      continue;
    }

    let dataStart = streamToken + 6;
    if (rawStr[dataStart] === '\r' && rawStr[dataStart + 1] === '\n') {
      dataStart += 2;
    } else {
      dataStart += 1;
    }

    const endToken = rawStr.indexOf('endstream', dataStart);
    if (endToken === -1) break;

    let dataEnd = endToken;
    if (dataEnd > dataStart && rawStr[dataEnd - 1] === '\n') dataEnd -= 1;
    if (dataEnd > dataStart && rawStr[dataEnd - 1] === '\r') dataEnd -= 1;

    streamCount += 1;

    const dictStart = Math.max(0, streamToken - 600);
    const dictSlice = rawStr.slice(dictStart, streamToken);
    const isImage = /\/Subtype\s*\/Image\b/.test(dictSlice);
    const isFlate = /\/FlateDecode\b|\/Fl\b/.test(dictSlice);

    if (!isImage && dataEnd > dataStart && dataEnd - dataStart < 6_000_000) {
      let decodedText = '';
      if (isFlate) {
        const inflated = await inflateBytes(bytes, dataStart, dataEnd);
        if (inflated) {
          decodedText = latin1.decode(inflated);
        }
      } else {
        decodedText = rawStr.slice(dataStart, dataEnd);
      }

      if (decodedText) {
        const extracted = extractTextFromPdfStream(decodedText);
        if (extracted) {
          chunks.push(extracted);
        }
      }
    }

    cursor = endToken + 9;
  }

  return chunks
    .join('\n')
    .replace(/\u0000/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ---------------------------------------------------------------------------
// Syllabus outline & CSV parsing
// ---------------------------------------------------------------------------

function extractInlineMeta(
  rawLine: string,
  defaults: { hours: number; priority: TopicPriority; stage: RevisionStage }
): {
  title: string;
  estimatedHours: number;
  priority: TopicPriority;
  weightage: string;
  revisionStage: RevisionStage;
} {
  let working = rawLine.trim();
  let estimatedHours = defaults.hours;
  let priority: TopicPriority = defaults.priority;
  let weightage = '';
  let revisionStage: RevisionStage = defaults.stage;

  // Extract hours (e.g., "(2.5h)", "3 hrs", "- 2 hours")
  const hourPatterns = [
    /[\(\[]\s*(\d+(?:\.\d+)?)\s*(?:hrs?|hours?|h)\s*[\)\]]/i,
    /(?:[,;|–—\-]\s*|\s+)(\d+(?:\.\d+)?)\s*(?:hrs?|hours?|h)\b/i,
  ];
  for (const regex of hourPatterns) {
    const match = regex.exec(working);
    if (match) {
      const parsed = Number.parseFloat(match[1]);
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= 100) {
        estimatedHours = Math.max(0.5, roundOne(parsed));
        working = working.replace(match[0], ' ');
        break;
      }
    }
  }

  // Extract weightage / marks (e.g., "15 marks", "20%", "10 pts")
  const weightPatterns = [
    /[\(\[]\s*(\d+(?:\.\d+)?)\s*(?:marks?|pts?|points?|%|wt\.?|weight(?:age)?)\s*[\)\]]/i,
    /(?:[,;|–—\-]\s*|\s+)(\d+(?:\.\d+)?)\s*(?:marks?|pts?|points?|%)/i,
  ];
  for (const regex of weightPatterns) {
    const match = regex.exec(working);
    if (match) {
      const parsed = Number.parseFloat(match[1]);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1000) {
        weightage = String(roundOne(parsed));
        working = working.replace(match[0], ' ');
        break;
      }
    }
  }

  // Extract priority hint
  const prioRegex =
    /[\(\[]?\s*(?:\bpriority\s*[:=]\s*)?(high|medium|med|low)(?:\s+priority)?\s*[\)\]]?/i;
  const prioMatch = prioRegex.exec(working);
  if (prioMatch) {
    const word = prioMatch[1].toLowerCase();
    // Only strip if clearly a standalone tag (in brackets or separated by punctuation)
    const token = prioMatch[0];
    const isTagged =
      token.startsWith('(') ||
      token.startsWith('[') ||
      /priority/i.test(token) ||
      new RegExp(`[,;|–—\\-]\\s*${word}\\s*$`, 'i').test(working);
    if (isTagged) {
      priority = word === 'high' ? 'high' : word === 'low' ? 'low' : 'medium';
      working = working.replace(token, ' ');
    }
  }

  // Extract revision stage hint
  if (/\b(?:rev(?:ision)?\s*2)\b/i.test(working)) {
    revisionStage = 'rev_2';
  } else if (/\b(?:rev(?:ision)?\s*1)\b/i.test(working)) {
    revisionStage = 'rev_1';
  }

  // Clean dangling brackets, separators, and whitespace
  const cleanedTitle = working
    .replace(/[\(\[]\s*[,;:\s\-]*\s*[\)\]]/g, '')
    .replace(/\s*[,;|–—\-]\s*$/g, '')
    .replace(/^\s*[,;|–—\-]\s*/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();

  return {
    title: cleanedTitle,
    estimatedHours,
    priority,
    weightage,
    revisionStage,
  };
}

function splitCsvRow(line: string): string[] {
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

function tryParseCsvSyllabus(
  text: string,
  defaults: {
    subject: string;
    hours: number;
    priority: TopicPriority;
    stage: RevisionStage;
  }
): DraftRow[] | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2 || !lines[0].includes(',')) return null;

  const headers = splitCsvRow(lines[0]).map((h) => h.toLowerCase());
  const titleIdx = headers.findIndex((h) =>
    /^(?:title|topic|chapter|name|syllabus)$/.test(h)
  );
  if (titleIdx === -1) return null;

  const subjectIdx = headers.findIndex((h) =>
    /^(?:subject|course|module|tag|category)$/.test(h)
  );
  const hoursIdx = headers.findIndex((h) =>
    /hour|est/.test(h)
  );
  const priorityIdx = headers.findIndex((h) => /prio/.test(h));
  const weightIdx = headers.findIndex((h) => /mark|weight|wt|score|pts/.test(h));
  const stageIdx = headers.findIndex((h) => /stage|rev/.test(h));

  const rows: DraftRow[] = [];
  for (let i = 1; i < lines.length && rows.length < MAX_PARSED_TOPICS; i += 1) {
    const cols = splitCsvRow(lines[i]);
    const title = (cols[titleIdx] ?? '').trim();
    if (!title) continue;

    const subject =
      (subjectIdx !== -1 ? cols[subjectIdx] : '')?.trim() ||
      defaults.subject ||
      'General';

    const rawHrs = hoursIdx !== -1 ? Number.parseFloat(cols[hoursIdx] ?? '') : NaN;
    const hours =
      Number.isFinite(rawHrs) && rawHrs > 0
        ? Math.max(0.5, roundOne(rawHrs))
        : defaults.hours;

    const rawPrio = (priorityIdx !== -1 ? cols[priorityIdx] : '')
      ?.trim()
      .toLowerCase();
    const priority: TopicPriority =
      rawPrio === 'high'
        ? 'high'
        : rawPrio === 'low'
          ? 'low'
          : rawPrio === 'medium' || rawPrio === 'med'
            ? 'medium'
            : defaults.priority;

    const rawWt = weightIdx !== -1 ? Number.parseFloat(cols[weightIdx] ?? '') : NaN;
    const weightage =
      Number.isFinite(rawWt) && rawWt >= 0 ? String(roundOne(rawWt)) : '';

    const rawStage = (stageIdx !== -1 ? cols[stageIdx] : '')
      ?.trim()
      .toLowerCase();
    const revisionStage: RevisionStage =
      rawStage?.includes('2')
        ? 'rev_2'
        : rawStage?.includes('1') && rawStage.includes('rev')
          ? 'rev_1'
          : defaults.stage;

    rows.push({
      rowId: makeRowId(),
      selected: true,
      title,
      subject,
      estimatedHours: String(hours),
      priority,
      weightage,
      revisionStage,
    });
  }

  return rows.length > 0 ? rows : null;
}

function parseSyllabusText(
  rawText: string,
  options: {
    defaultSubject: string;
    defaultHours: number;
    defaultPriority: TopicPriority;
    defaultStage: RevisionStage;
    autoDetectSubjects: boolean;
  }
): DraftRow[] {
  const csvRows = tryParseCsvSyllabus(rawText, {
    subject: options.defaultSubject,
    hours: options.defaultHours,
    priority: options.defaultPriority,
    stage: options.defaultStage,
  });
  if (csvRows) return csvRows;

  const lines = rawText.split(/\r?\n/);
  const rows: DraftRow[] = [];
  const seen = new Set<string>();
  let currentSubject = options.defaultSubject.trim() || 'General';

  for (let i = 0; i < lines.length && rows.length < MAX_PARSED_TOPICS; i += 1) {
    let line = lines[i].replace(/\u00A0/g, ' ').trim();
    if (!line || NOISE_LINE_REGEX.test(line)) continue;

    // Explicit Subject: / Course: line
    const explicitSubjectMatch = EXPLICIT_SUBJECT_REGEX.exec(line);
    if (explicitSubjectMatch && options.autoDetectSubjects) {
      const candidate = explicitSubjectMatch[1].trim();
      if (candidate) currentSubject = candidate;
      continue;
    }

    // Markdown heading
    const mdMatch = MARKDOWN_HEADING_REGEX.exec(line);
    if (mdMatch && options.autoDetectSubjects) {
      const candidate = mdMatch[1].replace(/[:\-–—]+$/, '').trim();
      if (candidate) currentSubject = candidate;
      continue;
    }

    // Pure colon heading like "Operating Systems:"
    const colonHeadingMatch = COLON_HEADING_REGEX.exec(line);
    if (colonHeadingMatch && options.autoDetectSubjects) {
      const candidate = colonHeadingMatch[1].trim();
      if (candidate && !UNIT_BARE_REGEX.test(candidate)) {
        currentSubject = candidate;
        continue;
      }
    }

    // Strip leading bullets / numbering
    line = line
      .replace(/^[•●▪◦‣▸►*+\-–—✓✔☐☑□■]+\s*/, '')
      .replace(/^\(?\d{1,3}[.)]\s+/, '')
      .replace(/^\(?[a-zA-Z][.)]\s+/, '')
      .trim();

    if (!line || line.length < 3 || NOISE_LINE_REGEX.test(line)) continue;

    // Module / Unit / Chapter headings
    const unitMatch = UNIT_HEADING_REGEX.exec(line);
    if (unitMatch) {
      const nextNonEmpty = lines
        .slice(i + 1)
        .map((l) => l.trim())
        .find(Boolean);
      const nextIsSubItem = Boolean(
        nextNonEmpty &&
          !UNIT_HEADING_REGEX.test(nextNonEmpty) &&
          !COLON_HEADING_REGEX.test(nextNonEmpty) &&
          !MARKDOWN_HEADING_REGEX.test(nextNonEmpty)
      );

      if (options.autoDetectSubjects && nextIsSubItem) {
        const cleanUnitTitle = unitMatch[1]
          .replace(/\(\s*\d+(?:\.\d+)?\s*(?:hrs?|hours?|h|marks?)\s*\)/gi, '')
          .replace(/[:\-–—]+$/, '')
          .trim();
        if (cleanUnitTitle) {
          currentSubject = cleanUnitTitle;
          continue;
        }
      } else {
        line = unitMatch[1].trim();
      }
    }

    // Support explicit "Subject | Topic" or "Subject :: Topic"
    let rowSubject = currentSubject;
    if (line.includes('::')) {
      const [subjPart, ...rest] = line.split('::');
      if (subjPart.trim() && rest.join('::').trim()) {
        rowSubject = subjPart.trim();
        line = rest.join('::').trim();
      }
    } else if (line.includes('|')) {
      const parts = line.split('|').map((p) => p.trim()).filter(Boolean);
      if (parts.length >= 2 && parts[0].length <= 40) {
        rowSubject = parts[0];
        line = parts.slice(1).join(' ');
      }
    }

    const meta = extractInlineMeta(line, {
      hours: options.defaultHours,
      priority: options.defaultPriority,
      stage: options.defaultStage,
    });

    if (!meta.title || meta.title.length < 2 || NOISE_LINE_REGEX.test(meta.title)) {
      continue;
    }

    const dedupeKey = `${rowSubject.toLowerCase()}::${meta.title.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    rows.push({
      rowId: makeRowId(),
      selected: true,
      title: meta.title,
      subject: rowSubject || 'General',
      estimatedHours: String(meta.estimatedHours),
      priority: meta.priority,
      weightage: meta.weightage,
      revisionStage: meta.revisionStage,
    });
  }

  return rows;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function PdfImportModal({
  isOpen,
  onClose,
  onImportTopics,
  existingSubjects = [],
  defaultSubject = '',
}: PdfImportModalProps) {
  const [activeTab, setActiveTab] = useState<InputTab>('upload');
  const [pastedText, setPastedText] = useState('');
  const [rawExtractedText, setRawExtractedText] = useState('');
  const [showRawText, setShowRawText] = useState(false);

  const [fallbackSubject, setFallbackSubject] = useState(defaultSubject || '');
  const [defaultHoursInput, setDefaultHoursInput] = useState('2');
  const [defaultPriority, setDefaultPriority] = useState<TopicPriority>('medium');
  const [defaultStage, setDefaultStage] = useState<RevisionStage>('first_pass');
  const [autoDetectSubjects, setAutoDetectSubjects] = useState(true);

  const [fileName, setFileName] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [draftRows, setDraftRows] = useState<DraftRow[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const subjectListId = useId();
  const fallbackSubjectId = useId();
  const defaultHoursId = useId();
  const pasteAreaId = useId();

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (defaultSubject && !fallbackSubject) {
      setFallbackSubject(defaultSubject);
    }

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, defaultSubject, fallbackSubject]);

  const uniqueSubjects = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const raw of existingSubjects) {
      const cleaned = raw.trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(cleaned);
    }
    return list.sort((a, b) => a.localeCompare(b));
  }, [existingSubjects]);

  const getNumericDefaultHours = useCallback((): number => {
    const parsed = Number.parseFloat(defaultHoursInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return 2;
    return Math.max(0.5, roundOne(parsed));
  }, [defaultHoursInput]);

  const runParser = useCallback(
    (sourceText: string, sourceLabel: string) => {
      const trimmed = sourceText.trim();
      if (!trimmed) {
        setError('Add some syllabus text or upload a file first.');
        setDraftRows([]);
        return;
      }

      const parsed = parseSyllabusText(trimmed, {
        defaultSubject: fallbackSubject.trim() || 'General',
        defaultHours: getNumericDefaultHours(),
        defaultPriority,
        defaultStage,
        autoDetectSubjects,
      });

      setDraftRows(parsed);
      setRawExtractedText(trimmed);

      if (parsed.length === 0) {
        setNotice(null);
        setError(
          `No syllabus topics could be detected from ${sourceLabel}. Try placing one topic per line or inspect the extracted text.`
        );
        setShowRawText(true);
      } else {
        setError(null);
        setNotice(
          `Parsed ${parsed.length} ${
            parsed.length === 1 ? 'topic' : 'topics'
          } from ${sourceLabel}. Review or edit below before importing.`
        );
      }
    },
    [
      fallbackSubject,
      getNumericDefaultHours,
      defaultPriority,
      defaultStage,
      autoDetectSubjects,
    ]
  );

  const handleFile = useCallback(
    async (file: File) => {
      setError(null);
      setNotice(null);

      if (file.size > MAX_FILE_BYTES) {
        setError('File exceeds the 15 MB limit. Try pasting just the syllabus text.');
        return;
      }

      const lowerName = file.name.toLowerCase();
      const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
      const isText =
        file.type.startsWith('text/') ||
        lowerName.endsWith('.txt') ||
        lowerName.endsWith('.md') ||
        lowerName.endsWith('.csv');

      if (!isPdf && !isText) {
        setError('Supported formats: .pdf, .txt, .md, and .csv.');
        return;
      }

      setFileName(file.name);
      setIsExtracting(true);

      try {
        let extracted = '';
        if (isPdf) {
          extracted = await extractTextFromPdfFile(file);
          if (extracted.trim().length < 20) {
            setRawExtractedText('');
            setDraftRows([]);
            setError(
              'Could not extract selectable text from this PDF (it may be scanned or use custom font encoding). Open the PDF, copy the syllabus text, and paste it in the "Paste Syllabus" tab.'
            );
            setIsExtracting(false);
            return;
          }
        } else {
          extracted = await file.text();
        }

        setPastedText(extracted);
        runParser(extracted, file.name);
      } catch {
        setError(
          'Failed to read that file in the browser. Try copying and pasting the outline into the "Paste Syllabus" tab.'
        );
      } finally {
        setIsExtracting(false);
      }
    },
    [runParser]
  );

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const selectedRows = useMemo(
    () => draftRows.filter((row) => row.selected && row.title.trim() !== ''),
    [draftRows]
  );

  const totalSelectedHours = useMemo(
    () =>
      roundOne(
        selectedRows.reduce((sum, row) => {
          const parsed = Number.parseFloat(row.estimatedHours);
          return sum + (Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
        }, 0)
      ),
    [selectedRows]
  );

  const allSelected =
    draftRows.length > 0 && draftRows.every((row) => row.selected);

  const toggleAllRows = () => {
    const next = !allSelected;
    setDraftRows((prev) => prev.map((row) => ({ ...row, selected: next })));
  };

  const updateRow = (rowId: string, patch: Partial<DraftRow>) => {
    setDraftRows((prev) =>
      prev.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row))
    );
  };

  const removeRow = (rowId: string) => {
    setDraftRows((prev) => prev.filter((row) => row.rowId !== rowId));
  };

  const addBlankRow = () => {
    setDraftRows((prev) => [
      ...prev,
      {
        rowId: makeRowId(),
        selected: true,
        title: '',
        subject: fallbackSubject.trim() || 'General',
        estimatedHours: String(getNumericDefaultHours()),
        priority: defaultPriority,
        weightage: '',
        revisionStage: defaultStage,
      },
    ]);
  };

  const handleImport = () => {
    if (selectedRows.length === 0) {
      setError('Select at least one topic with a title to import.');
      return;
    }

    const payload: ImportedTopicInput[] = selectedRows.map((row) => {
      const parsedHrs = Number.parseFloat(row.estimatedHours);
      const estimatedHours =
        Number.isFinite(parsedHrs) && parsedHrs > 0
          ? Math.max(0.5, roundOne(parsedHrs))
          : getNumericDefaultHours();

      let weightage: number | undefined;
      if (row.weightage.trim() !== '') {
        const parsedWt = Number.parseFloat(row.weightage);
        if (Number.isFinite(parsedWt) && parsedWt >= 0) {
          weightage = roundOne(parsedWt);
        }
      }

      return {
        title: row.title.trim(),
        subject: row.subject.trim() || fallbackSubject.trim() || 'General',
        estimatedHours,
        priority: row.priority,
        weightage,
        revisionStage: row.revisionStage,
      };
    });

    onImportTopics(payload);

    // Reset modal state cleanly after successful import
    setDraftRows([]);
    setPastedText('');
    setRawExtractedText('');
    setFileName(null);
    setError(null);
    setNotice(null);
    setShowRawText(false);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-xs sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A]"
      >
        {/* Header */}
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4 sm:px-6 dark:border-[#1E293B]">
          <div>
            <h2
              id={headingId}
              className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]"
            >
              <FileUp className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" />
              <span>Import Syllabus (PDF / Text / CSV)</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Parsed 100% locally in your browser — files never leave your device.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] transition hover:border-rose-300 hover:text-rose-600 dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-400 dark:hover:border-rose-500/40 dark:hover:text-rose-400"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          {/* Tabs */}
          <div
            role="tablist"
            aria-label="Syllabus import method"
            className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1 dark:border-[#1E293B] dark:bg-[#0B1120]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'upload'}
              onClick={() => setActiveTab('upload')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                activeTab === 'upload'
                  ? 'bg-white text-[#4F46E5] shadow-xs dark:bg-[#1E293B] dark:text-indigo-300'
                  : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload PDF / Text / CSV</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'paste'}
              onClick={() => setActiveTab('paste')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                activeTab === 'paste'
                  ? 'bg-white text-[#4F46E5] shadow-xs dark:bg-[#1E293B] dark:text-indigo-300'
                  : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              <span>Paste Syllabus Outline</span>
            </button>
          </div>

          {/* Default Parsing Settings */}
          <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-3.5 sm:grid-cols-12 dark:border-[#1E293B] dark:bg-[#0B1120]/70">
            <div className="sm:col-span-4">
              <label
                htmlFor={fallbackSubjectId}
                className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-300"
              >
                Default Subject
              </label>
              <input
                id={fallbackSubjectId}
                type="text"
                list={subjectListId}
                value={fallbackSubject}
                onChange={(e) => setFallbackSubject(e.target.value)}
                placeholder="e.g., Operating Systems"
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9]"
              />
              <datalist id={subjectListId}>
                {uniqueSubjects.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor={defaultHoursId}
                className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-300"
              >
                Default Hrs
              </label>
              <input
                id={defaultHoursId}
                type="number"
                min="0.5"
                max="20"
                step="0.5"
                value={defaultHoursInput}
                onChange={(e) => setDefaultHoursInput(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9]"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                Default Priority
              </label>
              <select
                value={defaultPriority}
                onChange={(e) => setDefaultPriority(e.target.value as TopicPriority)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9]"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                Default Stage
              </label>
              <select
                value={defaultStage}
                onChange={(e) => setDefaultStage(e.target.value as RevisionStage)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9]"
              >
                <option value="first_pass">1st Pass</option>
                <option value="rev_1">Rev 1</option>
                <option value="rev_2">Rev 2</option>
              </select>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#475569] sm:col-span-12 dark:text-slate-300">
              <input
                type="checkbox"
                checked={autoDetectSubjects}
                onChange={(e) => setAutoDetectSubjects(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#4F46E5]"
              />
              <span>
                Auto-detect headings (<code className="font-mono text-[11px]">Subject:</code>, <code className="font-mono text-[11px]">Module 1:</code>, <code className="font-mono text-[11px]"># Heading</code>) as subjects
              </span>
            </label>
          </div>

          {/* Tab Panel: Upload */}
          {activeTab === 'upload' && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-xl border-2 border-dashed p-6 text-center transition ${
                isDragging
                  ? 'border-[#4F46E5] bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/35'
                  : 'border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#4F46E5]/60 dark:border-[#334155] dark:bg-[#0B1120]/50 dark:hover:border-indigo-400/60'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.txt,.md,.csv,application/pdf,text/plain,text/csv,text/markdown"
                onChange={handleFileInputChange}
                className="sr-only"
              />

              {isExtracting ? (
                <div className="flex flex-col items-center gap-2 py-2">
                  <Loader2 className="h-7 w-7 animate-spin text-[#4F46E5] dark:text-indigo-400" />
                  <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    Extracting text from {fileName}...
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 text-[#4F46E5] dark:bg-indigo-950/70 dark:text-indigo-300">
                    <Upload className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    Drop your syllabus PDF, TXT, MD, or CSV here
                  </p>
                  <p className="max-w-md text-xs text-[#64748B] dark:text-slate-400">
                    Supports text-based PDFs, bulleted outlines, and CSV files with columns like{' '}
                    <span className="font-mono">title, subject, hours, priority, marks</span>.
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                  >
                    <FileUp className="h-3.5 w-3.5" />
                    <span>Choose File</span>
                  </button>
                  {fileName && (
                    <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#475569] dark:text-slate-300">
                      <FileText className="h-3 w-3" />
                      <span>Last loaded: {fileName}</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tab Panel: Paste */}
          {activeTab === 'paste' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor={pasteAreaId}
                  className="text-xs font-semibold text-[#475569] dark:text-slate-300"
                >
                  Paste syllabus lines (one topic per line)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPastedText(SAMPLE_SYLLABUS);
                      setError(null);
                    }}
                    className="text-xs font-semibold text-[#4F46E5] transition hover:underline dark:text-indigo-300"
                  >
                    Load Sample
                  </button>
                  {pastedText && (
                    <button
                      type="button"
                      onClick={() => {
                        setPastedText('');
                        setError(null);
                      }}
                      className="text-xs font-medium text-[#64748B] transition hover:text-rose-600 dark:text-slate-400"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <textarea
                id={pasteAreaId}
                rows={7}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder={`Example:\nOperating Systems:\n- Process Scheduling (2.5h, high, 15 marks)\n- Deadlocks & Banker's Algorithm (2h)\n\nDBMS:\n- Normalization: 1NF to BCNF (3h, high)`}
                className="w-full resize-y rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-xs leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4F46E5] focus:bg-white focus:outline-none dark:border-[#334155] dark:bg-[#0B1120] dark:text-[#F1F5F9] dark:placeholder:text-slate-500 dark:focus:border-indigo-400"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => runParser(pastedText, 'pasted outline')}
                  disabled={!pastedText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Parse Topics</span>
                </button>
              </div>
            </div>
          )}

          {/* Feedback Banners */}
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {notice && !error && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/50 dark:text-emerald-200"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{notice}</span>
            </div>
          )}

          {/* Optional Raw Extracted Text Toggle */}
          {rawExtractedText && (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] dark:border-[#1E293B] dark:bg-[#0B1120]/60">
              <button
                type="button"
                onClick={() => setShowRawText((prev) => !prev)}
                aria-expanded={showRawText}
                className="flex w-full items-center justify-between px-3.5 py-2 text-xs font-semibold text-[#475569] dark:text-slate-300"
              >
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  <span>Inspect Raw Extracted Text</span>
                </span>
                {showRawText ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>
              {showRawText && (
                <div className="border-t border-[#E2E8F0] p-3 dark:border-[#1E293B]">
                  <pre className="max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-[#334155] dark:text-slate-300">
                    {rawExtractedText}
                  </pre>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('paste');
                      setPastedText(rawExtractedText);
                    }}
                    className="mt-2 text-[11px] font-semibold text-[#4F46E5] hover:underline dark:text-indigo-300"
                  >
                    Edit text in Paste tab &amp; re-parse
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Preview & Bulk Edit Table */}
          {draftRows.length > 0 && (
            <div className="space-y-2.5 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAllRows}
                      className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#4F46E5]"
                    />
                    <span>
                      Select All ({selectedRows.length}/{draftRows.length})
                    </span>
                  </label>
                  <span className="font-mono text-xs text-[#64748B] dark:text-slate-400">
                    Total: {formatHours(totalSelectedHours)}h
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      runParser(rawExtractedText || pastedText, fileName || 'current text')
                    }
                    className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#475569] transition hover:border-[#4F46E5] hover:text-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300"
                  >
                    Re-parse
                  </button>
                  <button
                    type="button"
                    onClick={addBlankRow}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#4F46E5] transition hover:border-[#4F46E5] dark:border-[#334155] dark:bg-[#1E293B] dark:text-indigo-300"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Add Row</span>
                  </button>
                </div>
              </div>

              <div className="max-h-72 overflow-auto rounded-xl border border-[#E2E8F0] dark:border-[#1E293B]">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead className="sticky top-0 z-10 border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-semibold tracking-wider text-[#64748B] uppercase dark:border-[#1E293B] dark:bg-[#1E293B] dark:text-slate-300">
                    <tr>
                      <th className="w-9 px-2.5 py-2 text-center">On</th>
                      <th className="px-2.5 py-2">Topic Title</th>
                      <th className="w-36 px-2.5 py-2">Subject</th>
                      <th className="w-20 px-2.5 py-2">Hrs</th>
                      <th className="w-24 px-2.5 py-2">Priority</th>
                      <th className="w-20 px-2.5 py-2">Marks</th>
                      <th className="w-24 px-2.5 py-2">Stage</th>
                      <th className="w-10 px-2 py-2" aria-label="Remove" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] bg-white dark:divide-[#1E293B] dark:bg-[#0F172A]">
                    {draftRows.map((row) => (
                      <tr
                        key={row.rowId}
                        className={row.selected ? '' : 'opacity-50'}
                      >
                        <td className="px-2.5 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) =>
                              updateRow(row.rowId, { selected: e.target.checked })
                            }
                            aria-label={`Select ${row.title || 'blank row'}`}
                            className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#4F46E5]"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={row.title}
                            onChange={(e) =>
                              updateRow(row.rowId, { title: e.target.value })
                            }
                            placeholder="Topic title..."
                            className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 text-xs font-medium text-[#0F172A] focus:border-[#4F46E5] focus:bg-[#F8FAFC] focus:outline-none dark:text-[#F1F5F9] dark:focus:bg-[#0B1120]"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            list={subjectListId}
                            value={row.subject}
                            onChange={(e) =>
                              updateRow(row.rowId, { subject: e.target.value })
                            }
                            placeholder="General"
                            className="w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 text-xs text-[#475569] focus:border-[#4F46E5] focus:bg-[#F8FAFC] focus:outline-none dark:text-slate-300 dark:focus:bg-[#0B1120]"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            min="0.5"
                            max="100"
                            step="0.5"
                            value={row.estimatedHours}
                            onChange={(e) =>
                              updateRow(row.rowId, { estimatedHours: e.target.value })
                            }
                            className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-1 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9]"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={row.priority}
                            onChange={(e) =>
                              updateRow(row.rowId, {
                                priority: e.target.value as TopicPriority,
                              })
                            }
                            className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-1 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9]"
                          >
                            <option value="high">High</option>
                            <option value="medium">Med</option>
                            <option value="low">Low</option>
                          </select>
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={row.weightage}
                            onChange={(e) =>
                              updateRow(row.rowId, { weightage: e.target.value })
                            }
                            placeholder="—"
                            className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-1 font-mono text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9]"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={row.revisionStage}
                            onChange={(e) =>
                              updateRow(row.rowId, {
                                revisionStage: e.target.value as RevisionStage,
                              })
                            }
                            className="w-full rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-1 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-[#334155] dark:bg-[#1E293B] dark:text-[#F1F5F9]"
                          >
                            <option value="first_pass">1st Pass</option>
                            <option value="rev_1">Rev 1</option>
                            <option value="rev_2">Rev 2</option>
                          </select>
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => removeRow(row.rowId)}
                            aria-label={`Remove ${row.title || 'row'}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#64748B] transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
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
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 sm:px-6 dark:border-[#1E293B] dark:bg-[#0B1120]">
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {selectedRows.length > 0 ? (
              <>
                Ready to add{' '}
                <span className="font-mono font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                  {selectedRows.length}
                </span>{' '}
                {selectedRows.length === 1 ? 'topic' : 'topics'} (
                <span className="font-mono font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                  {formatHours(totalSelectedHours)}h
                </span>
                )
              </>
            ) : (
              'Upload a file or paste text to preview topics.'
            )}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#475569] transition hover:bg-[#F1F5F9] dark:border-[#334155] dark:bg-[#1E293B] dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleImport}
              disabled={selectedRows.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Check className="h-3.5 w-3.5" />
              <span>
                Import {selectedRows.length > 0 ? selectedRows.length : ''}{' '}
                {selectedRows.length === 1 ? 'Topic' : 'Topics'}
              </span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}