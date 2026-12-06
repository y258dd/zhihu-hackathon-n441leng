/**
 * 合规体检清单：按「中国出口侧 / 目的国准入 / 目的国流通」三层，列出这个货到这个市场必须办的事。
 *
 * 定位是检查清单，不是法律意见：每条只回答「有没有办、要不要人工确认」，
 * 不做合法/违法的判定，也不给税率结论。HS 编码与最终适用由报关行、认证机构确认。
 */

export type ComplianceSide = "export" | "market" | "circulation";
export type ComplianceMarket = "CN" | "US" | "EU" | "GB" | "SA";

export interface ComplianceRule {
  id: string;
  market: ComplianceMarket;
  side: ComplianceSide;
  title: string;
  detail: string;
  /** required：不办就进不去/被罚；check：需要人工确认是否适用 */
  level: "required" | "check";
  /** 客户询盘里若已提到这些能力，视为「已具备」 */
  evidence?: string[];
  /** 产品关键词命中才适用。未填表示所有品类都适用 */
  appliesWhen?: RegExp;
  source: { name: string; url?: string };
}

/* ---------------- 中国出口侧 ---------------- */

export const EXPORT_RULES: ComplianceRule[] = [
  {
    id: "export.rebate",
    market: "CN",
    side: "export",
    title: "出口退税率核对",
    detail:
      "灯具、机电类出口通常可按商品编码申报退增值税。退税率随编码调整，按报关用的最终 HS 编码在出口退税率文库核对，不要沿用上一单的税率。",
    level: "check",
    source: { name: "国家税务总局·出口退税率文库", url: "https://www.chinatax.gov.cn/" },
  },
  {
    id: "export.dual-use",
    market: "CN",
    side: "export",
    title: "两用物项 / 出口许可初筛",
    detail:
      "涉及加密、无人机、射频、激光、特殊化学品等可能落入两用物项清单，需要申请出口许可。普通照明、五金、纺织类一般不在清单内，但以海关归类为准。",
    level: "check",
    evidence: [],
    appliesWhen:
      /encrypt|加密|lithium|锂|battery|电池|laser|激光|drone|UAV|无人|radio|射频|wireless|无线|bluetooth|蓝牙|flammable|易燃|chemical|化学品|核|nuclear/i,
    source: {
      name: "《中华人民共和国两用物项出口管制条例》（国务院令第 792 号）",
      url: "https://www.gov.cn/",
    },
  },
  {
    id: "export.dangerous-goods",
    market: "CN",
    side: "export",
    title: "危险品运输鉴定",
    detail:
      "含锂电池、易燃液体、气雾剂等需要 UN38.3 测试报告与运输鉴定书，空运另有包装条款限制。不含上述成分的普通货物不需要。",
    level: "check",
    appliesWhen:
      /lithium|锂|battery|电池|aerosol|气雾|flammable|易燃|chemical|化学品/i,
    source: { name: "IATA 危险品规则 / 各承运人要求" },
  },
];

/* ---------------- 目的国 ---------------- */

const EU_RULES: ComplianceRule[] = [
  {
    id: "market.eu.ce",
    market: "EU",
    side: "market",
    title: "CE 标志（LVD / EMC / RoHS）",
    detail:
      "电气类产品需符合低电压指令 2014/35/EU、电磁兼容指令 2014/30/EU、有害物质限制 RoHS 2011/65/EU，做技术文件并出具符合性声明。灯具另需 EN 60598 安规测试。",
    level: "required",
    evidence: ["CE", "CE 认证", "CE 标志", "CE marking", "LVD", "EMC", "RoHS"],
    source: {
      name: "欧盟委员会·CE 标志",
      url: "https://single-market-economy.ec.europa.eu/single-market/ce-marking_en",
    },
  },
  {
    id: "market.eu.erp",
    market: "EU",
    side: "market",
    title: "能效要求与能效标签（ErP）",
    detail:
      "光源、灯具类属 ErP 指令 2009/125/EC 与能效标签法规 2019/2015 的覆盖范围，需在 EPREL 数据库登记并在包装上贴能效标签。",
    level: "required",
    evidence: ["ErP", "能效", "能效标签", "energy label", "EPREL"],
    source: { name: "欧盟·能效产品与 EPREL", url: "https://energy-efficient-products.ec.europa.eu/" },
  },
  {
    id: "market.eu.weee",
    market: "EU",
    side: "circulation",
    title: "WEEE 注册与回收责任",
    detail:
      "电子电气产品进入欧盟需在销售国完成 WEEE 注册（指令 2012/19/EU），承担回收费用。通常由欧盟进口商或授权代表办理。",
    level: "required",
    evidence: ["WEEE", "回收注册", "EPR"],
    source: {
      name: "欧盟委员会·WEEE",
      url: "https://environment.ec.europa.eu/topics/waste-and-recycling/waste-electrical-and-electronic-equipment-weee_en",
    },
  },
  {
    id: "market.eu.packaging",
    market: "EU",
    side: "circulation",
    title: "包装 EPR 与标识",
    detail:
      "销售包装需按包装与包装废弃物指令 94/62/EC 及各国 EPR 体系注册申报，包装材料标识按当地规则。",
    level: "check",
    evidence: ["EPR", "包装注册"],
    source: {
      name: "欧盟委员会·包装与包装废弃物",
      url: "https://environment.ec.europa.eu/topics/waste-and-recycling/packaging-waste_en",
    },
  },
];

const US_RULES: ComplianceRule[] = [
  {
    id: "market.us.fcc",
    market: "US",
    side: "market",
    title: "FCC 设备授权",
    detail:
      "带无线/射频发射的设备需 FCC ID 认证（47 CFR Part 15）；普通灯具等非射频设备走 SDoC 自我声明，保留测试报告。",
    level: "required",
    evidence: ["FCC", "FCC ID", "SDoC"],
    source: { name: "FCC·设备授权程序", url: "https://www.fcc.gov/general/equipment-authorization-procedures" },
  },
  {
    id: "market.us.doe",
    market: "US",
    side: "market",
    title: "DOE 能效标准与 FTC 能效标签",
    detail:
      "灯具等受管制产品需满足 10 CFR Part 430 能效标准，并按 FTC 要求加贴 EnergyGuide 标签；加州另需符合 Title 20。",
    level: "required",
    evidence: ["DOE", "EnergyGuide", "能效标签"],
    source: { name: "美国能源部·能效标准", url: "https://www.energy.gov/eere/buildings/appliance-and-equipment-standards-program" },
  },
  {
    id: "market.us.safety",
    market: "US",
    side: "circulation",
    title: "安全认证（UL / ETL）",
    detail:
      "联邦层面不强制，但电气产品进入渠道、过电气检查通常要求 UL 或 ETL 认证。零售商会直接要求，建议提前确认买家是否指定。",
    level: "check",
    evidence: ["UL", "ETL"],
    source: { name: "UL Solutions / Intertek（渠道要求，非联邦强制）" },
  },
  {
    id: "market.us.duty",
    market: "US",
    side: "market",
    title: "附加关税与贸易措施",
    detail:
      "部分中国原产商品适用 Section 301 附加关税或其他贸易措施。按最终 HTSUS 编码与原产地核对是否命中，本工具不给税率结论。",
    level: "check",
    source: { name: "美国国际贸易委员会·HTSUS", url: "https://hts.usitc.gov/" },
  },
];

const GB_RULES: ComplianceRule[] = [
  {
    id: "market.gb.ukca",
    market: "GB",
    side: "market",
    title: "UKCA 标志",
    detail:
      "英国市场需 UKCA 标志，同类产品测试数据通常可与 CE 共用。部分情形下 CE 仍被接受，按品类与投放时间确认适用条件。",
    level: "required",
    evidence: ["UKCA", "CE"],
    source: { name: "GOV.UK·UKCA 使用指引", url: "https://www.gov.uk/guidance/using-the-ukca-marking" },
  },
  {
    id: "market.gb.epr",
    market: "GB",
    side: "circulation",
    title: "包装 EPR 与 WEEE",
    detail:
      "英国已实施包装生产者责任延伸（EPR）申报，电子电气产品需完成 WEEE 注册。通常由英国进口商承担。",
    level: "check",
    evidence: ["EPR", "WEEE"],
    source: { name: "GOV.UK·包装 EPR", url: "https://www.gov.uk/guidance/extended-producer-responsibility-for-packaging-waste" },
  },
  {
    id: "market.gb.eei",
    market: "GB",
    side: "market",
    title: "能效标签与生态设计",
    detail:
      "脱离欧盟后英国保留本国能效标签与生态设计规则，光源类需按英国版能效标签标注。",
    level: "check",
    evidence: ["能效标签", "energy label"],
    source: { name: "GOV.UK·能效产品", url: "https://www.gov.uk/guidance/energy-efficiency-products" },
  },
];

const SA_RULES: ComplianceRule[] = [
  {
    id: "market.sa.saber",
    market: "SA",
    side: "market",
    title: "SABER 平台证书（PCoC / SCoC）",
    detail:
      "沙特进口需通过 SABER 平台办理产品符合性证书（PCoC）与装运符合性证书（SCoC），由沙特认可机构签发。",
    level: "required",
    evidence: ["SABER", "SASO", "PCoC", "SCoC"],
    source: { name: "SABER 平台", url: "https://saber.sa/" },
  },
  {
    id: "market.sa.energy",
    market: "SA",
    side: "market",
    title: "SASO 照明能效与安全技术法规",
    detail:
      "照明产品需符合 SASO 照明能效与安全技术法规，进口时随 SCoC 一并核验，能效标签按沙特要求标注。",
    level: "required",
    evidence: ["SASO", "能效标签"],
    source: { name: "沙特标准、计量和质量组织（SASO）", url: "https://www.saso.gov.sa/" },
  },
  {
    id: "market.sa.arabic",
    market: "SA",
    side: "circulation",
    title: "阿拉伯语标签与说明书",
    detail:
      "沙特要求产品标签、包装与说明书使用阿拉伯语或双语，缺阿拉伯语标注在清关和市场监管环节都可能被扣。",
    level: "check",
    source: { name: "SASO 标签要求" },
  },
];

export const MARKET_RULES: Record<ComplianceMarket, ComplianceRule[]> = {
  CN: [],
  US: US_RULES,
  EU: EU_RULES,
  GB: GB_RULES,
  SA: SA_RULES,
};

export const MARKETS: Record<ComplianceMarket, { name: string }> = {
  CN: { name: "中国" },
  US: { name: "美国" },
  EU: { name: "欧盟" },
  GB: { name: "英国" },
  SA: { name: "沙特" },
};

/** 已收录的国家代码 → 合规市场。欧盟成员国归到 EU，英国单独。 */
const COUNTRY_TO_MARKET: Record<string, ComplianceMarket> = {
  US: "US",
  GB: "GB",
  SA: "SA",
  DE: "EU",
  FR: "EU",
  NL: "EU",
  ES: "EU",
  IT: "EU",
  PL: "EU",
};

export function marketOf(countryCode: string | null): ComplianceMarket | null {
  if (!countryCode) return null;
  return COUNTRY_TO_MARKET[countryCode] ?? null;
}
