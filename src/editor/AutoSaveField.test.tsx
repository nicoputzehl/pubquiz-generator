import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AutoSaveField } from './AutoSaveField';

describe('AutoSaveField', () => {
  it('speichert beim Verlassen den Text aus dem Feld, auch wenn React ihn noch nicht verarbeitet hat', () => {
    // Nachgestellt: Text landet im Feld (z. B. Einfügen/Autofill) und das Feld wird sofort verlassen,
    // bevor React neu gerendert hat. Früher ging der Text dabei verloren.
    const onSave = vi.fn();
    render(<AutoSaveField label="Antwort" value="" onSave={onSave} />);
    const input = screen.getByLabelText('Antwort') as HTMLInputElement;
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Klein');
    fireEvent.blur(input);
    expect(onSave).toHaveBeenCalledWith('Klein');
  });

  it('speichert kurz nach dem Tippen und nicht doppelt beim Verlassen', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onSave = vi.fn();
    render(<AutoSaveField label="Antwort" value="" onSave={onSave} debounceMs={300} />);
    await userEvent.type(screen.getByLabelText('Antwort'), 'Paris');
    expect(onSave).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(onSave).toHaveBeenCalledExactlyOnceWith('Paris');
    fireEvent.blur(screen.getByLabelText('Antwort'));
    expect(onSave).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it('übernimmt neue Werte von außen nur, solange das Feld nicht fokussiert ist', async () => {
    const { rerender } = render(<AutoSaveField label="Antwort" value="alt" onSave={() => {}} />);
    const input = screen.getByLabelText('Antwort');
    rerender(<AutoSaveField label="Antwort" value="neu" onSave={() => {}} />);
    expect(input).toHaveValue('neu');
    await userEvent.click(input);
    await userEvent.type(input, '!');
    rerender(<AutoSaveField label="Antwort" value="von außen" onSave={() => {}} />);
    expect(input).toHaveValue('neu!');
  });
});
