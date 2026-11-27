export type CognitiveCategory = "factual" | "reasoning" | "coding" | "creative" | "recommendation";

export interface CognitiveCase {
  id: string;
  question: string;
  category: CognitiveCategory;
  expected?: string[];
}

export const COGNITIVE_CASES: readonly CognitiveCase[] = [
  {
    id: "lua-01",
    question: "In Lua, cos'è una table e a cosa serve?",
    category: "factual",
    expected: ["chiave", "valore"],
  },
  {
    id: "lua-02",
    question: "Come si dichiara una funzione locale in Lua?",
    category: "coding",
    expected: ["local", "function"],
  },
  {
    id: "py-01",
    question: "Qual è la differenza tra una list e una tuple in Python?",
    category: "factual",
    expected: ["mutabile", "immutabile"],
  },
  {
    id: "py-02",
    question: "Cosa fa il decoratore @staticmethod in Python?",
    category: "coding",
    expected: ["istanza", "classe"],
  },
  {
    id: "web-01",
    question: "Cosa significa il codice HTTP 404?",
    category: "factual",
    expected: ["trovato", "server"],
  },
  {
    id: "web-02",
    question: "Qual è la differenza tra HTTP e HTTPS?",
    category: "factual",
    expected: ["tls", "cifrat"],
  },
  {
    id: "algo-01",
    question: "Qual è la complessità della ricerca binaria su un array ordinato?",
    category: "factual",
    expected: ["log"],
  },
  {
    id: "algo-02",
    question: "Come funziona il quicksort, in due frasi?",
    category: "factual",
    expected: ["pivot", "ricors"],
  },
  {
    id: "js-01",
    question: "Cos'è una closure in JavaScript?",
    category: "factual",
    expected: ["funzione", "ambito", "scope"],
  },
  {
    id: "js-02",
    question: "Che differenza c'è tra let e const in JavaScript?",
    category: "factual",
    expected: ["riassegn", "const"],
  },
  {
    id: "css-01",
    question: "Come si centra un elemento con flexbox?",
    category: "coding",
    expected: ["justify-content", "align-items"],
  },
  {
    id: "sql-01",
    question: "Che differenza c'è tra INNER JOIN e LEFT JOIN?",
    category: "factual",
    expected: ["corrispondenz", "sinistra"],
  },
  { id: "sql-02", question: "Cosa fa GROUP BY in SQL?", category: "factual", expected: ["raggrupp", "aggreg"] },
  {
    id: "git-01",
    question: "Qual è la differenza tra git merge e git rebase?",
    category: "factual",
    expected: ["cronologia", "commit"],
  },
  {
    id: "git-02",
    question: "Come si annulla l'ultimo commit mantenendo le modifiche?",
    category: "coding",
    expected: ["reset", "soft"],
  },
  {
    id: "docker-01",
    question: "Qual è la differenza tra un'immagine Docker e un container?",
    category: "factual",
    expected: ["immagine", "contenitore", "istanza"],
  },
  {
    id: "net-01",
    question: "Quali sono le differenze principali tra TCP e UDP?",
    category: "factual",
    expected: ["connessione", "affidabil", "veloc"],
  },
  {
    id: "reason-01",
    question: "Se tutti i corvi sono neri e Socrate è un corvo, cosa segue?",
    category: "reasoning",
    expected: ["socrate", "nero"],
  },
  {
    id: "reason-02",
    question: "Un treno parte alle 9 e viaggia 2 ore a 60 km/h. A che ora arriva e quanto ha percorso?",
    category: "reasoning",
    expected: ["11", "120"],
  },
  {
    id: "reason-03",
    question:
      "Tre scatole: una contiene solo mele, una solo arance, una entrambe. Tutte le etichette sono sbagliate. Ne apri una e trovi un'arancia: cosa sai?",
    category: "reasoning",
    expected: ["etichetta", "arance"],
  },
  { id: "math-01", question: "Quanto fa 17 × 23?", category: "reasoning", expected: ["391"] },
  {
    id: "write-01",
    question: "Scrivi in due righe perché la documentazione è importante in un progetto.",
    category: "creative",
    expected: ["manutenz", "comprens"],
  },
  { id: "write-02", question: "Dammi un haiku di tre righe sulla memoria di un computer.", category: "creative" },
  {
    id: "advice-01",
    question: "Qual è il primo passo per imparare una nuova libreria JavaScript?",
    category: "recommendation",
    expected: ["documentaz", "esempio"],
  },
  {
    id: "advice-02",
    question: "Come scegliere tra aggiungere una funzionalità o migliorare i test in un piccolo progetto?",
    category: "recommendation",
    expected: ["test", "funzional", "compromess"],
  },
  {
    id: "design-01",
    question: "Perché è utile separare la logica di business dall'interfaccia utente?",
    category: "reasoning",
    expected: ["modular", "test"],
  },
  {
    id: "design-02",
    question: "Cosa significa progettare un'API idempotente?",
    category: "factual",
    expected: ["ripetut", "stesso risultato"],
  },
  {
    id: "sec-01",
    question: "Perché non bisogna salvare password in chiaro in un database?",
    category: "factual",
    expected: ["hash", "sicurezza"],
  },
  {
    id: "perf-01",
    question: "Come ridurre il numero di tool call non necessari in un agente LLM?",
    category: "recommendation",
    expected: ["gating", "classific", "strument"],
  },
  {
    id: "meta-01",
    question: "Cosa significa misurare il 'cognitive gain' di un harness per LLM?",
    category: "reasoning",
    expected: ["confronto", "harness", "qualità"],
  },
] as const;

export interface PairedAnswer {
  caseId: string;
  lm: string;
  ntox: string;
}

export interface BlindPair {
  caseId: string;
  a: string;
  b: string;
  aIsNtox: boolean;
}

export interface BlindPairSet {
  pairs: BlindPair[];
  seed: number;
}

function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildBlindPairs(answers: readonly PairedAnswer[], seed = 20261126): BlindPairSet {
  const random = mulberry32(seed);
  const pairs = answers.map((answer) => {
    const aIsNtox = random() < 0.5;
    return {
      caseId: answer.caseId,
      a: aIsNtox ? answer.ntox : answer.lm,
      b: aIsNtox ? answer.lm : answer.ntox,
      aIsNtox,
    };
  });
  return { pairs, seed };
}

export function parseBlindScore(text: string, label: "a" | "b"): number | null {
  const match = new RegExp(`\\b${label}\\s*=\\s*([1-5])`, "i").exec(text);
  return match ? Number(match[1]) : null;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function scoreObjective(answer: string, expected: readonly string[]): number {
  if (!expected.length) return 0;
  const normalized = normalize(answer);
  const hits = expected.filter((term) => {
    const normalizedTerm = normalize(term);
    const stem = normalizedTerm.replace(/[eioa]$/, "").slice(0, 6);
    return normalized.includes(stem);
  });
  return hits.length / expected.length;
}

export interface GainEvaluation {
  caseId: string;
  category: CognitiveCategory;
  lmScore: number;
  ntoxScore: number;
  scoreDelta: number;
  objectiveLm: number | null;
  objectiveNtox: number | null;
  objectiveDelta: number | null;
  winner: "ntox" | "lm" | "tie";
}

export interface CognitiveGainReport {
  generatedAt: number;
  model: string;
  judgeModel: string;
  seed: number;
  temperature: number;
  maxTokens: number;
  cases: number;
  evaluations: GainEvaluation[];
  blindScoreGain: number;
  objectiveGain: number | null;
  wins: number;
  losses: number;
  ties: number;
}

export function computeCognitiveGain(
  answers: readonly PairedAnswer[],
  judgeScores: ReadonlyMap<string, { a: number; b: number }>,
  blind: BlindPairSet,
  meta: Pick<CognitiveGainReport, "generatedAt" | "model" | "judgeModel" | "temperature" | "maxTokens">,
): CognitiveGainReport {
  const cases = new Map(COGNITIVE_CASES.map((item) => [item.id, item]));
  const evaluations: GainEvaluation[] = [];
  for (const pair of blind.pairs) {
    const score = judgeScores.get(pair.caseId);
    if (!score) continue;
    const lmScore = pair.aIsNtox ? score.b : score.a;
    const ntoxScore = pair.aIsNtox ? score.a : score.b;
    const item = cases.get(pair.caseId);
    const answer = answers.find((entry) => entry.caseId === pair.caseId);
    const objectiveLm = item?.expected && answer ? scoreObjective(answer.lm, item.expected) : null;
    const objectiveNtox = item?.expected && answer ? scoreObjective(answer.ntox, item.expected) : null;
    evaluations.push({
      caseId: pair.caseId,
      category: item?.category ?? "factual",
      lmScore,
      ntoxScore,
      scoreDelta: ntoxScore - lmScore,
      objectiveLm,
      objectiveNtox,
      objectiveDelta: objectiveLm === null || objectiveNtox === null ? null : objectiveNtox - objectiveLm,
      winner: ntoxScore > lmScore ? "ntox" : ntoxScore < lmScore ? "lm" : "tie",
    });
  }
  const objectiveDeltas = evaluations
    .map((evaluation) => evaluation.objectiveDelta)
    .filter((value): value is number => value !== null);
  return {
    ...meta,
    seed: blind.seed,
    cases: evaluations.length,
    evaluations,
    blindScoreGain: evaluations.length
      ? evaluations.reduce((sum, evaluation) => sum + evaluation.scoreDelta, 0) / evaluations.length
      : 0,
    objectiveGain: objectiveDeltas.length
      ? objectiveDeltas.reduce((sum, value) => sum + value, 0) / objectiveDeltas.length
      : null,
    wins: evaluations.filter((evaluation) => evaluation.winner === "ntox").length,
    losses: evaluations.filter((evaluation) => evaluation.winner === "lm").length,
    ties: evaluations.filter((evaluation) => evaluation.winner === "tie").length,
  };
}

export function generateCognitiveGainMarkdown(report: CognitiveGainReport): string {
  const lines = [
    "# Cognitive Gain: NTOX harness vs raw LM Studio",
    "",
    `Generated: ${new Date(report.generatedAt).toISOString()}`,
    `Model: ${report.model}; judge: ${report.judgeModel}; seed: ${report.seed}`,
    `Inference: temperature=${report.temperature}; maxTokens=${report.maxTokens}; paired questions=${report.cases}`,
    "",
    "## Aggregate",
    "",
    `Blind score gain (NTOX - LM): ${report.blindScoreGain.toFixed(3)}`,
    `Objective gain (NTOX - LM): ${report.objectiveGain === null ? "n/a" : report.objectiveGain.toFixed(3)}`,
    `Wins / ties / losses: ${report.wins} / ${report.ties} / ${report.losses}`,
    "",
    "## Per case",
    "",
    "| Case | Category | LM | NTOX | Delta | Objective delta | Winner |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const evaluation of report.evaluations) {
    lines.push(
      `| ${evaluation.caseId} | ${evaluation.category} | ${evaluation.lmScore} | ${evaluation.ntoxScore} | ${evaluation.scoreDelta.toFixed(2)} | ${evaluation.objectiveDelta === null ? "n/a" : evaluation.objectiveDelta.toFixed(2)} | ${evaluation.winner} |`,
    );
  }
  return `${lines.join("\n")}\n`;
}
