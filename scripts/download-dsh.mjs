// 下载 DSH 0.2.2-rc.5 安装包并校验 sha512
import { createWriteStream, existsSync, statSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createHash } from 'node:crypto';

const url = 'https://download.deepseek.com/dsh-desk/bin/win-x64/stable/deepseek-harness-0.2.2-rc.5-win-x64.exe';
const out = 'D:\\知乎黑客松\\tmp\\deepseek-harness-0.2.2-rc.5-win-x64.exe';
const expected = 'fuoQRNZstCSpgmXpmrUrEtx4+dQ0VJg0zkBtMBFqP8E772upeG6Wx3aR+3D2mD57QGCqa+S7u8h5l1x1l6SxIg==';

if (existsSync(out) && statSync(out).size > 299000000) {
  console.log('already downloaded, size =', statSync(out).size);
} else {
  console.log('downloading...');
  const t0 = Date.now();
  const r = await fetch(url, { signal: AbortSignal.timeout(1800000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const total = Number(r.headers.get('content-length') || 0);
  console.log('content-length =', total);
  await pipeline(Readable.fromWeb(r.body), createWriteStream(out));
  console.log('downloaded in', ((Date.now() - t0) / 1000).toFixed(1), 's, size =', statSync(out).size);
}

const hash = createHash('sha512');
const buf = await import('node:fs/promises').then((m) => m.readFile(out));
hash.update(buf);
const digest = hash.digest('base64');
console.log('sha512 =', digest);
console.log('match  =', digest === expected);
