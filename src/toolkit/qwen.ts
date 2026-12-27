import { env, pipeline } from '@huggingface/transformers';

const model = 'onnx-community/Qwen2.5-0.5B-Instruct';
const revision = '22942cb7d7ba4cc81bb4673549ca4d4614469b5e';
let loaded: ReturnType<typeof load> | undefined;

function load(progress?: (percent: number) => void) {
  return pipeline('text-generation', model, {
    revision, dtype: 'q8',
    progress_callback: event => {
      if (event.status === 'progress' && event.file.endsWith('.onnx')) progress?.(Math.round(event.progress));
    },
  });
}

export function configureBrowserModel() {
  env.allowLocalModels = false;
  if (env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = 1;
}

export async function generateQwen(instruction: string, progress?: (percent: number) => void) {
  loaded ??= load(progress).catch(error => { loaded = undefined; throw error; });
  const generator = await loaded;
  const result = await generator([
    { role: 'system', content: 'Você é um orientador de projetos. Responda exclusivamente em português do Brasil, em até três frases úteis. Não invente dados.' },
    { role: 'user', content: instruction },
  ], {
    max_new_tokens: 100, do_sample: false, return_full_text: false,
  });
  const output: unknown = result[0].generated_text;
  if (typeof output === 'string') return output.trim();
  const content: unknown = Array.isArray(output) ? output.at(-1)?.content : undefined;
  return typeof content === 'string' ? content.trim() : '';
}
