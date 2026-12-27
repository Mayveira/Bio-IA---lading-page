let worker: Worker | undefined;
let sequence = 0;
let busy = false;

export async function askQwen(instruction: string, progress: (percent: number) => void) {
  if (busy) throw new Error('Já existe uma sugestão local em andamento.');
  busy = true;
  try {
    worker ??= new Worker(new URL('./qwen.worker.ts', import.meta.url), { type: 'module' });
    const activeWorker = worker;
    const request = ++sequence;
    return await new Promise<string>((resolve, reject) => {
      function finish(error?: Error, text = '') {
        clearTimeout(timer);
        activeWorker.removeEventListener('message', onMessage);
        activeWorker.removeEventListener('error', onError);
        if (error) reject(error);
        else resolve(text);
      }
      function onMessage(event: MessageEvent<{ request: number; percent?: number; text?: string; failed?: boolean }>) {
        if (event.data.request !== request) return;
        if (typeof event.data.percent === 'number') { progress(event.data.percent); return; }
        finish(event.data.failed ? new Error('Falha na geração local.') : undefined, event.data.text);
      }
      function onError() {
        activeWorker.terminate();
        worker = undefined;
        finish(new Error('O navegador não conseguiu iniciar o modelo local.'));
      }
      const timer = setTimeout(onError, 300_000);
      activeWorker.addEventListener('message', onMessage);
      activeWorker.addEventListener('error', onError);
      activeWorker.postMessage({ request, instruction });
    });
  } finally {
    busy = false;
  }
}
