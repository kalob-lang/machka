import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';
import { AppProvider } from './AppContext';
import { Abjhad } from './vendor/scripts/Abjhad';
import TranslationEditor from './components/TranslationEditor';
import { SourceProvider } from './SourceContext';

jest.mock('./components/SpellCheckEditor', () => () => <div data-testid="mock-spellcheck-editor" />);

class MockWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  postMessage(data: any) {
    const seg = data.content || '';
    const transData = data.translations?.[seg.trim()];
    const text = typeof transData === 'object' && transData !== null ? transData.text : transData || seg;
    if (this.onmessage) {
      this.onmessage({
        data: {
          task: 'stats',
          stats: {
            sourceWordCount: 1,
            translatedWordCount: 1,
            numSegments: 1,
            avgSourceWords: '1.00',
            numTranslatedSegments: 1,
            avgTranslatedWords: '1.00',
          },
          renderedContent: {
            txt: text,
            md: text,
            html: `<p>${text}</p>`,
            txt_no_notes: text,
            md_no_notes: text,
            html_no_notes: `<p>${text}</p>`,
          },
        },
      } as MessageEvent);
    }
  }
  terminate() {}
}

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe('Per-source transliteration and #[...]# rendering', () => {
  beforeEach(() => {
    localStorage.clear();
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1200 });
    (window as any).Worker = MockWorker;
    (window as any).IntersectionObserver = MockIntersectionObserver;
    window.history.replaceState({}, '', '/');
  });

  test('removes transliteration settings from Settings tab and defaults older sources to disabled', async () => {
    const legacySource = {
      id: 'legacy-1',
      title: 'Legacy Story',
      filename: 'Legacy Story',
      content: 'Hello world.',
      created: 1000,
      modified: 1000,
    };
    localStorage.setItem('sources', JSON.stringify([legacySource]));
    localStorage.setItem('transliterationEnabled', 'true'); // Old session-level setting should be ignored

    render(
      <AppProvider>
        <App />
      </AppProvider>
    );

    // Settings tab no longer has the Transliteration section
    fireEvent.click(screen.getByRole('tab', { name: 'Settings' }));
    expect(screen.queryByRole('heading', { name: 'Transliteration' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Enable Transliteration')).not.toBeInTheDocument();

    // Selecting legacy source shows per-source Transliteration disabled by default
    fireEvent.click(screen.getByRole('tab', { name: 'Source' }));
    fireEvent.click(screen.getByRole('button', { name: 'Legacy Story' }));

    const toggle = (await screen.findByLabelText('Enable Transliteration')) as HTMLInputElement;
    expect(toggle.checked).toBe(false);
  });

  test('persists transliteration per-source without affecting other sources and renders #[...]# in Preview', async () => {
    const sourceA = {
      id: 'source-a',
      title: 'Source A',
      filename: 'Source A',
      content: 'Hello',
      created: 1000,
      modified: 1000,
    };
    const sourceB = {
      id: 'source-b',
      title: 'Source B',
      filename: 'Source B',
      content: 'World',
      created: 2000,
      modified: 2000,
    };
    localStorage.setItem('sources', JSON.stringify([sourceA, sourceB]));
    localStorage.setItem(
      'translations_source-a',
      JSON.stringify({
        __title__: 'kalob #[Untransliterated Title]#',
        Hello: {
          text: 'kalob #[English]# text',
          note: '',
          bookmark: null,
          segmentType: 'Body',
          outlineLevel: 'Level 2',
        },
      })
    );

    render(
      <AppProvider>
        <App />
      </AppProvider>
    );

    // Select Source A and open Export Preview with transliteration disabled -> delimiters stripped, text untransliterated
    fireEvent.click(screen.getByRole('button', { name: 'Source A' }));
    const previewButtons = await screen.findAllByRole('button', { name: 'Preview' });
    fireEvent.click(previewButtons[1]);

    expect(await screen.findAllByText('kalob English text')).toHaveLength(2);
    expect(screen.getAllByText('kalob Untransliterated Title')).toHaveLength(2);

    // Enable transliteration on Source A, choose font and size
    fireEvent.click(screen.getByLabelText('Enable Transliteration'));
    fireEvent.change(await screen.findByLabelText('Font'), { target: { value: 'Andika Regular' } });
    fireEvent.change(screen.getByLabelText(/Font Size Multiplier/), { target: { value: '1.5' } });

    const expectedBody = `${Abjhad.transliterate('kalob')} English ${Abjhad.transliterate('text')}`;
    const expectedTitle = `${Abjhad.transliterate('kalob')} Untransliterated Title`;
    expect(await screen.findAllByText(expectedBody)).toHaveLength(2);
    expect(screen.getAllByText(expectedTitle)).toHaveLength(2);

    // Verify saved on Source A only in localStorage
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('sources') || '[]');
      expect(saved[0].transliterationEnabled).toBe(true);
      expect(saved[0].transliterationFont).toBe('Andika Regular');
      expect(saved[0].transliterationFontSizeMultiplier).toBe(1.5);
      expect(saved[1].transliterationEnabled).toBeUndefined();
    });

    // Switch to Source B -> transliteration should still be disabled
    fireEvent.click(screen.getByRole('button', { name: 'Source B' }));
    const toggleB = (await screen.findByLabelText('Enable Transliteration')) as HTMLInputElement;
    expect(toggleB.checked).toBe(false);
  });

  test('TranslationEditor renders #[...]# untransliterated with per-source settings while preserving raw text in state', async () => {
    const source = {
      id: 'source-tr',
      title: 'Original Title',
      filename: 'Original Title',
      content: 'Segment one',
      transliterationEnabled: true,
      transliterationScript: Abjhad.name,
      transliterationFont: 'Gentium Regular' in Abjhad.fonts ? 'Gentium Regular' : 'Andika Regular',
      transliterationFontSizeMultiplier: 1.4,
    };
    localStorage.setItem(
      'translations_source-tr',
      JSON.stringify({
        __title__: 'kalob #[Keep Title]#',
        'Segment one': {
          text: 'kalob #[Keep Inline]# end',
          note: '',
          bookmark: null,
          segmentType: 'Body',
          outlineLevel: 'Level 2',
        },
      })
    );

    render(
      <AppProvider>
        <SourceProvider source={source}>
          <TranslationEditor
            onSplit={jest.fn()}
            onTranslationsUpdate={jest.fn()}
            onMemoryUpdate={jest.fn()}
            memoryVersion={0}
            scrollToSegment={null}
            onScrollToSegmentHandled={jest.fn()}
            isDirty={false}
            setIsDirty={jest.fn()}
            onSourceUpdate={jest.fn()}
            onNavigateToMemoryTab={jest.fn()}
          />
        </SourceProvider>
      </AppProvider>
    );

    const expectedSeg = `${Abjhad.transliterate('kalob')} Keep Inline ${Abjhad.transliterate('end')}`;
    const expectedTitle = `${Abjhad.transliterate('kalob')} Keep Title`;
    expect(await screen.findByText(expectedSeg)).toBeInTheDocument();
    expect(screen.getByText(expectedTitle)).toBeInTheDocument();

    // The Translated Title input retains the raw #[...]# delimiters for editing
    const titleInput = screen.getByPlaceholderText('Enter translated title') as HTMLInputElement;
    expect(titleInput.value).toBe('kalob #[Keep Title]#');
  });

  test('imports both older .machka files (defaulting to disabled) and newer .machka files (preserving settings)', async () => {
    render(
      <AppProvider>
        <App />
      </AppProvider>
    );

    const importFile = async (machkaObj: any, name: string) => {
      fireEvent.click(screen.getByRole('button', { name: '+' }));
      const input = document.getElementById('import-machka') as HTMLInputElement;
      const file = new File([JSON.stringify(machkaObj)], name, { type: 'application/json' });
      Object.defineProperty(file, 'text', {
        value: async () => JSON.stringify(machkaObj),
      });
      fireEvent.change(input, { target: { files: [file] } });
    };

    // Older .machka file without transliteration fields
    await importFile(
      {
        source: {
          id: 'old-id',
          title: 'Old Imported',
          filename: 'Old Imported',
          content: 'Hello',
        },
        translations: '{}',
        memories: '{}',
        delimiters: '[]',
      },
      'old.machka'
    );

    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('sources') || '[]');
      expect(saved).toHaveLength(1);
      expect(saved[0].filename).toBe('Old Imported');
      expect(saved[0].transliterationEnabled).toBe(false);
    });

    // Newer .machka file with transliteration enabled
    await importFile(
      {
        source: {
          id: 'new-id',
          title: 'New Imported',
          filename: 'New Imported',
          content: 'World',
          transliterationEnabled: true,
          transliterationScript: Abjhad.name,
          transliterationFont: 'Andika Bold',
          transliterationFontSizeMultiplier: 1.8,
        },
        translations: '{}',
        memories: '{}',
        delimiters: '[]',
      },
      'new.machka'
    );

    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('sources') || '[]');
      expect(saved).toHaveLength(2);
      expect(saved[1].filename).toBe('New Imported');
      expect(saved[1].transliterationEnabled).toBe(true);
      expect(saved[1].transliterationScript).toBe(Abjhad.name);
      expect(saved[1].transliterationFont).toBe('Andika Bold');
      expect(saved[1].transliterationFontSizeMultiplier).toBe(1.8);
    });
  });
});
