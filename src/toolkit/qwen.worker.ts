import { configureBrowserModel, generateQwen } from './qwen';

configureBrowserModel();
self.onmessage = async (event: MessageEvent<{ request: number; instruction: string }>) => {
  const { request, instruction } = event.data;
  try {
    const text = await generateQwen(instruction, percent => self.postMessage({ request, percent }));
    self.postMessage({ request, text });
  } catch {
    self.postMessage({ request, failed: true });
  }
};
