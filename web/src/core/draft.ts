import { checkRisks } from './rules.ts';
import type { Annotation, Draft, Inquiry, MissingField, QuoteSheet, Rule, Traced } from './types.ts';

type AnnotationTarget = 'introduction' | 'quote' | 'questions';
type BilingualText = { zh: string; en: string };
export type DraftEvidence = BilingualText & {
  target: AnnotationTarget;
  citation: NonNullable<Annotation['citation']>;
};

const placeNames = new Map([
  ['深圳', 'Shenzhen'], ['宁波', 'Ningbo'], ['上海', 'Shanghai'], ['广州', 'Guangzhou'],
  ['青岛', 'Qingdao'], ['厦门', 'Xiamen'], ['天津', 'Tianjin'], ['香港', 'Hong Kong'],
  ['盐田', 'Yantian'], ['蛇口', 'Shekou'],
]);
const formats = {
  en: new Intl.NumberFormat('en-US'),
  zh: new Intl.NumberFormat('zh-CN'),
  usd: new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
};
const questionsZh: Record<MissingField['field'], string> = {
  product: '请确认需报价的产品。',
  spec: '请补齐产品型号、尺寸或配置。',
  qty: '请确认订单数量和计量单位。',
  incoterm: '请确认买家要求的贸易术语。',
  port: '请确认港口或指定交货地点。',
  deadline: '请确认目标出货或交货日期。',
  payment: '请确认付款方式及付款比例。',
  compliance: '请确认所需认证或随货单证。',
  balance: '请确认余款支付时间及条件。',
  packing: '请确认包装、标签或装箱要求。',
  inspection: '请确认验货方式及验收标准。',
};
const verifyEn = {
  product: 'Could you confirm the product name?',
  qty: 'Could you confirm the exact order quantity and unit?',
  incoterm: 'Could you confirm the requested Incoterm?',
  port: 'Could you confirm the port or named place for this shipment?',
  deadline: 'Could you confirm your target delivery or shipment date?',
  payment: 'Could you confirm your payment terms?',
  spec: 'Could you confirm the required specifications?',
  compliance: 'Could you confirm the required certificates or documents?',
};

function confirmed<T>(field: Traced<T> | null): field is Traced<T> {
  return field !== null && field.confidence !== 'low' && !field.needsHumanCheck
    && field.origin.kind !== 'none' && field.origin.kind !== 'model';
}

function safeLine(text: string): string {
  return text.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function loadingPlace(inquiry: Inquiry): BilingualText | null {
  const { incoterm, port } = inquiry.fields;
  if (!confirmed(incoterm) || incoterm.value !== 'FOB' || !confirmed(port)) return null;
  // An FOB quote needs a confirmed loading port. A destination alone cannot supply it.
  if (port.origin.kind === 'source') {
    const context = inquiry.rawText.slice(Math.max(0, port.origin.start - 24), port.origin.start);
    if (!/(?:\b(?:FOB|port of loading|loading port)\b|装运港|起运港)[ \t:：为是-]*$/i.test(context)) {
      return null;
    }
  }
  const zh = safeLine(port.value);
  const en = placeNames.get(zh) ?? zh;
  return zh && /^[\p{Script=Latin}][\p{Script=Latin}\s.'’()-]*$/u.test(en) ? { zh, en } : null;
}

function quantityUnits(inquiry: Inquiry): BilingualText {
  const origin = inquiry.fields.qty?.origin;
  const text = origin?.kind === 'source' ? inquiry.rawText.slice(origin.start, origin.end).trim() : '';
  if (/(?:sets?|套)$/i.test(text)) return { en: 'set', zh: '套' };
  if (/(?:pairs?|双)$/i.test(text)) return { en: 'pair', zh: '双' };
  if (/箱$/.test(text)) return { en: 'carton', zh: '箱' };
  if (/(?:pcs?\.?|pieces?|[只个件台把本支张])$/i.test(text)) {
    return { en: 'pc', zh: /[只个件台把本支张]$/.test(text) ? text.slice(-1) : '件' };
  }
  return { en: 'unit', zh: '单位' };
}

function followUp(inquiry: Inquiry, place: BilingualText | null): BilingualText[] {
  const { fields } = inquiry;
  const result: BilingualText[] = [];
  for (const field of Object.keys(verifyEn) as Array<keyof typeof verifyEn>) {
    const data: Traced<unknown> | null = fields[field];
    if (data && !confirmed(data) && (field !== 'port' || fields.incoterm?.value !== 'FOB')) {
      result.push({ en: verifyEn[field], zh: questionsZh[field] });
    }
  }
  const targetPortIsDestination = confirmed(fields.incoterm) && fields.incoterm.value === 'FOB' && Boolean(place);
  if (fields.incoterm?.value === 'FOB' && !place) {
    result.push({ en: 'Which FOB loading port should we quote?', zh: '请确认 FOB 装运港的英文名称。' });
  }
  const priority: MissingField['field'][] = ['product', 'qty', 'incoterm', 'port', 'balance', 'payment', 'spec', 'deadline', 'compliance', 'packing', 'inspection'];
  for (const field of priority) {
    const missing = inquiry.missing.find((item) => item.field === field);
    if (!missing || (field === 'port' && fields.incoterm?.value === 'FOB' && !place)) continue;
    result.push({
      en: missing.suggestedQuestion,
      zh: field === 'port' && targetPortIsDestination ? '请确认目的港或目的国。' : questionsZh[field],
    });
  }
  return result.slice(0, 3);
}

function pricingText(inquiry: Inquiry, sheet: QuoteSheet, place: BilingualText | null): BilingualText {
  const { product, qty, spec } = inquiry.fields;
  const price = sheet.suggestedPriceUsd;
  const valid = place && confirmed(qty) && confirmed(product) && confirmed(price)
    && qty.value === sheet.qty && Number.isSafeInteger(sheet.qty) && sheet.qty > 0
    && Number.isFinite(price.value) && price.value > 0;
  if (!valid) {
    return {
      en: 'We can prepare an offer once the item, quantity and applicable shipping terms are confirmed.',
      zh: '核对产品、订购数量和适用的贸易条款后，再确认能否采用当前报价。',
    };
  }
  const item = safeLine(product.value);
  const enName = /\p{Script=Han}/u.test(item) ? 'of the requested product' : `of ${item}`;
  const specs = confirmed(spec) ? spec.value.map(safeLine) : [];
  const enSpecs = specs.filter((value) => !/\p{Script=Han}/u.test(value));
  const zhItem = specs.length ? `${item}（${specs.join('、')}）` : item;
  const enItem = enSpecs.length ? `${enName} (${enSpecs.join(', ')})` : enName;
  const unit = quantityUnits(inquiry);
  const amount = formats.usd.format(price.value);
  return {
    en: `For ${formats.en.format(sheet.qty)} ${unit.en}${sheet.qty === 1 ? '' : 's'} ${enItem}, our indicative price is USD ${amount} per ${unit.en} FOB ${place.en}, subject to order confirmation.`,
    zh: `${zhItem}，数量 ${formats.zh.format(sheet.qty)} ${unit.zh}，建议报价 USD ${amount}/${unit.zh} FOB ${place.zh}，待订单条件确认后定稿。`,
  };
}

export async function draftReply(inq: Inquiry, sheet: QuoteSheet, rules: Rule[]): Promise<Draft> {
  return draftReplyWithOptions(inq, sheet, rules);
}

/** Draft text and annotation anchors share the same zero-based line indices. */
export function draftReplyWithOptions(
  inq: Inquiry,
  sheet: QuoteSheet,
  rules: Rule[],
  options: { variant?: Draft['variant']; evidence?: DraftEvidence[] } = {},
): Draft {
  const variant = options.variant ?? 'hk';
  const en: string[] = [];
  const zh: string[] = [];
  const enNotes: Annotation[] = [];
  const zhNotes: Annotation[] = [];
  const add = (line: BilingualText) => {
    const index = en.length;
    en.push(line.en);
    zh.push(line.zh);
    return index;
  };
  const note = (anchor: number, kind: Annotation['kind'], content: BilingualText, citation?: Annotation['citation']) => {
    enNotes.push({ anchor, kind, text: content.en, ...(citation && { citation }) });
    zhNotes.push({ anchor, kind, text: content.zh, ...(citation && { citation }) });
  };

  const welcome = add(variant === 'hk'
    ? { en: 'Dear [Name], thank you for your inquiry.', zh: '客户已发来询盘，请核对以下信息后回复。' }
    : { en: 'Hi [Name], thanks for reaching out.', zh: '收到客户询盘，请直接核对以下要点。' });
  note(welcome, 'cultural', {
    en: 'Use the buyer’s name if you know it, and match the formality of their opening.',
    zh: '知道买家姓名时可用姓名称呼，语气跟随对方来信的正式程度。',
  });

  const place = loadingPlace(inq);
  const quote = add(pricingText(inq, sheet, place));
  note(quote, 'cultural', {
    en: 'Put the currency, pricing unit and trade term together so the buyer can forward the offer as written.',
    zh: '把币种、计价单位和贸易术语放在同一句，方便买家原样转发。',
  });

  const questions = followUp(inq, place);
  const questionsAnchor = en.length;
  if (questions.length) {
    add(variant === 'hk'
      ? { en: 'To confirm the offer, could you help us clarify the following points?', zh: '请优先补齐以下信息。' }
      : { en: 'Could you confirm these details so we can finalize the offer?', zh: '待确认事项如下。' });
    questions.forEach(add);
  }
  const certifications = confirmed(inq.fields.compliance);
  const timing = confirmed(inq.fields.deadline);
  if (certifications || timing) {
    const requested = certifications && timing ? 'requested documents and delivery timing'
      : certifications ? 'requested documents' : 'requested delivery timing';
    const requestedZh = certifications && timing ? '所需认证与单证，以及交期' : certifications ? '所需认证与单证' : '买家要求的交期';
    add({ en: `We will check the ${requested} with our factory and get back to you.`, zh: `请向工厂确认${requestedZh}，确认后再回复买家。` });
  }
  const closing = add(variant === 'hk'
    ? { en: 'Kind regards, [Your name]', zh: '请业务同事复核后发出。' }
    : { en: 'Thanks, [Your name]', zh: '核对后请回复买家。' });
  const followup = questions.length ? questionsAnchor : closing;
  note(followup, 'cultural', {
    en: 'Group the questions that affect the quote so the buyer can answer them in one reply.',
    zh: '把影响报价的问题集中列出，让买家可以一次答齐。',
  });

  const risk = checkRisks(inq, rules);
  if (risk.summary.blocking) {
    note(quote, 'compliance', {
      en: 'Check the pending items in the risk report before making a firm commitment.',
      zh: '正式确认报价前，请先处理风险清单中的待确认事项及未覆盖条目。',
    });
  }
  for (const check of risk.checks.filter((check) => check.status === 'needs-confirm').slice(0, 3)) {
    note(quote, 'compliance', {
      en: `Pending rule review: ${check.rule.title} (${check.rule.source.name}).`,
      zh: `${check.rule.title}｜${check.note}｜来源 ${check.rule.source.name}`,
    });
  }
  const anchors = { introduction: welcome, quote, questions: followup };
  for (const evidence of options.evidence ?? []) note(anchors[evidence.target], 'evidence', evidence, evidence.citation);

  return {
    en: { text: en.join('\n'), annotations: enNotes },
    zh: { text: zh.join('\n'), annotations: zhNotes },
    variant,
  };
}
