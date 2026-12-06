export interface CertificationSchedule {
  name: string;
  mandatory: boolean;
  /** 行业排期中位（天），波动范围见 note */
  leadTimeDays: number;
  note: string;
  source: string;
}

export interface DestinationProfile {
  code: string;
  name: string;
  nameEn: string;
  currency: string;
  /** 标准税率。null 表示没有可直接用于全国估算的单一税率。 */
  vat: { rate: number; name: string; note: string } | null;
  importDutyHint: string;
  compliance: string[];
  /** 目的国强制认证及行业排期。未收录的国家不填，交期估算会明确说明。 */
  certifications?: CertificationSchedule[];
  source: string;
  checkedAt: string;
  guidanceSource?: string;
}

export interface FreightSnapshot {
  publishedAt: string;
  source: string;
  lanes: { lane: string; unit: string; value: number }[];
}

const checkedAt = '2026-12-05';
const euVatSource = 'https://europa.eu/youreurope/business/finance-and-tax/vat/vat-rules-rates/index_en.htm';
const euCeSource = 'https://europa.eu/youreurope/business/product-rules-compliance/general-product-compliance/ce-marking/index_en.htm';
const euDutyHint = '按欧盟 TARIC 核对商品编码、原产地及适用贸易措施。';
const euCompliance = ['CE（仅适用产品）', '按品类核对标签与技术文件'];

const ceCert: CertificationSchedule = {
  name: 'CE（LVD/EMC）', mandatory: true, leadTimeDays: 28,
  note: '行业排期约 3–6 周，平均约 24 天；灯具类需 EN 60598 等安规与 EMC 测试。',
  source: 'https://topchinasourcing.com/ce-vs-ukca-marking-for-china-imports-2026-cost-and-timeline/',
};
const fccCert: CertificationSchedule = {
  name: 'FCC SDoC（EMC）', mandatory: true, leadTimeDays: 21,
  note: '行业排期约 2–4 周；普通非射频设备（含 LED 灯具）走 SDoC 路径。',
  source: 'https://www.cblueasia.com/index.php/xingyexinwen/10035.html',
};
const ukcaCert: CertificationSchedule = {
  name: 'UKCA', mandatory: true, leadTimeDays: 28,
  note: '行业排期约 3–6 周，平均约 24 天；多数品类测试数据可与 CE 共用。',
  source: 'https://topchinasourcing.com/ce-vs-ukca-marking-for-china-imports-2026-cost-and-timeline/',
};

function euDestination(code: string, name: string, nameEn: string, rate: number): DestinationProfile {
  return {
    code, name, nameEn, currency: 'EUR',
    vat: { rate, name: 'VAT', note: '标准税率。部分商品和特殊税区适用不同税率。' },
    importDutyHint: euDutyHint,
    compliance: [...euCompliance],
    certifications: [ceCert],
    source: euVatSource,
    checkedAt,
    guidanceSource: euCeSource,
  };
}

export const DESTINATION_PROFILES: readonly DestinationProfile[] = [
  {
    code: 'US', name: '美国', nameEn: 'United States', currency: 'USD', vat: null,
    importDutyHint: '美国无联邦 VAT。州和地方销售税按辖区及交易情形确认。进口按 HTSUS 编码和原产地核对关税与适用的附加税。',
    compliance: ['FCC 设备授权（仅适用的射频设备）'],
    certifications: [fccCert],
    source: 'https://www.usa.gov/state-taxes',
    guidanceSource: 'https://www.govinfo.gov/content/pkg/CFR-2025-title47-vol1/pdf/CFR-2025-title47-vol1-part2-subpartJ.pdf',
    checkedAt,
  },
  {
    code: 'CA', name: '加拿大', nameEn: 'Canada', currency: 'CAD',
    vat: { rate: 0.05, name: 'GST', note: '联邦标准 GST。省级税及 HST 按销售地与进口情形另行核对。' },
    importDutyHint: '按 CBSA 税则编码和原产地核对关税、优惠待遇及适用的贸易救济措施。',
    compliance: ['按品类确认其他政府部门的许可证与产品要求'],
    source: 'https://www.cbsa-asfc.gc.ca/import/guide-3-eng.html',
    checkedAt,
  },
  {
    code: 'BR', name: '巴西', nameEn: 'Brazil', currency: 'BRL', vat: null,
    importDutyHint: '按 NCM 核对进口关税。进口环节涉及联邦和州级税费，ICMS 随州和货物变化。税改过渡期按申报日期、商品和进口州逐项核对。',
    compliance: ['按品类核对 INMETRO 合格评定与进口许可'],
    source: 'https://www.trade.gov/country-commercial-guides/brazil-import-tariffs',
    guidanceSource: 'https://www.trade.gov/country-commercial-guides/brazil-standards-trade',
    checkedAt,
  },
  {
    code: 'GB', name: '英国', nameEn: 'United Kingdom', currency: 'GBP',
    vat: { rate: 0.20, name: 'VAT', note: '标准税率。部分商品适用低税率、零税率或免税。' },
    importDutyHint: '按 UK Trade Tariff 核对商品编码、原产地、关税及措施。北爱尔兰按适用规则另核。',
    compliance: ['按品类和销售地区核对 UKCA、CE 或 CE+UKNI 的适用条件'],
    certifications: [ukcaCert],
    source: 'https://www.gov.uk/vat-rates',
    guidanceSource: 'https://www.gov.uk/guidance/placing-ukca-or-ce-marked-products-on-the-market-in-great-britain',
    checkedAt,
  },
  euDestination('DE', '德国', 'Germany', 0.19),
  euDestination('FR', '法国', 'France', 0.20),
  euDestination('NL', '荷兰', 'Netherlands', 0.21),
  euDestination('ES', '西班牙', 'Spain', 0.21),
  euDestination('IT', '意大利', 'Italy', 0.22),
  euDestination('PL', '波兰', 'Poland', 0.23),
  euDestination('SE', '瑞典', 'Sweden', 0.25),
  {
    code: 'JP', name: '日本', nameEn: 'Japan', currency: 'JPY',
    vat: { rate: 0.10, name: '消费税', note: '标准税率含国税及地方消费税。部分商品适用降档税率。' },
    importDutyHint: '按日本海关税则、原产地和适用协定核对进口关税。',
    compliance: ['PSE（适用的电气用品）'],
    source: 'https://www.nta.go.jp/english/taxes/consumption_tax/01.htm',
    guidanceSource: 'https://laws.e-gov.go.jp/law/336AC0000000234',
    checkedAt,
  },
  {
    code: 'KR', name: '韩国', nameEn: 'South Korea', currency: 'KRW',
    vat: { rate: 0.10, name: 'VAT', note: '标准税率。具体免税待遇按品类及进口方式核对。' },
    importDutyHint: '按韩国海关税则核对 HS 编码和原产地。协定税率须核对原产资格。',
    compliance: ['按品类核对 KC 合格评定与标识'],
    source: 'https://www.investkorea.org/ik-en/cntnts/i-399/web.do',
    guidanceSource: 'https://www.trade.gov/country-commercial-guides/south-korea-standards-trade',
    checkedAt,
  },
  {
    code: 'AU', name: '澳大利亚', nameEn: 'Australia', currency: 'AUD',
    vat: { rate: 0.10, name: 'GST', note: '应税进口按应税进口价值计征。部分商品及低值交易适用其他规则。' },
    importDutyHint: '按澳大利亚边境执法局税则核对商品分类、原产地优惠和清关费用。',
    compliance: ['按品类核对产品安全和生物安全进口条件'],
    source: 'https://www.abf.gov.au/importing-exporting-and-manufacturing/importing/cost-of-importing-goods/gst-and-other-taxes',
    checkedAt,
  },
  {
    code: 'NZ', name: '新西兰', nameEn: 'New Zealand', currency: 'NZD',
    vat: { rate: 0.15, name: 'GST', note: '标准税率。低值货物和豁免商品有专门规则。' },
    importDutyHint: '按新西兰海关税则和原产地核对关税及清关费用。',
    compliance: ['按品类核对进口卫生标准与生物安全文件'],
    source: 'https://www.ird.govt.nz/gst/charging-gst',
    guidanceSource: 'https://www.mpi.govt.nz/import/',
    checkedAt,
  },
  {
    code: 'SG', name: '新加坡', nameEn: 'Singapore', currency: 'SGD',
    vat: { rate: 0.09, name: 'GST', note: '标准税率。低值货物和进口减免须按交易与申报情形核对。' },
    importDutyHint: '向新加坡海关核对应税货物类别、原产地和进口 GST。烟酒等应税类别另核。',
    compliance: ['核对进口准证和受管制商品要求'],
    source: 'https://www.iras.gov.sg/taxes/goods-services-tax-(gst)/basics-of-gst/current-gst-rates',
    guidanceSource: 'https://www.customs.gov.sg/doing-business/import-operations/import-operations-overview/',
    checkedAt,
  },
  {
    code: 'MY', name: '马来西亚', nameEn: 'Malaysia', currency: 'MYR',
    vat: {
      rate: 0.10, name: 'Sales Tax',
      note: '10% 为销售税的参考税档。部分货品适用 5%、从量税率或免税。进口估算前按 HS 编码确认税档。',
    },
    importDutyHint: '按马来西亚皇家海关税则核对进口关税和 SST 销售税。',
    compliance: ['按 HS 编码核对销售税令及免税令'],
    source: 'https://mysst.customs.gov.my/faq-transition-of-sales-tax-rate-changes-2025/',
    checkedAt,
  },
  {
    code: 'TH', name: '泰国', nameEn: 'Thailand', currency: 'THB',
    vat: { rate: 0.07, name: 'VAT', note: '泰国税务局公布的通用适用税率。减免及后续调整按申报日期核对。' },
    importDutyHint: '按泰国海关税则核对 HS 编码、原产地及适用协定税率。',
    compliance: ['进口时核对海关申报和 VAT 缴纳凭证'],
    source: 'https://www.rd.go.th/english/6043.html',
    checkedAt,
  },
  {
    code: 'VN', name: '越南', nameEn: 'Vietnam', currency: 'VND',
    vat: { rate: 0.10, name: 'VAT', note: '法定标准税率。部分货物适用低税率、临时减税或免税，按商品分类和申报日期确认。' },
    importDutyHint: '按越南海关税则核对 HS 编码、原产地和适用协定税率。',
    compliance: ['按品类核对进口许可和技术法规要求'],
    source: 'https://vanban.chinhphu.vn/?pageid=27160&docid=212476',
    guidanceSource: 'https://www.trade.gov/country-commercial-guides/vietnam-import-tariffs',
    checkedAt,
  },
  {
    code: 'AE', name: '阿联酋', nameEn: 'United Arab Emirates', currency: 'AED',
    vat: { rate: 0.05, name: 'VAT', note: '标准税率。适用的零税率、豁免和指定区安排按货物与交易核对。' },
    importDutyHint: '按适用海关税则、商品编码及原产地核对关税。指定区货物进入本土市场时另核。',
    compliance: ['按品类核对受监管产品的 MoIAT 合格证书'],
    source: 'https://tax.gov.ae/en/taxes/vat.aspx',
    guidanceSource: 'https://moiat.gov.ae/en/services/issue-conformity-certificates-for-regulated-products',
    checkedAt,
  },
  {
    code: 'SA', name: '沙特阿拉伯', nameEn: 'Saudi Arabia', currency: 'SAR',
    vat: { rate: 0.15, name: 'VAT', note: '标准税率。具体减免与进口申报口径按 ZATCA 规定核对。' },
    importDutyHint: '按 ZATCA 综合税则核对 HS 编码、原产地和进口关税。',
    compliance: ['按品类核对 SASO 技术法规及 SABER 证书'],
    source: 'https://www.trade.gov/country-commercial-guides/saudi-arabia-import-tariffs',
    guidanceSource: 'https://www.trade.gov/country-commercial-guides/saudi-arabia-standards-trade',
    checkedAt,
  },
];

/** 上海航运交易所公开表列出的航线和箱型，供估算器选线。 */
export const SCFI_LANES = {
  USWC: { lane: '上海 → 美西基本港（40 英尺）', unit: 'USD/FEU' },
  USEC: { lane: '上海 → 美东基本港（40 英尺）', unit: 'USD/FEU' },
  EU: { lane: '上海 → 欧洲基本港（40 英尺）', unit: 'USD/FEU' },
  SEA: { lane: '上海 → 新加坡（20 英尺）', unit: 'USD/TEU' },
} as const;

// 周报公开的是整箱海运费及海运附加费。东南亚段只有综合指数点位。
// lanes 缺某条航线时，可提示用户填写货代报价。
export const SCFI_SNAPSHOT: FreightSnapshot = {
  publishedAt: '2026-12-04',
  source: 'https://www.chineseshipping.com.cn/cninfo/marketreport/Container/CCFIWeek/202612/t20261204_1481023.shtml',
  lanes: [
    { ...SCFI_LANES.USWC, value: 6091 },
    { ...SCFI_LANES.USEC, value: 8096 },
    { ...SCFI_LANES.EU, value: 4063 },
  ],
};

/** B 模块的估算场景参数。装载量是分摊假设，不是集装箱标称容积。 */
export const FREIGHT_MODEL = {
  kgPerCbm: 167, effectiveCbm: { 'USD/FEU': 28, 'USD/TEU': 14 }, spread: 0.25,
  weightSource: 'https://www.dhl.com/content/dam/dhl/local/de/dhl-global-forwarding/documents/pdf/de-loc-dgf-terms-conditions-offers-en.pdf',
} as const;

export const LED_US_REFERENCE = {
  domestic: { min: 159.60, max: 176.40, note: '深圳龙岗 2019-10-15 工程材料参考价，600×600 mm LED 平板灯，元/套；采购渠道与批量有差异。',
    source: 'https://www.lg.gov.cn/attachment/0/719/719140/8238750.pdf#page=22' },
  retail: { min: 39.45, max: 54, note: 'ELEDLights 美国目录，MaxLite 与 RAB 两款 2×2 英尺、最高 40 W 面板灯，按每件美元挂牌价比较。',
    source: 'https://www.eledlights.com/collections/2x2-led-panel-lights' },
  checkedAt: '2026-12-06',
  // 用于体验报价流程的情景假设，须由用户按装箱单、渠道协议和税则更新。
  kgPerPiece: 2, cbmPerPiece: 0.012, marginPct: 30, importPct: 10,
} as const;

/** 各航线的海上航行天数区间与中位。不含起运港操作、清关和末端配送。 */
export const DELIVERY_MODEL: Record<'USWC' | 'USEC' | 'EU' | 'SEA', {
  min: number; max: number; median: number; note: string; source: string;
}> = {
  USWC: { min: 14, max: 18, median: 16, note: '中国至美西基本港普船海上航行时间；全程（含两端操作）约 20–30 天。',
    source: 'https://www.amassfreight.com/journalism/info/?id=20,933' },
  USEC: { min: 25, max: 30, median: 28, note: '中国至美东基本港全海运（经巴拿马运河）海上时间；全程约 30–40 天。',
    source: 'https://www.amassfreight.com/journalism/info/?id=20,933' },
  EU: { min: 30, max: 45, median: 35, note: '中国至欧洲主要港口海上时间约 30–50 天，主流港口（英国/德国）约 35 天。',
    source: 'https://m.pfcexpress.com/news/guojihaiyunouzhou.html' },
  SEA: { min: 4, max: 10, median: 7, note: '中国至东南亚主要港口直航，华东/华南出发约 3–10 天；项目估算，须按货代船期复核。',
    source: 'https://www.by56.com/news/54229.html' },
};
