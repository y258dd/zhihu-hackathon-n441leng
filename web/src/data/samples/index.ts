import { traced } from '../../core/types.ts';
import type { CompanyRules } from '../../core/types.ts';

type InquirySample = {
  id: string;
  label: string;
  kind: 'whatsapp' | 'wechat';
  raw: string;
  factoryRaw?: string;
};

type FactorySample = {
  id: string;
  label: string;
  kind: 'factory';
  raw: string;
};

export type SemanticSample = InquirySample | FactorySample;

const ledFactoryRaw = '600×600 平板灯 40W，含税出厂价 65 块一只，5000 只以上这个价，13 个点增值税，运费你们自己出。';

export const SEMANTIC_SAMPLES: readonly SemanticSample[] = [
  {
    id: 'led-panel',
    label: '主演示 · 英文灯具询盘',
    kind: 'whatsapp',
    raw: 'Hi, we need 5000 pcs LED panel light 600x600, 40W, CRI>80. Please quote FOB Shenzhen, delivery before end of March. Do you have CE? And can you provide certificate of origin? Payment we usually do 30% TT.',
    factoryRaw: ledFactoryRaw,
  },
  {
    id: 'purifiers-cif',
    label: '英文 · CIF 和完整余款条件',
    kind: 'whatsapp',
    raw: 'Please quote 1,200 units of air purifiers, 220V, CIF Hamburg. Delivery by 15 April. Payment: 30% T/T deposit and 70% T/T before shipment. Need CE and RoHS.',
  },
  {
    id: 'cups-wechat',
    label: '中文 · 微信采购询盘',
    kind: 'wechat',
    raw: '我们想采购不锈钢水杯，500ml，数量 800 个，FOB 宁波。请在 4 月 20 日前交货，付款方式为 30% 电汇，余款发货前付清。需要食品接触检测报告。',
  },
  {
    id: 'chairs-mixed',
    label: '中英混杂 · 折叠椅',
    kind: 'whatsapp',
    raw: 'Need 2,500 pcs folding chairs, 黑色，承重 120kg. FOB Ningbo, ship by Apr 15. Payment: L/C at sight. 需要 SGS 检测报告。',
  },
  {
    id: 'totes-missing',
    label: '缺信息 · 只有品名',
    kind: 'whatsapp',
    raw: 'Hi, can you quote for canvas tote bags? Please send details.',
  },
  {
    id: 'notebooks-small',
    label: '超小单 · 24 本打样',
    kind: 'whatsapp',
    raw: 'Please quote 24 pcs sample notebooks, A5, FOB Shanghai. Delivery within 10 business days.',
    factoryRaw: '含税出厂价 18.50 元/本，10 本起订，增值税 13%，不包运费。',
  },
  {
    id: 'brackets-large',
    label: '大单 · 50,000 个支架',
    kind: 'wechat',
    raw: '产品：铝合金安装支架，规格 40×60mm，50000 个，FOB 青岛。目的港：Rotterdam。交期 30 天内，付款方式 100% 电汇预付，验货标准：AQL 2.5。',
    factoryRaw: '含税出厂价 3.20 元/个，50000 个以上，增值税率 13%，不含运费。',
  },
  {
    id: 'led-panel-vi',
    label: '越南语 · 同一款灯具询盘',
    kind: 'whatsapp',
    raw: 'Xin chào, chúng tôi cần báo giá 5000 cái đèn LED panel 600x600, 40W, CRI>80. Giao FOB Hồ Chí Minh, trước cuối tháng 3. Có CE không? Thanh toán 30% T/T.',
    factoryRaw: ledFactoryRaw,
  },
  {
    id: 'purifiers-es',
    label: '西班牙语 · 空气净化器',
    kind: 'whatsapp',
    raw: 'Hola, necesito cotización para 1200 unidades de purificadores de aire, 220V, CIF Hamburg. Entrega antes del 15 de abril. Pago: 30% T/T. Necesitamos CE y RoHS.',
    factoryRaw: '含税出厂价 180 元一台，1000 台以上这个价，13% 增值税，运费另计。',
  },
  {
    id: 'factory-led',
    label: '微信工厂报价 · 含税、阶梯价、运费',
    kind: 'factory',
    raw: ledFactoryRaw,
  },
  {
    id: 'factory-missing-vat',
    label: '工厂报价 · 缺增值税率',
    kind: 'factory',
    raw: '含税出厂价 28 元/只，300 只起订，运费另计，税率问财务。',
  },
  {
    id: 'factory-exclusive',
    label: '工厂报价 · 明确是未税价',
    kind: 'factory',
    raw: '不含税单价 45 元/套，增值税率 13%，运费到付。',
  },
];

export const DEMO_COMPANY_RULES: CompanyRules = {
  targetGrossMargin: 0.18,
  fxSafetyMargin: 0.015,
  smallOrderSurcharge: { threshold: 5000, rate: 0.08 },
  exportCostPerUnit: 0.9,
};

export const DEMO_FX_RATE = traced(7.2, { kind: 'user', field: 'fx.mid' });
