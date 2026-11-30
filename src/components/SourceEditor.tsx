import React, { useState, useEffect, useRef } from 'react';
import { Button, Form, Alert, Card, Collapse, Stack, Spinner, ButtonGroup, Row, Col } from 'react-bootstrap';
import SegmentationPreviewModal from './SegmentationPreviewModal';
import { Source } from '../App';
import { CompressionLevel, useApp } from '../AppContext';
import { useSource, getCreationDate } from '../SourceContext';
import pako from 'pako';
import ModeHelpAlert from './ModeHelpAlert';
import { Abjhad } from '../vendor/scripts/Abjhad';
import { formatTransliteratedText } from '../utils/transliteration';

// Helper to decode from base64 Uint8Array
const atobUint8Array = (b64: string) => {
  const byteCharacters = atob(b64);
  const byteNumbers = new Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  return new Uint8Array(byteNumbers);
}

interface SourceEditorProps {
  allSources: Source[];
  onSourceUpdate: (updatedSource: Source) => void;
  onDelete: (sourceId: string) => void;
  onDuplicate: (source: Source) => void;
  translationsVersion: number;
  showPreview: boolean;
  onTogglePreview: () => void;
  shouldScrollToPreview: boolean;
  onScrolledToPreview: () => void;
  translationSanitization: boolean;
}

const SourceEditor: React.FC<SourceEditorProps> = ({
  allSources,
  onSourceUpdate,
  onDelete,
  onDuplicate,
  translationsVersion,
  showPreview,
  onTogglePreview,
  shouldScrollToPreview,
  onScrolledToPreview,
  translationSanitization
}) => {
  const { source, decompressedContent } = useSource();
  const { setError, handleSetItem, updateStorageVersion } = useApp();

  const transliterationEnabled = Boolean(source?.transliterationEnabled);
  const transliterationScript = source?.transliterationScript || Abjhad.name;
  const transliterationFont = source?.transliterationFont || 'System Default';
  const transliterationFontSizeMultiplier = source?.transliterationFontSizeMultiplier ?? 1;
  const isTransliterating = transliterationEnabled && transliterationScript === Abjhad.name;

  const [title, setTitle] = useState('');
  const [filename, setFilename] = useState('');
  const [filenameError, setFilenameError] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [originalTitle, setOriginalTitle] = useState('');
  const [originalFilename, setOriginalFilename] = useState('');
  const [originalContent, setOriginalContent] = useState('');
  const [segmentationRule, setSegmentationRule] = useState('\n');
  const [segmentationRuleError, setSegmentationRuleError] = useState<string | null>(null);
  const [originalSegmentationRule, setOriginalSegmentationRule] = useState('\n');
  const [cancelTriggers, setCancelTriggers] = useState('');
  const [originalCancelTriggers, setOriginalCancelTriggers] = useState('');
  const [showSegPreview, setShowSegPreview] = useState(false);
  const [stats, setStats] = useState<Record<string, number | string>>({});
  const [sourceSize, setSourceSize] = useState(0);
  const [renderedContent, setRenderedContent] = useState({ txt: '', md: '', html: '', txt_no_notes: '', md_no_notes: '', html_no_notes: '' });
  const [translatedTitle, setTranslatedTitle] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isExecutingSegmentation, setIsExecutingSegmentation] = useState(false);
  const [isCompressed, setIsCompressed] = useState(false);
  const [compressionLevel, setCompressionLevel] = useState<CompressionLevel>(1);
  const [originalCompression, setOriginalCompression] = useState(false);
  const [originalCompressionLevel, setOriginalCompressionLevel] = useState(1);
  const [includeNotes, setIncludeNotes] = useState(true);
  const exportSectionRef = useRef<HTMLDivElement>(null);
  const loadedSourceIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (shouldScrollToPreview && !isLoading && exportSectionRef.current) {
      exportSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      onScrolledToPreview();
    }
  }, [shouldScrollToPreview, isLoading, onScrolledToPreview]);

  const calculateSourceSize = (sourceId: string) => {
    let total = 0;
    const keys = [
        `translations_${sourceId}`,
        `memories_${sourceId}`,
        `delimiters_${sourceId}`
    ];
    const sourcesStr = localStorage.getItem('sources');
    if (sourcesStr) {
        const sources = JSON.parse(sourcesStr);
        const currentSource = sources.find((s: Source) => s.id === sourceId);
        if (currentSource) {
            total += new Blob([JSON.stringify(currentSource)]).size;
        }
    }
    keys.forEach(key => {
        const value = localStorage.getItem(key);
        if (value) {
            total += new Blob([value]).size;
        }
    });
    return total;
  };

  const validateRegex = (rule: string) => {
    try {
      new RegExp(rule);
      setSegmentationRuleError(null);
      return true;
    } catch (e: any) {
      setSegmentationRuleError(e.message);
      return false;
    }
  };

  const sourceId = source?.id;
  const sourceTitle = source?.title || '';
  const sourceFilename = source?.filename || '';
  const sourceRule = source?.segmentationRule || '\n';
  const sourceCancelTriggers = source?.cancelTriggers?.join('\n') || '';
  const sourceCompression = source?.compression || false;
  const sourceCompressionLevel = source?.compressionLevel === undefined ? 1 : source.compressionLevel;

  useEffect(() => {
    if (!sourceId) {
      loadedSourceIdRef.current = null;
      return;
    }
    setTitle(sourceTitle);
    setFilename(sourceFilename);
    setFilenameError(null);
    setContent(decompressedContent);
    setOriginalTitle(sourceTitle);
    setOriginalFilename(sourceFilename);
    setOriginalContent(decompressedContent);
    setSegmentationRule(sourceRule);
    setOriginalSegmentationRule(sourceRule);
    setCancelTriggers(sourceCancelTriggers);
    setOriginalCancelTriggers(sourceCancelTriggers);
    validateRegex(sourceRule);
    setIsCompressed(sourceCompression);
    setCompressionLevel(sourceCompressionLevel);
    setOriginalCompression(sourceCompression);
    setOriginalCompressionLevel(sourceCompressionLevel);
  }, [
    sourceId,
    sourceTitle,
    sourceFilename,
    decompressedContent,
    sourceRule,
    sourceCancelTriggers,
    sourceCompression,
    sourceCompressionLevel,
  ]);

  useEffect(() => {
    if (!sourceId) return;

    if (loadedSourceIdRef.current !== sourceId) {
      setIsLoading(true);
      loadedSourceIdRef.current = sourceId;
    }
    setSourceSize(calculateSourceSize(sourceId));

    let translations: Record<string, any> = {};
    const rawTranslations = localStorage.getItem(`translations_${sourceId}`);
    if (rawTranslations) {
      try {
        let decompressed = rawTranslations;
        if (sourceCompression) {
          decompressed = pako.inflate(atobUint8Array(rawTranslations), { to: 'string' });
        }
        translations = JSON.parse(decompressed);
      } catch (e: any) {
        setError({ title: 'Data Error', message: `Could not read translations: ${e.message}` });
      }
    }
    setTranslatedTitle((translations as any)['__title__'] || '');

    let workerTranslations = { ...translations };
    Object.keys(workerTranslations).forEach(key => {
      const data = workerTranslations[key];
      if (typeof data === 'object' && data !== null && data.text) {
        workerTranslations[key] = {
          ...data,
          text: formatTransliteratedText(data.text, isTransliterating, transliterationScript),
        };
      } else if (typeof data === 'string') {
        workerTranslations[key] = formatTransliteratedText(data, isTransliterating, transliterationScript);
      }
    });

    const worker = new Worker(process.env.PUBLIC_URL + '/worker.js');
    worker.onmessage = (e) => {
      if (e.data.task === 'stats') {
        setStats(e.data.stats);
        setRenderedContent(e.data.renderedContent);
        setIsLoading(false);
      }
    };
    worker.postMessage({
      task: 'stats',
      content: decompressedContent,
      segmentationRule: sourceRule,
      cancelTriggers: sourceCancelTriggers.split('\n'),
      translations: workerTranslations,
      translationSanitization
    });

    return () => {
      worker.terminate();
    };
  }, [
    sourceId,
    sourceCompression,
    sourceRule,
    sourceCancelTriggers,
    decompressedContent,
    translationsVersion,
    setError,
    translationSanitization,
    isTransliterating,
    transliterationScript,
  ]);



  const handleContentSave = () => {
    if (!source) return;

    const isDuplicate = allSources.some(s => s.id !== source.id && s.filename === filename);
    if (isDuplicate) {
      setFilenameError('A source with this filename already exists.');
      return;
    }

    if (!validateRegex(segmentationRule)) {
      return;
    }

    // If compression has changed, convert associated data first.
    if (isCompressed !== originalCompression) {
      const keysToConvert = [`translations_${source.id}`, `memories_${source.id}`, `delimiters_${source.id}`];
      
      for (const key of keysToConvert) {
        const rawValue = localStorage.getItem(key);
        if (!rawValue) continue;

        let parsedData;
        try {
          let decompressed = rawValue;
          if (originalCompression) { // If it WAS compressed, decompress it
            decompressed = pako.inflate(atobUint8Array(rawValue), { to: 'string' });
          }
          parsedData = JSON.parse(decompressed);
        } catch (e: any) {
          setError({ title: 'Data Conversion Error', message: `Could not read existing data for ${key} while changing compression: ${e.message}. Aborting.` });
          return;
        }

        const stringifiedValue = JSON.stringify(parsedData);
        let valueToStore = stringifiedValue;
        if (isCompressed) { // If the NEW format is compressed, compress it
          try {
            const compressed = pako.deflate(stringifiedValue, { level: compressionLevel });
            valueToStore = btoa(String.fromCharCode(...compressed));
          } catch (err: any) {
            setError({ title: 'Compression Error', message: `Failed to convert and compress data for ${key}: ${err.message}` });
            return;
          }
        }
        
        if (!handleSetItem(key, valueToStore)) {
            // handleSetItem already set the error, just need to abort
            return;
        }
      }
      updateStorageVersion();
    }

    let finalContent = content;
    if (isCompressed) {
      try {
        const compressed = pako.deflate(content, { level: compressionLevel });
        finalContent = btoa(String.fromCharCode(...compressed));
      } catch (err: any) {
        setError({ title: 'Compression Error', message: `Failed to compress content: ${err.message}` });
        return; // Abort save
      }
    }

    const updatedSource: Source = {
      ...source,
      title,
      filename,
      content: finalContent,
      cancelTriggers: cancelTriggers.split('\n').filter(t => t.trim() !== ''),
      compression: isCompressed,
      compressionLevel: compressionLevel
    };

    onSourceUpdate(updatedSource);
    setOriginalTitle(title);
    setOriginalContent(content);
    setOriginalFilename(filename);
    setOriginalCompression(isCompressed);
    setOriginalCompressionLevel(compressionLevel as number);
  };

  const handleContentDiscard = () => {
    setTitle(originalTitle);
    setContent(originalContent);
    setFilename(originalFilename);
    setFilenameError(null);
    setSegmentationRule(originalSegmentationRule);
    setSegmentationRuleError(null);
    setCancelTriggers(originalCancelTriggers);
    setIsCompressed(originalCompression);
    setCompressionLevel(originalCompressionLevel as pako.DeflateFunctionOptions['level']);
  };

  const handleSegmentationSave = () => {
    if (source && validateRegex(segmentationRule)) {
      setIsExecutingSegmentation(true);
      const worker = new Worker(process.env.PUBLIC_URL + '/worker.js');
      worker.onmessage = (e) => {
        if (e.data.task === 'segment') {
          const { newDelimiters, newTranslations } = e.data;
          let success = true;
          
          const delimitersString = JSON.stringify(newDelimiters);
          let delimitersToStore = delimitersString;
          if(source.compression) {
            delimitersToStore = btoa(String.fromCharCode(...pako.deflate(delimitersString, { level: source.compressionLevel })));
          }
          success = success && handleSetItem(`delimiters_${source.id}`, delimitersToStore);

          const translationsString = JSON.stringify(newTranslations);
          let translationsToStore = translationsString;
          if(source.compression) {
            translationsToStore = btoa(String.fromCharCode(...pako.deflate(translationsString, { level: source.compressionLevel })));
          }
          success = success && handleSetItem(`translations_${source.id}`, translationsToStore);

          if (success) {
            onSourceUpdate({ 
              ...source, 
              segmentationRule,
              cancelTriggers: cancelTriggers.split('\n').filter(t => t.trim() !== '')
            });
            setOriginalSegmentationRule(segmentationRule);
            setOriginalCancelTriggers(cancelTriggers);
            setShowSegPreview(false);
          }
          setIsExecutingSegmentation(false);
        }
      };

      let oldTranslations = {};
      const rawTranslations = localStorage.getItem(`translations_${source.id}`);
      if (rawTranslations) {
        try {
          let decompressed = rawTranslations;
          if (source.compression) {
            decompressed = pako.inflate(atobUint8Array(rawTranslations), { to: 'string' });
          }
          oldTranslations = JSON.parse(decompressed);
        } catch (e: any) {
          setError({ title: 'Data Error', message: `Could not read translations for segmentation: ${e.message}` });
        }
      }
      worker.postMessage({ 
        task: 'segment', 
        content: decompressedContent, 
        segmentationRule, 
        cancelTriggers: cancelTriggers.split('\n').filter(t => t.trim() !== ''),
        oldTranslations 
      });
    }
  };

  const handleDelete = () => {
    if (source && window.confirm('Are you sure you want to delete this source? This action cannot be undone.')) {
      onDelete(source.id);
    }
  };

  const handleDuplicate = () => {
    if (source) {
      onDuplicate(source);
    }
  };

  const handleTransliterationEnabledChange = (enabled: boolean) => {
    if (!source) return;
    onSourceUpdate({
      ...source,
      transliterationEnabled: enabled,
      transliterationScript: source.transliterationScript || Abjhad.name,
      transliterationFont: source.transliterationFont || 'System Default',
      transliterationFontSizeMultiplier: source.transliterationFontSizeMultiplier ?? 1,
    });
  };

  const handleTransliterationChange = (
    updates: Partial<Pick<Source, 'transliterationScript' | 'transliterationFont' | 'transliterationFontSizeMultiplier'>>
  ) => {
    if (!source) return;
    onSourceUpdate({
      ...source,
      ...updates,
    });
  };

  const saveFile = async (content: string, filename: string, mimeType: string) => {
    if ('showSaveFilePicker' in window) {
      try {
        const fileHandle = await (window as any).showSaveFilePicker({
          suggestedName: filename,
          types: [{
            description: 'File',
            accept: { [mimeType]: ['.' + filename.split('.').pop()] },
          }],
        });
        const writable = await fileHandle.createWritable();
        await writable.write(content);
        await writable.close();
        // alert('File saved successfully!');
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          setError({ title: 'File Save Error', message: `Failed to save file: ${err.message}` });
        }
      }
    } else {
      // Fallback for browsers that do not support showSaveFilePicker
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      // alert('File downloaded successfully!');
    }
  };

  const handleExport = (format: 'txt' | 'md' | 'html') => {
    const contentToExport = includeNotes ? renderedContent[format] : renderedContent[`${format}_no_notes`];
    let mimeType = 'text/plain';
    let extension = format;
    if (format === 'html') {
      mimeType = 'text/html';
    } else if (format === 'md') {
      mimeType = 'text/markdown';
    }
    saveFile(contentToExport, `${filename}_translated.${extension}`, mimeType);
  };

  const handleSaveMachkaAs = () => {
    if (!source) return;

    // We read raw from localStorage to preserve compression
    const machkaData = {
      source: { ...source, filename, compression: isCompressed, compressionLevel },
      translations: localStorage.getItem(`translations_${source.id}`) || '{}',
      memories: localStorage.getItem(`memories_${source.id}`) || '{}',
      delimiters: localStorage.getItem(`delimiters_${source.id}`) || '[]',
    };
    saveFile(JSON.stringify(machkaData, null, 2), `${filename}.machka`, 'application/json');
  };

  const handleCopy = () => {
    const contentToCopy = includeNotes ? renderedContent.txt : renderedContent.txt_no_notes;
    navigator.clipboard.writeText(contentToCopy).then(() => {
      alert('Copied to clipboard!');
    }, () => {
      alert('Failed to copy!');
    });
  };

  const isContentChanged = title !== originalTitle || content !== originalContent || filename !== originalFilename || isCompressed !== originalCompression || compressionLevel !== originalCompressionLevel || cancelTriggers !== originalCancelTriggers;

  if (!source) {
    return <div>
      <ModeHelpAlert mode="source" className="mt-4" />
      <p>Please select a source from the sidebar to edit.</p>
    </div>;
  }

  return (
    <div>
      {isLoading ? (
        <Spinner animation="border" role="status">
          <span className="visually-hidden">Loading...</span>
        </Spinner>
      ) : (
        <>
          <ModeHelpAlert mode="source" className='mt-4'/>
          <Form noValidate className='mt-2'>
            <Form.Group controlId="filename">
              <Form.Label>Filename</Form.Label>
              <Form.Control 
                type="text" 
                placeholder="Enter filename" 
                value={filename} 
                onChange={(e) => { setFilename(e.target.value); setFilenameError(null); }}
                isInvalid={!!filenameError}
              />
              <Form.Control.Feedback type="invalid">
                {filenameError}
              </Form.Control.Feedback>
            </Form.Group>
            <Row className='mt-3'>
              <Col>
                <Form.Group controlId="createdOn">
                  <Form.Label>Created On</Form.Label>
                  <Form.Control
                    type="text"
                    readOnly
                    plaintext
                    value={new Date(getCreationDate(source)).toLocaleString()}
                  />
                </Form.Group>
              </Col>
              <Col>
                <Form.Group controlId="modifiedOn">
                  <Form.Label>Modified On</Form.Label>
                  <Form.Control
                    type="text"
                    readOnly
                    plaintext
                    value={source.modified ? new Date(source.modified).toLocaleString() : 'N/A'}
                  />
                </Form.Group>
              </Col>
            </Row>
            <Form.Group controlId="sourceTitle" className="mt-2">
              <Form.Label>Title</Form.Label>
              <Form.Control 
                type="text" 
                placeholder="Enter title" 
                value={title} 
                onChange={(e) => setTitle(e.target.value)} 
              />
            </Form.Group>
            <Form.Group controlId="sourceContent" className="mt-2">
              <Form.Label>Content</Form.Label>
              <Form.Control 
                as="textarea" 
                rows={10} 
                placeholder="Enter content" 
                value={content} 
                onChange={(e) => setContent(e.target.value)} 
              />
            </Form.Group>
            <Stack direction='horizontal' gap={3}>
              <Button variant="primary" onClick={handleContentSave} className="mt-2" disabled={!isContentChanged || !!filenameError || !!segmentationRuleError}>Save</Button>
              <Button variant="secondary" onClick={handleContentDiscard} className="mt-2 ml-2" disabled={!isContentChanged}>Discard Changes</Button>
              <Button variant="success" onClick={handleSaveMachkaAs} className="mt-2 ml-2">Save MACHKA file as...</Button>
              <Button variant="info" onClick={handleDuplicate} className="mt-2 ml-2 ms-auto">Duplicate</Button>
              <Button variant="danger" onClick={handleDelete} className="mt-2 ml-2">Delete</Button>
            </Stack>
          </Form>

          <Card className="mt-4">
            <Card.Header>Segmentation</Card.Header>
            <Card.Body>
              <Form.Group controlId="segmentationRule" className="mt-2">
                <Form.Label>Regular Expression</Form.Label>
                <Alert variant="warning">
                  Changing the segmentation regular expression or cancel triggers will erase existing translations unless there is a segment with an exactly matching source text.
                </Alert>
                <Form.Control 
                  type="text" 
                  placeholder="Enter regex" 
                  value={segmentationRule} 
                  onChange={(e) => { 
                    const val = e.target.value;
                    setSegmentationRule(val);
                    validateRegex(val);
                  }} 
                  isInvalid={!!segmentationRuleError}
                  list='defaultSegmentationRules'
                />
                <Form.Control.Feedback type="invalid">
                  {segmentationRuleError}
                </Form.Control.Feedback>
              </Form.Group>
              <datalist id='defaultSegmentationRules'>
                <option value='\n'/>
                <option value='\. '/>
                <option value='\.|;'/>
                <option value={"[\\.:;?!][\\s\"']*|,\\s*\""}/>
              </datalist>

              <Form.Group controlId="cancelTriggers" className="mt-3">
                <Form.Label>Cancel Triggers</Form.Label>
                <Form.Control 
                  as="textarea" 
                  rows={3} 
                  placeholder="Enter cancel triggers (one per line) e.g., Mr." 
                  value={cancelTriggers} 
                  onChange={(e) => setCancelTriggers(e.target.value)} 
                />
                <Form.Text muted>
                  Segments ending with these exact sequences before a split will be merged. One trigger per line.
                </Form.Text>
              </Form.Group>

              <Stack direction="horizontal" gap={2} className="mt-4">
                <Button variant="info" onClick={() => setShowSegPreview(true)} disabled={isExecutingSegmentation || !!segmentationRuleError}>
                  Preview
                </Button>
                {isExecutingSegmentation && <Spinner animation="border" size="sm" />}
              </Stack>
            </Card.Body>
          </Card>

          <Card className="mt-4">
            <Card.Header>Compression</Card.Header>
            <Card.Body>
              <Form.Check
                type="switch"
                id="compression-switch"
                label="Enable source compression"
                checked={isCompressed}
                onChange={(e) => setIsCompressed(e.target.checked)}
              />
              <Form.Text muted>
                Source compression may lead to slower application responsiveness due to additional calculations whenever saving
                changes but it will dramatically reduce storage space used. Click <strong>save</strong> to trigger any changes in compression settings.
              </Form.Text>
              <Form.Group controlId="compressionLevel" className="mt-3">
                <Form.Label>Compression Level: {compressionLevel}</Form.Label>
                <Form.Range
                  disabled={!isCompressed}
                  min="0" 
                  max="9" 
                  step="1" 
                  value={compressionLevel} 
                  onChange={(e) => setCompressionLevel(parseInt(e.target.value, 10) as CompressionLevel)}
                />
              </Form.Group>
            </Card.Body>
          </Card>

          <Card className="mt-4">
            <Card.Header>Transliteration</Card.Header>
            <Card.Body>
              <Form.Check
                type="switch"
                id="transliteration-enabled-switch"
                label="Enable Transliteration"
                checked={transliterationEnabled}
                onChange={(e) => handleTransliterationEnabledChange(e.target.checked)}
              />
              <Form.Text muted>
                Transliteration settings are saved per source. Wrap text in <code>#[</code> and <code>]#</code> to keep sections untransliterated in rendered output.
              </Form.Text>
              {transliterationEnabled && (
                <>
                  <Form.Group controlId="transliterationScriptSelect" className="mt-3">
                    <Form.Label>Writing System</Form.Label>
                    <Form.Control
                      as="select"
                      value={transliterationScript}
                      onChange={(e) => handleTransliterationChange({ transliterationScript: e.target.value })}
                    >
                      {/* Currently only Abjhad is supported, but this can be dynamically populated in the future */}
                      <option value={Abjhad.name}>{Abjhad.name}</option>
                    </Form.Control>
                  </Form.Group>
                  <Form.Group controlId="transliterationFontSelect" className="mt-3">
                    <Form.Label>Font</Form.Label>
                    <Form.Control
                      as="select"
                      value={transliterationFont}
                      onChange={(e) => handleTransliterationChange({ transliterationFont: e.target.value })}
                    >
                      {Abjhad.fonts.map(font => (
                        <option key={font} value={font}>{font}</option>
                      ))}
                    </Form.Control>
                  </Form.Group>
                  <Form.Group controlId="transliterationFontSizeMultiplier" className="mt-3">
                    <Form.Label>Font Size Multiplier: {transliterationFontSizeMultiplier.toFixed(2)}x</Form.Label>
                    <Form.Range
                      min="0.5"
                      max="3"
                      step="0.1"
                      value={transliterationFontSizeMultiplier}
                      onChange={(e) => handleTransliterationChange({ transliterationFontSizeMultiplier: parseFloat(e.target.value) })}
                    />
                  </Form.Group>
                </>
              )}
            </Card.Body>
          </Card>

          <div className="mt-4" ref={exportSectionRef}>
            <h2>Export</h2>
            <Stack direction="horizontal" gap={3}>
              <Form.Label className="me-2">Export to</Form.Label>
              <ButtonGroup>
                <Button variant="primary" onClick={() => handleExport('txt')}>TXT</Button>
                <Button variant="primary" onClick={() => handleExport('md')}>MD</Button>
                <Button variant="primary" onClick={() => handleExport('html')}>HTML</Button>
              </ButtonGroup>
              <Form.Check 
                type="switch"
                id="include-notes-switch"
                label="Include Notes"
                checked={includeNotes}
                onChange={(e) => setIncludeNotes(e.target.checked)}
              />
              <Button variant="secondary" onClick={handleCopy} className="ms-auto">Copy to Clipboard</Button>
              <Button variant="info" onClick={onTogglePreview} active={showPreview}>Preview</Button>
            </Stack>
            <br/>
            <Collapse in={showPreview}>
              <Card>
                <Card.Title id='RenPreviewCollapseCardTitle'>
                    {translatedTitle ? (
                      isTransliterating ? (
                        <span style={{ fontFamily: transliterationFont, fontSize: `${transliterationFontSizeMultiplier}em` }}>
                          {formatTransliteratedText(translatedTitle, true, transliterationScript)}
                        </span>
                      ) : (
                        formatTransliteratedText(translatedTitle, false)
                      )
                    ) : (
                      title
                    )}
                </Card.Title>
                <Card.Body>
                  <div 
                    dangerouslySetInnerHTML={{ __html: includeNotes ? renderedContent.html : renderedContent.html_no_notes }} 
                    style={isTransliterating ? {
                      fontFamily: transliterationFont,
                      fontSize: `${transliterationFontSizeMultiplier}em`
                    } : undefined}
                  />
                </Card.Body>
              </Card>
            </Collapse>
          </div>

          <div className="mt-4">
            <h2>Source Stats</h2>
            <Card>
              <Card.Body>
                <p>Words in source: {stats.sourceWordCount}</p>
                <p>Words in translation: {stats.translatedWordCount}</p>
                <p>Number of segments: {stats.numSegments}</p>
                <p>Average source words per segment: {stats.avgSourceWords}</p>
                <p>Completed translation segments: {stats.numTranslatedSegments}</p>
                <p>Average translation words per completed segment: {stats.avgTranslatedWords}</p>
                <p>Source size: {(sourceSize / 1024).toFixed(2)} KB</p>
              </Card.Body>
            </Card>
          </div>

          <SegmentationPreviewModal 
            show={showSegPreview} 
            onHide={() => setShowSegPreview(false)} 
            content={content} 
            rule={segmentationRule} 
            originalRule={originalSegmentationRule}
            cancelTriggers={cancelTriggers.split('\n').filter(t => t.trim() !== '')}
            originalCancelTriggers={originalCancelTriggers.split('\n').filter(t => t.trim() !== '')}
            onExecute={handleSegmentationSave}
          />
        </>
      )}
    </div>
  );
}

export default SourceEditor;
