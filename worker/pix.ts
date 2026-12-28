import QRCode from 'qrcode/lib/server.js';
import { PIX_KEY } from './core';
import type { Env } from './core';

const field = (id: string, value: string) => id + String(value.length).padStart(2, '0') + value;
function crc16(data: string) {
  let crc = 0xffff;
  for (const char of data) {
    crc ^= char.charCodeAt(0) << 8;
    for (let bit = 0; bit < 8; bit++) crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
export function pixCode(
  id: string,
  amount: number,
  env: Pick<Env, 'PIX_RECEIVER_NAME' | 'PIX_RECEIVER_CITY'>,
) {
  const name = env.PIX_RECEIVER_NAME;
  const city = env.PIX_RECEIVER_CITY;
  if (!name || !city || !/^[A-Z0-9 .&'-]{1,25}$/.test(name) || !/^[A-Z0-9 .'-]{1,15}$/.test(city))
    return null;
  const payload = [
    field('00', '01'),
    field('26', field('00', 'br.gov.bcb.pix') + field('01', PIX_KEY)),
    field('52', '0000'),
    field('53', '986'),
    field('54', (amount / 100).toFixed(2)),
    field('58', 'BR'),
    field('59', name),
    field('60', city),
    field('62', field('05', id.replaceAll('-', '').slice(0, 25))),
    '6304',
  ].join('');
  return payload + crc16(payload);
}
export async function pixDetails(id: string, amount: number, env: Env) {
  if (env.MODE !== 'producao') return { key: null, code: null, qr: null };
  const code = pixCode(id, amount, env);
  return {
    key: PIX_KEY,
    code,
    qr: code ? await QRCode.toDataURL(code, { errorCorrectionLevel: 'M', margin: 4, width: 240 }) : null,
  };
}
