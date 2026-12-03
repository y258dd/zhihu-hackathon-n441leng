// 探针 2：试探 403 缺的是哪个 header
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const cfgDir = join(homedir(), '.box-agent-kanshan', 'config');
const auth = JSON.parse(readFileSync(join(cfgDir, 'auth.json'), 'utf8'));
const profiles = JSON.parse(readFileSync(join(cfgDir, 'model-profiles.json'), 'utf8'));
const profile = Object.values(profiles.profiles)[0];
const deviceId = JSON.parse(
  readFileSync(join(homedir(), 'AppData', 'Roaming', 'raccoon-enterprise-zhihu', 'desktop-device-identity.json'), 'utf8')
).clientDeviceId;

const url = `${profile.apiBase.replace(/\/$/, '')}/chat/completions`;
const body = JSON.stringify({
  model: profile.defaultModel,
  messages: [{ role: 'user', content: '只回复两个字：收到' }],
  max_tokens: 32,
  stream: false,
});

const variants = [
  { name: 'baseline', h: {} },
  { name: 'device-id', h: { 'x-device-id': deviceId, 'x-client-device-id': deviceId } },
  { name: 'raccoon-device', h: { 'x-raccoon-device-id': deviceId, 'x-raccoon-version': '1.1.6' } },
  { name: 'origin-ref', h: { Origin: 'https://kstation.zhihu.com', Referer: 'https://kstation.zhihu.com/' } },
  { name: 'profile-rev', h: { 'x-profile-revision': profile.profileRevision, 'x-profile-id': profile.profileId } },
  {
    name: 'all',
    h: {
      'x-device-id': deviceId,
      'x-client-device-id': deviceId,
      'x-raccoon-device-id': deviceId,
      'x-raccoon-version': '1.1.6',
      'x-profile-revision': profile.profileRevision,
      'x-profile-id': profile.profileId,
      Origin: 'https://kstation.zhihu.com',
      Referer: 'https://kstation.zhihu.com/',
      'User-Agent': 'raccoon-zhihu/1.1.6 (Windows; Electron)',
    },
  },
];

for (const v of variants) {
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.access_token}`, ...v.h },
      body,
      signal: AbortSignal.timeout(60000),
    });
    const t = await r.text();
    console.log(`[${v.name}] ${r.status} -> ${t.slice(0, 220).replace(/\s+/g, ' ')}`);
  } catch (e) {
    console.log(`[${v.name}] ERROR ${e.name}: ${e.message}`);
  }
}
