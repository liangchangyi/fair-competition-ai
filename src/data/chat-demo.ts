export type ChatSession = {
  id: string;
  title: string;
  active: boolean;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  tags?: readonly string[];
};

export type {
  Citation,
  RegulationCitation,
  RuleCitation,
} from "@/types/citation";

export const DEMO_SESSIONS: readonly ChatSession[] = [
  {
    id: "s1",
    title: "本地注册奖励是否合规",
    active: true,
  },
  {
    id: "s2",
    title: "招标投标本地业绩限制",
    active: false,
  },
  {
    id: "s3",
    title: "财政补贴例外规定分析",
    active: false,
  },
] as const;

export const DEMO_MESSAGES: readonly ChatMessage[] = [
  {
    id: "m1",
    role: "user",
    content:
      "某市规定，申请产业扶持资金的企业必须在本市注册并纳税，这一条件是否存在公平竞争审查风险？",
  },
  {
    id: "m2",
    role: "assistant",
    content:
      "该条款可能存在较高的公平竞争风险。将企业在本地注册、纳税作为取得产业扶持资金的必要条件，可能对外地经营者形成差别待遇，并影响经营主体跨区域自由流动。\n\n但仅凭该条款不能直接形成最终结论，还需要核实政策制定依据、扶持资金性质、适用对象以及是否可能符合例外规定。",
    tags: ["注册地差别待遇", "本地纳税条件", "需要进一步核实"],
  },
] as const;

export const DEMO_CITATIONS = [
  {
    id: "c1",
    kind: "现行规范" as const,
    name: "公平竞争审查条例",
    article: "示例条文",
    summary:
      "政策措施不得含有影响经营主体公平参与市场竞争的不合理条件",
    status: "现行有效",
  },
  {
    id: "c2",
    kind: "审查规则" as const,
    name: "本地注册条件审查规则",
    ruleId: "R001",
    summary:
      "不得无正当依据将经营者在特定区域注册作为获取政策支持的必要条件",
  },
] as const;

export const DEMO_DISCLAIMER =
  "以上内容当前仅为界面演示数据，不代表正式法律结论。";
