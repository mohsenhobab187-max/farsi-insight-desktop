import { AnalyzedDocument, ProcessingMode, SentimentLabel, TopicInfo } from '../types/farsiInsight';

const PERSIAN_STOPWORDS = new Set([
  'از', 'به', 'در', 'با', 'برای', 'که', 'این', 'آن', 'را', 'و', 'یا', 'هم', 'اما', 'ولی',
  'است', 'هست', 'بود', 'شد', 'می', 'نمی', 'شود', 'کرد', 'دارد', 'دارند', 'ندارد', 'نیست',
  'من', 'ما', 'شما', 'او', 'آنها', 'ایشان', 'خود', 'هر', 'همه', 'هیچ', 'بسیار', 'خیلی',
  'واقعا', 'واقعاً', 'فقط', 'اگر', 'چون', 'تا', 'بر', 'پس', 'پیش', 'روی', 'زیر', 'کنار',
  'یک', 'دو', 'سه', 'چند', 'همین', 'همان', 'چرا', 'چه', 'چطور', 'کجا', 'کی', 'آیا',
  'بودم', 'بودیم', 'هستم', 'هستیم', 'کردم', 'کردیم', 'شدم', 'شدیم', 'دارم', 'داریم',
  'میشه', 'می‌شه', 'نمیشه', 'نمی‌شه', 'بوده', 'شده', 'کرده', 'گفته', 'میگه', 'گفت',
  'دیگه', 'دیگه‌', 'اصلا', 'اصلاً', 'البته', 'هرچند', 'مثلا', 'مثلاً', 'تقریبا', 'کاملا',
  'یه', 'تو', 'رو', 'واسه', 'بهم', 'برام', 'برات', 'باشه', 'باشند', 'کنید', 'کنند',
  'باید', 'نباید', 'شاید', 'مگر', 'حتی', 'جز', 'غیر', 'بدون', 'بین', 'میان', 'نزد',
]);

function tokenizeForTopic(normalizedText: string, includeBigrams: boolean): string[] {
  const words = normalizedText
    .replace(/[!؟?.,،؛:()«»"'\[\]{}\d۰-۹]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2 && !PERSIAN_STOPWORDS.has(w));

  if (!includeBigrams || words.length < 2) return words;
  const bigrams: string[] = [];
  for (let i = 0; i < words.length - 1; i++) {
    bigrams.push(`${words[i]} ${words[i + 1]}`);
  }
  return [...words, ...bigrams];
}

interface TfidfMatrix {
  vocab: string[];
  vectors: Float64Array[]; // normalized L2 vectors per doc
  docIndices: number[];
}

function buildTfidf(docs: AnalyzedDocument[], includeBigrams: boolean): TfidfMatrix {
  const validPairs: Array<{ idx: number; tokens: string[] }> = [];
  const df = new Map<string, number>();

  docs.forEach((doc, idx) => {
    if (doc.isInvalid || doc.isDuplicate) return;
    const tokens = tokenizeForTopic(doc.normalizedText, includeBigrams);
    if (tokens.length === 0) return;
    validPairs.push({ idx, tokens });
    const seen = new Set(tokens);
    for (const t of seen) {
      df.set(t, (df.get(t) ?? 0) + 1);
    }
  });

  const nDocs = validPairs.length;
  // Filter vocabulary: min df = 2 (when >= 10 docs) and top 250 terms by df/idf balance
  const minDf = nDocs >= 10 ? 2 : 1;
  const vocab = Array.from(df.entries())
    .filter(([, count]) => count >= minDf && count <= Math.max(2, nDocs * 0.85))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 220)
    .map(([term]) => term);

  const termIndex = new Map(vocab.map((t, i) => [t, i]));
  const vectors: Float64Array[] = [];
  const docIndices: number[] = [];

  for (const pair of validPairs) {
    const vec = new Float64Array(vocab.length);
    const tf = new Map<number, number>();
    for (const tok of pair.tokens) {
      const ti = termIndex.get(tok);
      if (ti !== undefined) {
        tf.set(ti, (tf.get(ti) ?? 0) + 1);
      }
    }
    let normSq = 0;
    for (const [ti, count] of tf.entries()) {
      const idf = Math.log((nDocs + 1) / ((df.get(vocab[ti]) ?? 1) + 1)) + 1;
      const val = (1 + Math.log(count)) * idf;
      vec[ti] = val;
      normSq += val * val;
    }
    const norm = Math.sqrt(normSq) || 1;
    for (let i = 0; i < vec.length; i++) {
      vec[i] /= norm;
    }
    vectors.push(vec);
    docIndices.push(pair.idx);
  }

  return { vocab, vectors, docIndices };
}

function dotProduct(a: Float64Array, b: Float64Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

/**
 * Deterministic Spherical K-Means (fast, lightweight)
 */
function runSphericalKMeans(vectors: Float64Array[], k: number, iterations = 14) {
  const n = vectors.length;
  const d = vectors[0]?.length ?? 0;
  const centroids: Float64Array[] = [];

  // Deterministic spread initialization (farthest-first heuristic)
  centroids.push(new Float64Array(vectors[0]));
  for (let c = 1; c < k; c++) {
    let bestIdx = c % n;
    let lowestMaxSim = Infinity;
    for (let i = 0; i < n; i++) {
      let maxSim = -1;
      for (const cent of centroids) {
        const sim = dotProduct(vectors[i], cent);
        if (sim > maxSim) maxSim = sim;
      }
      if (maxSim < lowestMaxSim) {
        lowestMaxSim = maxSim;
        bestIdx = i;
      }
    }
    centroids.push(new Float64Array(vectors[bestIdx]));
  }

  const assignments = new Int32Array(n);
  const confidences = new Float64Array(n);

  for (let iter = 0; iter < iterations; iter++) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      let bestCluster = 0;
      let bestSim = -1;
      for (let c = 0; c < k; c++) {
        const sim = dotProduct(vectors[i], centroids[c]);
        if (sim > bestSim) {
          bestSim = sim;
          bestCluster = c;
        }
      }
      if (assignments[i] !== bestCluster) changed = true;
      assignments[i] = bestCluster;
      confidences[i] = Math.max(0.25, Math.min(0.98, bestSim));
    }

    if (!changed && iter > 2) break;

    // Recompute normalized centroids
    for (let c = 0; c < k; c++) centroids[c].fill(0);
    for (let i = 0; i < n; i++) {
      const c = assignments[i];
      for (let j = 0; j < d; j++) centroids[c][j] += vectors[i][j];
    }
    for (let c = 0; c < k; c++) {
      let normSq = 0;
      for (let j = 0; j < d; j++) normSq += centroids[c][j] * centroids[c][j];
      const norm = Math.sqrt(normSq) || 1;
      for (let j = 0; j < d; j++) centroids[c][j] /= norm;
    }
  }

  // Compute average within-cluster similarity for Auto-K evaluation
  let totalSim = 0;
  for (let i = 0; i < n; i++) {
    totalSim += dotProduct(vectors[i], centroids[assignments[i]]);
  }

  return { assignments, confidences, topicVectors: centroids, avgSimilarity: totalSim / Math.max(1, n) };
}

/**
 * Lightweight Multiplicative Update NMF for Accurate Mode (V ≈ W * H)
 */
function runNMF(vectors: Float64Array[], k: number, iterations = 22) {
  const n = vectors.length;
  const d = vectors[0]?.length ?? 0;

  // Initialize W and H using Spherical K-Means warm start for stability & speed
  const init = runSphericalKMeans(vectors, k, 6);
  const W: Float64Array[] = Array.from({ length: n }, () => new Float64Array(k));
  const H: Float64Array[] = Array.from({ length: k }, (_, c) => {
    const row = new Float64Array(d);
    for (let j = 0; j < d; j++) row[j] = Math.max(0.01, init.topicVectors[c][j]);
    return row;
  });

  for (let i = 0; i < n; i++) {
    for (let c = 0; c < k; c++) {
      W[i][c] = init.assignments[i] === c ? 0.8 : 0.15;
    }
  }

  const eps = 1e-6;
  for (let iter = 0; iter < iterations; iter++) {
    // Update H: H = H * (W^T * V) / (W^T * W * H)
    const WtV: Float64Array[] = Array.from({ length: k }, () => new Float64Array(d));
    const WtW: Float64Array[] = Array.from({ length: k }, () => new Float64Array(k));

    for (let i = 0; i < n; i++) {
      for (let c = 0; c < k; c++) {
        const w = W[i][c];
        for (let j = 0; j < d; j++) WtV[c][j] += w * vectors[i][j];
        for (let c2 = 0; c2 < k; c2++) WtW[c][c2] += w * W[i][c2];
      }
    }

    for (let c = 0; c < k; c++) {
      for (let j = 0; j < d; j++) {
        let denom = eps;
        for (let c2 = 0; c2 < k; c2++) denom += WtW[c][c2] * H[c2][j];
        H[c][j] = H[c][j] * (WtV[c][j] / denom);
      }
    }

    // Update W: W = W * (V * H^T) / (W * H * H^T)
    const HHt: Float64Array[] = Array.from({ length: k }, () => new Float64Array(k));
    for (let c = 0; c < k; c++) {
      for (let c2 = 0; c2 < k; c2++) {
        let sum = 0;
        for (let j = 0; j < d; j++) sum += H[c][j] * H[c2][j];
        HHt[c][c2] = sum;
      }
    }

    for (let i = 0; i < n; i++) {
      for (let c = 0; c < k; c++) {
        let num = 0;
        for (let j = 0; j < d; j++) num += vectors[i][j] * H[c][j];
        let denom = eps;
        for (let c2 = 0; c2 < k; c2++) denom += W[i][c2] * HHt[c][c2];
        W[i][c] = W[i][c] * (num / denom);
      }
    }
  }

  const assignments = new Int32Array(n);
  const confidences = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let bestC = 0;
    let bestVal = -1;
    let sumVal = eps;
    for (let c = 0; c < k; c++) {
      sumVal += W[i][c];
      if (W[i][c] > bestVal) {
        bestVal = W[i][c];
        bestC = c;
      }
    }
    assignments[i] = bestC;
    confidences[i] = Number(Math.min(0.97, Math.max(0.35, bestVal / sumVal + 0.25)).toFixed(2));
  }

  return { assignments, confidences, topicVectors: H };
}

function chooseAutoK(vectors: Float64Array[]): number {
  const n = vectors.length;
  if (n < 6) return Math.max(1, Math.min(2, n));
  const maxK = Math.min(8, Math.max(3, Math.floor(Math.sqrt(n / 1.5))));
  let bestK = 3;
  let bestScore = -Infinity;
  for (let k = 2; k <= maxK; k++) {
    const res = runSphericalKMeans(vectors, k, 8);
    // Penalize excessive clusters slightly so topics remain cohesive
    const penalized = res.avgSimilarity - k * 0.025;
    if (penalized > bestScore) {
      bestScore = penalized;
      bestK = k;
    }
  }
  return bestK;
}

export function buildTopicsSummary(docs: AnalyzedDocument[], topicIdsAndNames: Map<string, { name: string; keywords: string[]; isCustomEdited?: boolean }>): TopicInfo[] {
  const validDocs = docs.filter((d) => !d.isInvalid && !d.isDuplicate && d.topicId);
  const total = validDocs.length || 1;
  const groups = new Map<string, AnalyzedDocument[]>();

  for (const doc of validDocs) {
    if (!doc.topicId) continue;
    const list = groups.get(doc.topicId) ?? [];
    list.push(doc);
    groups.set(doc.topicId, list);
  }

  const topics: TopicInfo[] = [];
  for (const [id, groupDocs] of groups.entries()) {
    const meta = topicIdsAndNames.get(id);
    const breakdown: Record<SentimentLabel, number> = {
      مثبت: 0,
      منفی: 0,
      خنثی: 0,
      ترکیبی: 0,
    };
    for (const d of groupDocs) breakdown[d.sentiment.label]++;

    const dominantSentiment = (Object.entries(breakdown) as Array<[SentimentLabel, number]>)
      .sort((a, b) => b[1] - a[1])[0][0];

    topics.push({
      id,
      name: meta?.name ?? groupDocs[0]?.topicName ?? id,
      keywords: meta?.keywords ?? [],
      docCount: groupDocs.length,
      percentage: Number(((groupDocs.length / total) * 100).toFixed(1)),
      sentimentBreakdown: breakdown,
      dominantSentiment,
      sampleDocIds: groupDocs.slice(0, 4).map((d) => d.id),
      isCustomEdited: meta?.isCustomEdited,
    });
  }

  return topics.sort((a, b) => b.docCount - a.docCount);
}

export function runTopicModeling(
  docs: AnalyzedDocument[],
  options: { topicCount: number | 'auto'; mode: ProcessingMode }
): { updatedDocs: AnalyzedDocument[]; topics: TopicInfo[] } {
  const includeBigrams = options.mode === 'accurate';
  const tfidf = buildTfidf(docs, includeBigrams);

  if (tfidf.vectors.length === 0 || tfidf.vocab.length === 0) {
    return {
      updatedDocs: docs.map((d) => ({ ...d, topicId: null, topicName: null, topicConfidence: 0 })),
      topics: [],
    };
  }

  const targetK =
    options.topicCount === 'auto'
      ? chooseAutoK(tfidf.vectors)
      : Math.max(1, Math.min(options.topicCount, tfidf.vectors.length));

  const modelOut =
    options.mode === 'accurate'
      ? runNMF(tfidf.vectors, targetK)
      : runSphericalKMeans(tfidf.vectors, targetK);

  const topicMeta = new Map<string, { name: string; keywords: string[] }>();

  for (let c = 0; c < targetK; c++) {
    const weights = modelOut.topicVectors[c];
    const rankedTerms = Array.from(weights)
      .map((w, idx) => ({ term: tfidf.vocab[idx], weight: w }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 6)
      .map((x) => x.term);

    const id = `topic_${c + 1}`;
    const name = rankedTerms.slice(0, 2).join(' و ') || `موضوع ${c + 1}`;
    topicMeta.set(id, { name, keywords: rankedTerms });
  }

  const updatedDocs = docs.map((d) => ({ ...d }));
  tfidf.docIndices.forEach((docIdx, vecIdx) => {
    const c = modelOut.assignments[vecIdx];
    const id = `topic_${c + 1}`;
    const meta = topicMeta.get(id);
    updatedDocs[docIdx].topicId = id;
    updatedDocs[docIdx].topicName = meta?.name ?? id;
    updatedDocs[docIdx].topicConfidence = Number(modelOut.confidences[vecIdx].toFixed(2));
  });

  // Propagate topic to duplicates from their original doc
  const byId = new Map(updatedDocs.map((d) => [d.id, d]));
  for (const d of updatedDocs) {
    if (d.isDuplicate && d.duplicateOfId) {
      const orig = byId.get(d.duplicateOfId);
      if (orig) {
        d.topicId = orig.topicId;
        d.topicName = orig.topicName;
        d.topicConfidence = orig.topicConfidence;
      }
    }
  }

  const topics = buildTopicsSummary(updatedDocs, topicMeta);
  return { updatedDocs, topics };
}

export function renameTopicInProject(
  docs: AnalyzedDocument[],
  topics: TopicInfo[],
  topicId: string,
  newName: string
): { updatedDocs: AnalyzedDocument[]; topics: TopicInfo[] } {
  const cleanName = newName.trim();
  if (!cleanName) return { updatedDocs: docs, topics };

  const updatedDocs = docs.map((d) =>
    d.topicId === topicId ? { ...d, topicName: cleanName } : d
  );

  const meta = new Map(
    topics.map((t) => [
      t.id,
      {
        name: t.id === topicId ? cleanName : t.name,
        keywords: t.keywords,
        isCustomEdited: t.id === topicId ? true : t.isCustomEdited,
      },
    ])
  );

  return { updatedDocs, topics: buildTopicsSummary(updatedDocs, meta) };
}

export function mergeTopicsInProject(
  docs: AnalyzedDocument[],
  topics: TopicInfo[],
  sourceTopicId: string,
  targetTopicId: string
): { updatedDocs: AnalyzedDocument[]; topics: TopicInfo[] } {
  if (sourceTopicId === targetTopicId) return { updatedDocs: docs, topics };
  const target = topics.find((t) => t.id === targetTopicId);
  const source = topics.find((t) => t.id === sourceTopicId);
  if (!target || !source) return { updatedDocs: docs, topics };

  const mergedKeywords = [...new Set([...target.keywords, ...source.keywords])].slice(0, 7);
  const updatedDocs = docs.map((d) =>
    d.topicId === sourceTopicId
      ? { ...d, topicId: targetTopicId, topicName: target.name }
      : d
  );

  const meta = new Map(
    topics
      .filter((t) => t.id !== sourceTopicId)
      .map((t) => [
        t.id,
        {
          name: t.name,
          keywords: t.id === targetTopicId ? mergedKeywords : t.keywords,
          isCustomEdited: true,
        },
      ])
  );

  return { updatedDocs, topics: buildTopicsSummary(updatedDocs, meta) };
}

export function splitTopicInProject(
  docs: AnalyzedDocument[],
  topics: TopicInfo[],
  topicId: string
): { updatedDocs: AnalyzedDocument[]; topics: TopicInfo[] } {
  const subset = docs.filter((d) => !d.isInvalid && !d.isDuplicate && d.topicId === topicId);
  if (subset.length < 4) return { updatedDocs: docs, topics };

  const subResult = runTopicModeling(subset, { topicCount: 2, mode: 'light' });
  const subDocMap = new Map(subResult.updatedDocs.map((d) => [d.id, d]));

  const idA = `${topicId}_a`;
  const idB = `${topicId}_b`;
  const topicA = subResult.topics[0];
  const topicB = subResult.topics[1];

  const updatedDocs = docs.map((d) => {
    const sub = subDocMap.get(d.id);
    if (!sub) return d;
    const isFirst = sub.topicId === 'topic_1';
    return {
      ...d,
      topicId: isFirst ? idA : idB,
      topicName: isFirst ? topicA?.name ?? `${d.topicName} (بخش ۱)` : topicB?.name ?? `${d.topicName} (بخش ۲)`,
    };
  });

  const meta = new Map<string, { name: string; keywords: string[]; isCustomEdited?: boolean }>();
  for (const t of topics) {
    if (t.id !== topicId) meta.set(t.id, { name: t.name, keywords: t.keywords, isCustomEdited: t.isCustomEdited });
  }
  if (topicA) meta.set(idA, { name: topicA.name, keywords: topicA.keywords, isCustomEdited: true });
  if (topicB) meta.set(idB, { name: topicB.name, keywords: topicB.keywords, isCustomEdited: true });

  return { updatedDocs, topics: buildTopicsSummary(updatedDocs, meta) };
}
