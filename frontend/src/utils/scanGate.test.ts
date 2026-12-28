import { createScanGate } from './scanGate';

describe('scanGate', () => {
  it('turns a stream of reports of one barcode into a single scan', () => {
    const gate = createScanGate();
    const verdicts: string[] = [];
    for (let now = 0; now < 10000; now += 100) {
      const verdict = gate.check('111', now);
      verdicts.push(verdict);
      if (verdict !== 'ignore') gate.done(now + 50);
    }
    expect(verdicts.filter((v) => v !== 'ignore')).toEqual(['new']);
  });

  it('ignores other barcodes while a scan is being handled', () => {
    const gate = createScanGate();
    expect(gate.check('111', 0)).toBe('new');
    expect(gate.check('222', 100)).toBe('ignore');
    gate.done(200);
    expect(gate.check('222', 300)).toBe('new');
  });

  it('reports a repeat only after the product was out of view', () => {
    const gate = createScanGate(2000);
    gate.check('111', 0);
    gate.done(100);
    expect(gate.check('111', 1500)).toBe('ignore');
    expect(gate.check('111', 3000)).toBe('ignore');
    expect(gate.check('111', 5100)).toBe('repeat');
  });

  it('accepts the same barcode as new after a reset', () => {
    const gate = createScanGate();
    gate.check('111', 0);
    gate.done(10);
    gate.reset();
    expect(gate.check('111', 20)).toBe('new');
  });
});
