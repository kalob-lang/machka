import React, { useEffect, useRef } from 'react';
import { EditorState, RangeSetBuilder } from '@codemirror/state';
import { EditorView, Decoration, DecorationSet, ViewPlugin, ViewUpdate } from '@codemirror/view';
import { linter, Diagnostic, forEachDiagnostic } from '@codemirror/lint';
import { minimalSetup } from 'codemirror';
import { autocompletion } from '@codemirror/autocomplete';
import {
  createCodeMirrorAutocompleteOverrides,
  createKalobSpell,
  createSpellLinter,
} from 'kalob-spell';
import { useApp } from '../AppContext';

interface SpellCheckEditorProps {
  value: string;
  onChange: (value: string) => void;
  onDiagnosticsChange: (diagnostics: readonly Diagnostic[]) => void;
  autofocus?: boolean;
  numberedMemories: Record<number, { source: string, target: string }>;
  isDirty?: boolean;
}

const interjectionMark = Decoration.mark({ class: "syntax-interjection" });
const connectiveMark = Decoration.mark({ class: "syntax-connective" });
const designativeMark = Decoration.mark({ class: "syntax-designative" });
const staffwordMark = Decoration.mark({ class: "syntax-staffword" });
const verbMark = Decoration.mark({ class: "syntax-verb" });
const attributiveMark = Decoration.mark({ class: "syntax-attributive" });
const modificativeMark = Decoration.mark({ class: "syntax-modificative" });
const boldMark = Decoration.mark({ class: "syntax-bold" });

const syntaxHighlightingPlugin = ViewPlugin.fromClass(class {
  decorations: DecorationSet;

  constructor(view: EditorView) {
    this.decorations = this.buildDecorations(view);
  }

  update(update: ViewUpdate) {
    if (update.docChanged || update.viewportChanged) {
      this.decorations = this.buildDecorations(update.view);
    }
  }

  buildDecorations(view: EditorView) {
    const builder = new RangeSetBuilder<Decoration>();
    for (let {from, to} of view.visibleRanges) {
        const visibleText = view.state.doc.sliceString(from, to);
        const wordRegex = /[\p{Letter}\-]+/gu;
        let match;
        while ((match = wordRegex.exec(visibleText)) !== null) {
            const originalWord = match[0];
            const word = originalWord.toLowerCase();
            const start = from + match.index;
            const end = start + word.length;
            
            if (/^[A-Z]/.test(originalWord)) {
                builder.add(start, end, boldMark);
                continue;
            }

            if (/^[aeiouvw]$/.test(word) || /^[aeiouvw][aeiovw]$/.test(word)) {
                builder.add(start, end, interjectionMark);
                continue;
            }
            if (/^([iovw][^aeiouvw]+|[^aeiouvw]+[iovw]|[iovw][^aeiouvw]+[iovw])$/.test(word)) {
                builder.add(start, end, connectiveMark);
                continue;
            }
            if (/^([ae][^aeiouvw]+|[^aeiouvw]+[ae]{1,2}|[ae][^aeiouvw]+[ae])$/.test(word)) {
                builder.add(start, end, designativeMark);
                continue;
            }
            if (/^([^aeiouvw]+|[aeiouvw])u$/.test(word)) {
                builder.add(start, end, staffwordMark);
                continue;
            }
            if (word.endsWith('j')) {
                builder.add(start, end, attributiveMark);
                continue;
            }
            if (word.endsWith('zh')) {
                builder.add(start, end, modificativeMark);
                continue;
            }
            if (/[aeiovw]$/.test(word)) {
                builder.add(start, end, verbMark);
                continue;
            }
        }
    }
    return builder.finish();
  }
}, {
  decorations: v => v.decorations
});

const SpellCheckEditor: React.FC<SpellCheckEditorProps> = ({ value, onChange, onDiagnosticsChange, autofocus, numberedMemories, isDirty }) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const numberedMemoriesRef = useRef(numberedMemories);
  const { spellCheck, autocomplete, syntaxHighlighting } = useApp();

  useEffect(() => {
    numberedMemoriesRef.current = numberedMemories;
  }, [numberedMemories]);

  useEffect(() => {
    const kalobSpell = createKalobSpell({
      getMemories: () => numberedMemoriesRef.current,
    });

    const spellLinter = createSpellLinter(linter, kalobSpell, {
      enabled: spellCheck,
    });

    const extensions = [
      minimalSetup,
      spellLinter,
      EditorView.lineWrapping,
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          onChange(update.state.doc.toString());
        }
        const diagnostics: Diagnostic[] = []
        forEachDiagnostic(update.state, d => diagnostics.push(d))
        onDiagnosticsChange(diagnostics);
      }),
    ];

    if (autocomplete) {
      extensions.push(autocompletion({
        override: createCodeMirrorAutocompleteOverrides(kalobSpell),
      }));
    }

    if (syntaxHighlighting) {
      extensions.push(syntaxHighlightingPlugin);
    }

    const state = EditorState.create({
      doc: value,
      extensions,
    });

    const view = new EditorView({
      state,
      parent: editorRef.current!,
    });

    viewRef.current = view;

    if (autofocus) {
      view.focus();
    }

    return () => {
      if (viewRef.current) {
        viewRef.current.destroy();
        viewRef.current = null;
      }
    };
  }, [autofocus, onChange, onDiagnosticsChange, spellCheck, autocomplete, syntaxHighlighting]);

  useEffect(() => {
    if (viewRef.current && value !== viewRef.current.state.doc.toString()) {
        viewRef.current.dispatch({
            changes: { from: 0, to: viewRef.current.state.doc.length, insert: value }
        });
    }
  }, [value]);

  return <div ref={editorRef} className={isDirty ? 'dirty-outline' : ''} style={{paddingTop: '0.5em', paddingBottom: '0.5em'}}/>;
};

export default SpellCheckEditor;
