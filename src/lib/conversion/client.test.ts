// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CodecClient, ConversionCancelledError, isConversionCancelled } from './client';
import type { ConversionOptions, WorkerRequest, WorkerResponse } from './protocol';

class FakeWorker {
  static instances: FakeWorker[] = [];
  posted: WorkerRequest[] = [];
  terminated = false;
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;

  constructor() {
    FakeWorker.instances.push(this);
  }

  postMessage(message: WorkerRequest) {
    this.posted.push(message);
  }

  terminate() {
    this.terminated = true;
  }

  emit(message: WorkerResponse) {
    this.onmessage?.({ data: message } as MessageEvent<WorkerResponse>);
  }

  emitProbe(id: number, width = 100, height = 80) {
    this.emit({ id, kind: 'probe-result', width, height, thumbnail: null });
  }

  emitConvert(id: number, width = 100, height = 80) {
    const buffer = new ArrayBuffer(8);
    this.emit({
      id,
      kind: 'convert-result',
      buffer,
      mimeType: 'image/png',
      width,
      height,
      thumbnail: null,
    });
  }
}

const OPTIONS: ConversionOptions = {
  format: 'png',
  mode: 'lossless',
  quality: 100,
  background: '#ffffff',
  preserveMetadata: false,
};

function file(name = 'photo.png'): File {
  return new File(['pixels'], name, { type: 'image/png' });
}

function setup(coreCount: number) {
  vi.stubGlobal('navigator', { hardwareConcurrency: coreCount });
  FakeWorker.instances = [];
  const client = new CodecClient(() => new FakeWorker() as unknown as Worker);
  return { client, workers: FakeWorker.instances };
}

async function microtasks(times = 4) {
  for (let index = 0; index < times; index += 1) {
    await Promise.resolve();
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CodecClient cancellation', () => {
  it('cancels queued conversions, keeps a running probe, and remains usable for later runs', async () => {
    const { client, workers } = setup(1);
    const worker = () => workers[0];

    const probe = client.probe(file('probe.png'));
    const convert1 = client.convert(file('one.png'), OPTIONS);
    const convert2 = client.convert(file('two.png'), OPTIONS);
    const rejected1 = convert1.catch((error: unknown) => error);
    const rejected2 = convert2.catch((error: unknown) => error);

    expect(worker().posted.map((request) => request.kind)).toEqual(['probe']);

    // Only the queued conversions are cancelled; the in-flight probe is not.
    expect(client.cancelConversions()).toBe(2);
    const [error1, error2] = await Promise.all([rejected1, rejected2]);
    expect(isConversionCancelled(error1)).toBe(true);
    expect(isConversionCancelled(error2)).toBe(true);
    expect(error1).toBeInstanceOf(ConversionCancelledError);
    expect(worker().terminated).toBe(false);
    expect(worker().posted.map((request) => request.kind)).toEqual(['probe']);

    // The probe still completes normally.
    const probeRequest = worker().posted[0];
    worker().emitProbe(probeRequest.id, 320, 240);
    await expect(probe).resolves.toEqual({ width: 320, height: 240, thumbnail: null });

    // A later run works with the same client and worker.
    const convert3 = client.convert(file('three.png'), OPTIONS);
    const convertRequest = worker().posted[1];
    expect(convertRequest.kind).toBe('convert');
    worker().emitConvert(convertRequest.id, 50, 40);
    await expect(convert3).resolves.toMatchObject({ width: 50, height: 40, mimeType: 'image/png' });
    expect(worker().terminated).toBe(false);
  });

  it('recycles workers running conversions without rejecting unrelated probes', async () => {
    const { client, workers } = setup(4);

    const probe = client.probe(file('probe.png'));
    const convert1 = client.convert(file('one.png'), OPTIONS);
    expect(workers).toHaveLength(2);
    const [probeWorker, convertWorker] = workers;
    const convert2 = client.convert(file('two.png'), OPTIONS);
    const probe2 = client.probe(file('probe-two.png'));
    const rejected1 = convert1.catch((error: unknown) => error);
    const rejected2 = convert2.catch((error: unknown) => error);

    expect(probeWorker.posted.map((request) => request.kind)).toEqual(['probe']);
    expect(convertWorker.posted.map((request) => request.kind)).toEqual(['convert']);

    expect(client.cancelConversions()).toBe(2);
    // The worker that was running a conversion is terminated and replaced; the
    // probe worker keeps running.
    expect(convertWorker.terminated).toBe(true);
    expect(probeWorker.terminated).toBe(false);
    expect(workers).toHaveLength(3);
    const replacement = workers[2];
    const [error1, error2] = await Promise.all([rejected1, rejected2]);
    expect(isConversionCancelled(error1)).toBe(true);
    expect(isConversionCancelled(error2)).toBe(true);

    // The queued probe is dispatched to the recycled worker.
    expect(replacement.posted.map((request) => request.kind)).toEqual(['probe']);
    const firstProbeRequest = probeWorker.posted[0];
    const secondProbeRequest = replacement.posted[0];
    probeWorker.emitProbe(firstProbeRequest.id, 11, 12);
    replacement.emitProbe(secondProbeRequest.id, 21, 22);
    await expect(probe).resolves.toEqual({ width: 11, height: 12, thumbnail: null });
    await expect(probe2).resolves.toEqual({ width: 21, height: 22, thumbnail: null });

    // New conversions run on the recycled pool.
    const convert3 = client.convert(file('three.png'), OPTIONS);
    await microtasks();
    const target = [probeWorker, replacement].find((candidate) =>
      candidate.posted.some((request) => request.kind === 'convert'),
    );
    expect(target).toBeDefined();
    const request = target!.posted.find((candidate) => candidate.kind === 'convert')!;
    target!.emitConvert(request.id, 30, 20);
    await expect(convert3).resolves.toMatchObject({ width: 30, height: 20 });
  });

  it('cancels only the conversion whose AbortSignal fired', async () => {
    const { client, workers } = setup(1);
    const controller = new AbortController();

    const convert1 = client.convert(file('one.png'), OPTIONS);
    const worker = workers[0];
    const convert2 = client.convert(file('two.png'), OPTIONS, undefined, controller.signal);
    const convert3 = client.convert(file('three.png'), OPTIONS);
    const rejected2 = convert2.catch((error: unknown) => error);

    controller.abort();
    expect(isConversionCancelled(await rejected2)).toBe(true);
    expect(worker.terminated).toBe(false);

    // convert1 was in flight and still resolves; convert3 runs afterwards.
    const firstRequest = worker.posted[0];
    expect(firstRequest.kind).toBe('convert');
    worker.emitConvert(firstRequest.id, 64, 64);
    await expect(convert1).resolves.toMatchObject({ width: 64, height: 64 });
    await microtasks();

    const secondRequest = worker.posted[1];
    expect(secondRequest.kind).toBe('convert');
    worker.emitConvert(secondRequest.id, 32, 32);
    await expect(convert3).resolves.toMatchObject({ width: 32, height: 32 });
  });

  it('rejects pre-aborted conversions without posting to a worker', async () => {
    const { client, workers } = setup(1);
    const controller = new AbortController();
    controller.abort();
    const converted = client.convert(file('one.png'), OPTIONS, undefined, controller.signal);
    await expect(converted).rejects.toBeInstanceOf(ConversionCancelledError);
    expect(workers).toHaveLength(0);
  });

  it('aborting an in-flight conversion replaces its worker but keeps a probe worker alive', async () => {
    const { client, workers } = setup(4);
    const controller = new AbortController();

    const probe = client.probe(file('probe.png'));
    const convert = client.convert(file('one.png'), OPTIONS, undefined, controller.signal);
    const [probeWorker, convertWorker] = workers;
    const rejected = convert.catch((error: unknown) => error);

    controller.abort();
    expect(isConversionCancelled(await rejected)).toBe(true);
    expect(convertWorker.terminated).toBe(true);
    expect(probeWorker.terminated).toBe(false);
    expect(workers).toHaveLength(3);

    probeWorker.emitProbe(probeWorker.posted[0].id);
    await expect(probe).resolves.toMatchObject({ width: 100, height: 80 });
  });

  it('returns zero and leaves probes untouched when only probes are pending', async () => {
    const { client, workers } = setup(1);
    const probe = client.probe(file('probe.png'));
    expect(client.cancelConversions()).toBe(0);
    expect(workers[0].terminated).toBe(false);
    workers[0].emitProbe(workers[0].posted[0].id, 5, 6);
    await expect(probe).resolves.toEqual({ width: 5, height: 6, thumbnail: null });
  });
});
