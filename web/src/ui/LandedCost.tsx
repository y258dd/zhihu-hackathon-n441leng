import { useState } from 'react';
import { estimateDelivery, estimateFreight, estimateLanded, ledPriceBand, type Lane } from '../core/landedCost';
import type { QuoteSheet } from '../core/types';
import { DESTINATION_PROFILES, FREIGHT_MODEL, LED_US_REFERENCE as led, SCFI_LANES, SCFI_SNAPSHOT, type DestinationProfile } from '../data/landedCost';

const usd = (value: number) => value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const range = (r: { min: number; max: number }) => r.min === r.max ? usd(r.min) : usd(r.min) + ' – ' + usd(r.max);

function NumberField({ label, initial = '', onValue }: {
  label: string; initial?: string; onValue: (value: string) => void;
}) {
  const [edited, setEdited] = useState(false);
  return <label className="field-row"><span>{label}</span><input type="number" step="any" min="0"
    defaultValue={initial} onChange={e => { setEdited(true); onValue(e.target.validity.badInput ? '无效' : e.target.value); }} />
    <span className="src">{edited || !initial ? '用户填写' : '演示假设'}</span></label>;
}

function attempt<T,>(calculate: () => T) {
  try { return { value: calculate() }; }
  catch (error) { return { error: error instanceof Error ? error.message : '请检查输入。' }; }
}

export function LandedCost({ sheet, fx, demo, destination }: { sheet: QuoteSheet; fx: number; demo: boolean; destination?: string | null }) {
  const [country, setCountry] = useState(demo ? 'US' : (destination ?? ''));
  const [lane, setLane] = useState<Lane | ''>(demo ? 'USWC' : '');
  const [weight, setWeight] = useState(demo ? String(sheet.qty * led.kgPerPiece) : '');
  const [volume, setVolume] = useState(demo ? String(sheet.qty * led.cbmPerPiece) : '');
  const profile = DESTINATION_PROFILES.find(p => p.code === country);

  return <details className="landed no-print"><summary>落地成本（参考）</summary>
    <p>以本单 FOB 货值估算整票海运及目的国费用。{demo && '美国美西与装箱量为演示假设，请按实际订单调整。'}</p>
    <label className="field-row"><span>目的国</span><select value={country} onChange={e => { setCountry(e.target.value); setLane(''); }}>
      <option value="">请选择</option>{DESTINATION_PROFILES.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label>
    {profile && <><p>{profile.vat ? `${profile.vat.name} 标准税率参考 ${(profile.vat.rate * 100).toFixed(1)}%。${profile.vat.note}` : '缺少全国统一的 VAT 估算率。'} {profile.importDutyHint}</p>
      <p>合规核对 · {profile.compliance.join('、')} · {profile.checkedAt} 核对　<a href={profile.source}>税费来源</a>　<a href={profile.guidanceSource ?? profile.source}>合规依据</a></p></>}
    <label className="field-row"><span>参考航线</span><select value={lane} onChange={e => setLane(e.target.value as Lane | '')}>
      <option value="">选择可比航线</option>{Object.entries(SCFI_LANES).map(([key, row]) => <option key={key} value={key}>{row.lane}</option>)}</select></label>
    <NumberField label="整票毛重（kg）" initial={weight} onValue={setWeight} />
    <NumberField label="整票体积（m³）" initial={volume} onValue={setVolume} />
    {profile && lane && <RouteCost key={country + lane} {...{ sheet, lane, weight, volume }} vat={profile.vat?.rate}
      profile={profile} demo={demo && country === 'US'} fx={fx} />}
  </details>;
}

function RouteCost({ sheet, lane, weight, volume, vat, profile, demo, fx }: {
  sheet: QuoteSheet; lane: Lane; weight: string; volume: string; vat?: number;
  profile: DestinationProfile; demo: boolean; fx: number;
}) {
  const [manual, setManual] = useState('');
  const [duty, setDuty] = useState('');
  const freight = attempt(() => estimateFreight({ mode: 'sea', lane, weightKg: Number(weight), volumeCbm: Number(volume),
    manualUsd: manual === '' ? undefined : Number(manual) }));
  const total = freight.value && attempt(() => estimateLanded(sheet.totalAmountUsd.value, freight.value, Number(duty) / 100, vat ?? 0));
  return <>
    <NumberField label="货代实价（整票 USD）" onValue={setManual} />
    <NumberField label="适用关税率（%）" onValue={setDuty} />
    {freight.value ? <details open><summary>整票运费 · {manual ? '用户填写' : '估算'} USD {range(freight.value)}</summary>
      <p>{freight.value.basis} {!manual && `估算计费重 ${usd(freight.value.chargeableKg)} kg，中值 USD ${usd(freight.value.freightUsd)}。`}</p>
    </details> : <p role="status">{freight.error}</p>}
    <p>运价快照 {SCFI_SNAPSHOT.publishedAt} · <a href={SCFI_SNAPSHOT.source}>上海航运交易所周报</a>　<a href={FREIGHT_MODEL.weightSource}>体积重系数来源</a></p>
    {total?.value && <details open><summary>整票落地成本{duty === '' || vat === undefined ? '小计' : ''} · 估算 USD {range(total.value)}</summary>
      <p>（报价单 FOB 货值 + 海运费）×（1 + 关税率）×（1 + 标准 VAT 率）。{duty === '' && '关税待核，未计入。'}{vat === undefined && '全国统一 VAT 缺项，地方税费待核。'}保险、港杂及末端配送另计。</p>
    </details>}
    {total?.error && <p role="status">{total.error}</p>}
    <Delivery lane={lane} profile={profile} demo={demo} />
    {demo ? <MarketBand sheet={sheet} fx={fx} /> : <p>此产品与目的国组合暂无可核对的市场价格带。</p>}
  </>;
}

function Delivery({ lane, profile, demo }: { lane: Lane; profile: DestinationProfile; demo: boolean }) {
  const [requested, setRequested] = useState(demo ? '60' : '');
  const [production, setProduction] = useState('15');
  const result = attempt(() => estimateDelivery({
    requestedDays: Number(requested), productionDays: Number(production), lane, destination: profile,
  }));
  const certs = (profile.certifications ?? []).filter(c => c.mandatory);
  return <details className="delivery"><summary>交期可行性（参考）</summary>
    <p>按生产周期 + 目的地强制认证排期 + 海运天数中位估算。清关与末端配送不计。</p>
    <NumberField label="客户要求交期（天）" onValue={setRequested} />
    <NumberField label="生产周期（天）" initial={production} onValue={setProduction} />
    {certs.length > 0 && <p>强制认证 · {certs.map(c => `${c.name} 排期约 ${c.leadTimeDays} 天`).join('；')}
      　<small>行业中位，波动见 <a href={certs[0].source}>来源</a></small></p>}
    {result.value ? <details open><summary>估算总时长 {result.value.totalDays} 天 · {result.value.feasible ? '可满足' : '存在缺口'}</summary>
      {result.value.blockers.length > 0 && <ul>{result.value.blockers.map((b, i) => <li key={i}>{b}</li>)}</ul>}
      <p>{result.value.note}</p>
      <p><small>{new URL(profile.source).hostname} 税费口径；认证排期为行业中位估算，须按认证机构报价复核。</small></p>
    </details> : <p role="status">{result.error}</p>}
  </details>;
}

function MarketBand({ sheet, fx }: { sheet: QuoteSheet; fx: number }) {
  const [margin, setMargin] = useState(String(led.marginPct));
  const [tax, setTax] = useState(String(led.importPct));
  const result = attempt(() => ledPriceBand(sheet.costUsdPerUnit.value, sheet.suggestedPriceUsd.value, fx,
    margin === '' ? NaN : Number(margin) / 100, tax === '' ? NaN : Number(tax) / 100));
  const band = result.value;
  return <section><h3>报价回旋空间 <small>USD / 件</small></h3>
    <NumberField label="渠道毛利率（%）" initial={margin} onValue={setMargin} />
    <NumberField label="进口税费预留占比（%）" initial={tax} onValue={setTax} />
    {band ? <><details open><summary>底价 {usd(band.floor)} · 当前报价 {usd(band.ourFob)}（报价单估算）</summary>
      <p>取本单换汇后的单位成本及建议 FOB 单价。</p></details>
      <details><summary>国内同类价格 · 参考 {range(band.anchor)}</summary>
        <p>{band.anchor.note} 参考 CNY {range(led.domestic)} ÷ 报价汇率 {fx}。<a href={led.domestic.source}>历史材料价格表</a></p></details>
      <details><summary>客户 FOB 上界 · 估算 {range(band.ceiling)}</summary>
        <p>{band.ceiling.note} 参考 USD {range(led.retail)} ×（1 − 渠道毛利率）×（1 − 进口税费预留占比）。此比例为渠道预算假设。{led.checkedAt} 核对。<a href={led.retail.source}>零售目录</a></p></details>
      <details open><summary>可谈空间 · 估算 {range(band.headroom)}</summary>
        <p>客户上界减去我方底价。{band.comment}{band.suggested !== null && `建议试报 USD ${usd(band.suggested)} / 件（估算）。`}</p></details>
    </> : <p role="status">{result.error}</p>}
  </section>;
}
