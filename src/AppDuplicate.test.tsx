import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import pako from 'pako';
import App from './App';
import { AppProvider } from './AppContext';

jest.mock('./components/TranslationEditor', () => () => <div data-testid="mock-translation-editor" />);

class MockWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  postMessage() {
    if (this.onmessage) {
      this.onmessage({
        data: {
          task: 'stats',
          stats: {
            sourceWordCount: 2,
            translatedWordCount: 2,
            numSegments: 1,
            avgSourceWords: '2.00',
            numTranslatedSegments: 1,
            avgTranslatedWords: '2.00',
          },
          renderedContent: {
            txt: '',
            md: '',
            html: '',
            txt_no_notes: '',
            md_no_notes: '',
            html_no_notes: '',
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

describe('App source duplication flow', () => {
  beforeEach(() => {
    localStorage.clear();
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1200 });
    (window as any).Worker = MockWorker;
    (window as any).IntersectionObserver = MockIntersectionObserver;
    window.history.replaceState({}, '', '/');
  });

  const renderAppWithSource = (source: any, rawTranslations?: string) => {
    localStorage.setItem('sources', JSON.stringify([source]));
    if (rawTranslations !== undefined) {
      localStorage.setItem(`translations_${source.id}`, rawTranslations);
    }
    return render(
      <AppProvider>
        <App />
      </AppProvider>
    );
  };

  test('duplicates immediately without popup when no translations are present', async () => {
    const source = {
      id: 'source-empty',
      title: 'Empty Story',
      filename: 'Empty Story',
      content: 'Hello world.',
      created: 1000,
      modified: 1000,
    };

    renderAppWithSource(source, JSON.stringify({}));

    fireEvent.click(screen.getByText('Empty Story'));
    const duplicateBtn = await screen.findByRole('button', { name: 'Duplicate' });
    fireEvent.click(duplicateBtn);

    expect(screen.queryByText(/already has translations present/i)).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Empty Story (Copy)' })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('sources') || '[]')).toHaveLength(2);
  });

  test('prompts when translations exist and supports Cancel, No, and Yes choices', async () => {
    const source = {
      id: 'source-translated',
      title: 'Translated Story',
      filename: 'Translated Story',
      content: 'Hello world.',
      created: 1000,
      modified: 1000,
    };
    const translations = {
      'Hello world.': {
        text: 'salut mon.',
        note: '',
        bookmark: null,
        segmentType: 'Body',
        outlineLevel: 'Level 2',
      },
    };

    renderAppWithSource(source, JSON.stringify(translations));

    fireEvent.click(screen.getByText('Translated Story'));
    const duplicateBtn = await screen.findByRole('button', { name: 'Duplicate' });

    // 1. Cancel keeps only original source
    fireEvent.click(duplicateBtn);
    expect(await screen.findByText(/already has translations present/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByText(/already has translations present/i)).not.toBeInTheDocument();
    });
    expect(JSON.parse(localStorage.getItem('sources') || '[]')).toHaveLength(1);

    // 2. No, Source Only creates duplicate without copying translations
    fireEvent.click(duplicateBtn);
    fireEvent.click(await screen.findByRole('button', { name: 'No, Source Only' }));
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('sources') || '[]')).toHaveLength(2);
    });
    let storedSources = JSON.parse(localStorage.getItem('sources') || '[]');
    const copyWithoutTrans = storedSources[1];
    expect(copyWithoutTrans.filename).toBe('Translated Story (Copy)');
    expect(localStorage.getItem(`translations_${copyWithoutTrans.id}`)).toBeNull();

    // 3. Yes, Include Translations creates duplicate and copies translations
    fireEvent.click(duplicateBtn);
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, Include Translations' }));
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('sources') || '[]')).toHaveLength(3);
    });
    storedSources = JSON.parse(localStorage.getItem('sources') || '[]');
    const copyWithTrans = storedSources[2];
    expect(JSON.parse(localStorage.getItem(`translations_${copyWithTrans.id}`) || '{}')).toEqual(translations);
  });

  test('detects and duplicates compressed translations', async () => {
    const compress = (str: string) =>
      btoa(String.fromCharCode(...pako.deflate(str, { level: 1 })));

    const translations = {
      __title__: 'Kalob Title',
    };
    const source = {
      id: 'source-compressed',
      title: 'Compressed Story',
      filename: 'Compressed Story',
      content: compress('Hello world.'),
      compression: true,
      compressionLevel: 1,
      created: 1000,
      modified: 1000,
    };

    renderAppWithSource(source, compress(JSON.stringify(translations)));

    fireEvent.click(screen.getByText('Compressed Story'));
    const duplicateBtn = await screen.findByRole('button', { name: 'Duplicate' });
    fireEvent.click(duplicateBtn);

    expect(await screen.findByText(/already has translations present/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Include Translations' }));

    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('sources') || '[]')).toHaveLength(2);
    });
    const storedSources = JSON.parse(localStorage.getItem('sources') || '[]');
    const copy = storedSources[1];
    const rawCopyTrans = localStorage.getItem(`translations_${copy.id}`);
    expect(rawCopyTrans).toBeTruthy();
    const binary = atob(rawCopyTrans!);
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    const inflated = pako.inflate(bytes, { to: 'string' });
    expect(JSON.parse(inflated)).toEqual(translations);
  });
});
