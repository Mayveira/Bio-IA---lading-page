export const bookProduct = 'biologia-da-ia-digital';
export const toolkitProduct = 'bio-ia-toolkit';
export const bundleProduct = 'biologia-da-ia-com-toolkit';
export const products = {
  [bookProduct]: { name: 'Biologia da IA', description: 'Livro digital', amount: 19000 },
  [toolkitProduct]: { name: 'BIO-IA™ Toolkit', description: 'Instrumentos e modelos editáveis', amount: 29700 },
  [bundleProduct]: { name: 'Biologia da IA + Toolkit', description: 'Livro digital e modelos editáveis', amount: 39700 },
} as const;
export type Product = keyof typeof products;
export const isProduct = (value: unknown): value is Product =>
  typeof value === 'string' && Object.hasOwn(products, value);
export const hasToolkit = (product: string) => product === toolkitProduct || product === bundleProduct;
export const hasBook = (product: string) => product === bookProduct || product === bundleProduct;
