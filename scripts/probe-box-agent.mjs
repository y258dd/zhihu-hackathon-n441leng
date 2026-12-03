// 探针：看山工作台的模型端点是否可被外部程序直接调用
// 只打印结构性信息，绝不打印 token 原文
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const cfgDir = join(homedir(), '.box-agent-kanshan', 'config');
const auth = JSON.parse(readFileSync(join(cfgDir, 'auth.json'), 'utf8'));
const profiles = JSON.parse(readFileSync(join(cfgDir, 'model-profiles.json'), 'utf8'));
const profile = Object.values(profiles.profiles)[0];

function jwtClaims(t) {
  try {
    const p = t.split('.')[1];
    return JSON.parse(Buffer.from(p.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
  } catch { return null; }
}
const claims = jwtClaims(auth.access_token);
console.log('[auth] token len =', auth.access_token.length);
if (claims) {
  const exp = claims.exp ? new Date(claims.exp * 1000).toISOString() : 'n/a';
  const now = new Date().toISOString();
  console.log('[auth] claims keys =', Object.keys(claims).join(','));
  console.log('[auth] exp =', exp, '| now =', now, '| expired =', claims.exp ? Date.now() > claims.exp * 1000 : 'n/a');
}
console.log('[model] apiBase =', profile.apiBase, '| model =', profile.defaultModel);
console.log('[model] profileId =', profile.profileId);

const base = profile.apiBase.replace(/\/$/, '');
const urls = [
  `${base}/chat/completions`,
  `${base}/v1/chat/completions`,
  `https://xiaohuanxiong.com/api/web/llm/v2/chat/completions`,
];

for (const url of urls) {
  try {
    const t0 = Date.now();
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auth.access_token}`,
      },
      body: JSON.stringify({
        model: profile.defaultModel,
        messages: [{ role: 'user', content: '只回复两个字：收到' }],
        max_tokens: 32,
        stream: false,
      }),
      signal: AbortSignal.timeout(60000),
    });
    const text = await r.text();
    console.log(`[probe] ${url} -> ${r.status} ${r.statusText} in ${Date.now() - t0}ms`);
    console.log('[probe] body head:', text.slice(0, 400));
    if (r.ok) break;
  } catch (e) {
    console.log(`[probe] ${url} -> ERROR ${e.name}: ${e.message}`);
  }
}
