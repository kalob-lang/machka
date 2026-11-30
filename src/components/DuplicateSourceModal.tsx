import React from 'react';
import { Button, Modal } from 'react-bootstrap';

interface DuplicateSourceModalProps {
  show: boolean;
  onHide: () => void;
  onDuplicateWithoutTranslations: () => void;
  onDuplicateWithTranslations: () => void;
  sourceFilename: string;
}

/**
 * Confirmation modal asking whether existing translations should be copied when duplicating a source.
 */
const DuplicateSourceModal: React.FC<DuplicateSourceModalProps> = ({
  show,
  onHide,
  onDuplicateWithoutTranslations,
  onDuplicateWithTranslations,
  sourceFilename,
}) => {
  return (
    <Modal show={show} onHide={onHide} centered>
      <Modal.Header closeButton>
        <Modal.Title>Duplicate Source</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p>
          <strong>{sourceFilename}</strong> already has translations present. Would you like to duplicate the translations as well?
        </p>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide}>
          Cancel
        </Button>
        <Button variant="outline-primary" onClick={onDuplicateWithoutTranslations}>
          No, Source Only
        </Button>
        <Button variant="primary" onClick={onDuplicateWithTranslations}>
          Yes, Include Translations
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default DuplicateSourceModal;
