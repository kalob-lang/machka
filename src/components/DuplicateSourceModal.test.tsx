import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import DuplicateSourceModal from './DuplicateSourceModal';

describe('DuplicateSourceModal', () => {
  test('renders confirmation prompt and invokes callbacks for all three choices', () => {
    const onHide = jest.fn();
    const onDuplicateWithoutTranslations = jest.fn();
    const onDuplicateWithTranslations = jest.fn();

    render(
      <DuplicateSourceModal
        show={true}
        onHide={onHide}
        onDuplicateWithoutTranslations={onDuplicateWithoutTranslations}
        onDuplicateWithTranslations={onDuplicateWithTranslations}
        sourceFilename="Sample Story"
      />
    );

    expect(screen.getByText(/Sample Story/)).toBeInTheDocument();
    expect(screen.getByText(/already has translations present/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onHide).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'No, Source Only' }));
    expect(onDuplicateWithoutTranslations).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Yes, Include Translations' }));
    expect(onDuplicateWithTranslations).toHaveBeenCalledTimes(1);
  });
});
