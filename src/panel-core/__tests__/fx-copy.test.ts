/**
 * copyTrackFxBestEffort — the shared best-effort FX-chain copy used by the
 * cross-panel port path (handlePortTrack) and transition layer creation.
 * Contract under test: dest + source forwarded verbatim; silent success when
 * everything copies; a warning toast NAMES the missing third-party plugins,
 * and the copies that landed with default settings (`externalDefaults`, 3.25.0);
 * hosts without the method (pre-2.41) no-op; a throwing host is swallowed —
 * the newborn track must never be rolled back over FX.
 */

import { copyTrackFxBestEffort } from '../fx-copy';
import type { PluginHost, TrackFxCopyResult } from '../../types/plugin-sdk.types';

type FxHost = Pick<PluginHost, 'copyTrackFxFrom' | 'showToast'>;

function makeHost(copyImpl: jest.Mock): { host: FxHost; toast: jest.Mock } {
  const toast = jest.fn();
  const host = { copyTrackFxFrom: copyImpl, showToast: toast } as unknown as FxHost;
  return { host, toast };
}

const okResult = (missing: string[] = [], defaults?: string[]): TrackFxCopyResult => ({
  builtIn: [],
  externalCopied: 2,
  externalMissing: missing,
  ...(defaults !== undefined ? { externalDefaults: defaults } : {}),
});

describe('copyTrackFxBestEffort', () => {
  it('forwards dest + source to host.copyTrackFxFrom and stays silent on full success', async () => {
    const copy = jest.fn().mockResolvedValue(okResult());
    const { host, toast } = makeHost(copy);

    await copyTrackFxBestEffort(host, 'engine-track-9', 'db-row-42');

    expect(copy).toHaveBeenCalledTimes(1);
    expect(copy).toHaveBeenCalledWith('engine-track-9', 'db-row-42');
    expect(toast).not.toHaveBeenCalled();
  });

  it('warns with the missing plugin names on partial success (copy still counts)', async () => {
    const copy = jest.fn().mockResolvedValue(okResult(['Diva', 'Serum']));
    const { host, toast } = makeHost(copy);

    await copyTrackFxBestEffort(host, 't1', 's1');

    expect(toast).toHaveBeenCalledWith(
      'warning',
      'Some FX not copied',
      'Missing plugin(s): Diva, Serum',
    );
  });

  it('warns with the names of copies that landed on default settings (3.25.0)', async () => {
    const copy = jest.fn().mockResolvedValue(okResult([], ['ValhallaRoom']));
    const { host, toast } = makeHost(copy);

    await copyTrackFxBestEffort(host, 't1', 's1');

    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(
      'warning',
      'Some FX copied with default settings',
      'Their settings could not be carried over: ValhallaRoom',
    );
  });

  it('names missing plugins and default-settings copies in ONE warning', async () => {
    const copy = jest.fn().mockResolvedValue(okResult(['Diva'], ['ValhallaRoom', 'Echo']));
    const { host, toast } = makeHost(copy);

    await copyTrackFxBestEffort(host, 't1', 's1');

    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(
      'warning',
      'Some FX not copied',
      'Missing plugin(s): Diva. Copied with default settings: ValhallaRoom, Echo',
    );
  });

  it('stays silent when the host reports no defaults (an empty array, or the field absent)', async () => {
    for (const r of [okResult([], []), okResult()]) {
      const { host, toast } = makeHost(jest.fn().mockResolvedValue(r));
      await copyTrackFxBestEffort(host, 't1', 's1');
      expect(toast).not.toHaveBeenCalled();
    }
  });

  it('no-ops on a host without copyTrackFxFrom (pre-2.41)', async () => {
    const toast = jest.fn();
    const host = { showToast: toast } as unknown as FxHost;

    await expect(copyTrackFxBestEffort(host, 't1', 's1')).resolves.toBeUndefined();
    expect(toast).not.toHaveBeenCalled();
  });

  it('swallows a throwing host — never rejects, never toasts', async () => {
    const copy = jest.fn().mockRejectedValue(new Error('engine offline'));
    const { host, toast } = makeHost(copy);

    await expect(copyTrackFxBestEffort(host, 't1', 's1')).resolves.toBeUndefined();
    expect(toast).not.toHaveBeenCalled();
  });
});
