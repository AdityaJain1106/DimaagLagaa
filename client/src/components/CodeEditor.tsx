import { useMemo } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { indentWithTab } from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';
import { python } from '@codemirror/lang-python';
import { indentUnit } from '@codemirror/language';
import { EditorView, keymap } from '@codemirror/view';
import type { Language } from '@shared/contracts';

const dimaagTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#0d0618',
      color: '#e8e0f0',
      fontSize: '15px',
      fontFamily: '"JetBrains Mono Variable", monospace',
    },
    '.cm-scroller': {
      backgroundColor: '#0d0618',
      color: '#e8e0f0',
      fontFamily: '"JetBrains Mono Variable", monospace',
    },
    '.cm-content': {
      caretColor: '#4deeea',
      lineHeight: '1.6',
      padding: '12px 0',
      color: '#e8e0f0',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#4deeea',
      borderLeftWidth: '2px',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: '#3b2466',
    },
    '.cm-gutters': {
      backgroundColor: '#0d0618',
      color: '#a090b8',
      borderRight: '1px solid #231540',
    },
    '.cm-activeLine': {
      backgroundColor: '#231540',
    },
    '.cm-activeLineGutter': {
      backgroundColor: '#231540',
      color: '#e8e0f0',
    },
  },
  { dark: true }
);

function getLangExtension(language: Language) {
  switch (language) {
    case 'CPP':
      return cpp();
    case 'PYTHON':
      return python();
    case 'JAVA':
    default:
      return java();
  }
}

interface CodeEditorProps {
  resetKey?: string;
  language: Language;
  onLanguageChange?: (language: Language) => void;
  prefix: string;
  value: string;
  suffix: string;
  support?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function CodeEditor({
  resetKey,
  language,
  onLanguageChange,
  prefix,
  value,
  suffix,
  support,
  onChange,
  disabled = false,
}: CodeEditorProps) {
  const extensions = useMemo(
    () => [
      getLangExtension(language),
      indentUnit.of('    '),
      keymap.of([indentWithTab]),
      dimaagTheme,
    ],
    [language]
  );

  return (
    <div className="flex flex-col border border-line rounded-[4px] bg-surface overflow-hidden">
      {prefix.trim() && (
        <pre className="px-4 py-2 text-[14px] leading-[1.6] text-muted bg-surface/80 border-b border-line/40 overflow-x-auto select-none">
          <code>{prefix.replace(/\n$/, '')}</code>
        </pre>
      )}

      <div className="border-l-2 border-info bg-surface">
        <div className="px-3 py-1.5 flex items-center justify-between gap-2 bg-raised/50 border-b border-line/30">
          <span className="text-[12px] font-bold tracking-wider uppercase text-info">
            YOUR EDIT ({language})
          </span>
          {onLanguageChange && (
            <select
              value={language}
              disabled={disabled}
              onChange={(e) => onLanguageChange(e.target.value as Language)}
              aria-label="Code language"
              className="px-2 py-0.5 text-[12px] font-bold bg-surface border border-line rounded-[2px] text-ink"
            >
              <option value="JAVA">Java</option>
              <option value="CPP">C++</option>
              <option value="PYTHON">Python</option>
            </select>
          )}
        </div>
        <CodeMirror
          key={resetKey ?? language}
          value={value}
          theme="none"
          onChange={onChange}
          editable={!disabled}
          extensions={extensions}
          basicSetup={{
            lineNumbers: true,
            highlightActiveLineGutter: true,
            foldGutter: false,
            dropCursor: true,
            allowMultipleSelections: false,
            indentOnInput: true,
            bracketMatching: true,
            closeBrackets: true,
            autocompletion: false,
          }}
          minHeight="220px"
          maxHeight="380px"
        />
      </div>

      {suffix.trim() && (
        <pre className="px-4 py-2 text-[14px] leading-[1.6] text-muted bg-surface/80 border-t border-line/40 overflow-x-auto select-none">
          <code>{suffix.replace(/^\n/, '')}</code>
        </pre>
      )}

      {support && support.trim() && (
        <details className="border-t border-line/40 bg-raised/30">
          <summary className="px-4 py-2 text-[13px] text-muted cursor-pointer select-none">
            Locked support classes
          </summary>
          <pre className="px-4 py-2 text-[13px] leading-[1.6] text-muted overflow-x-auto">
            <code>{support}</code>
          </pre>
        </details>
      )}
    </div>
  );
}
