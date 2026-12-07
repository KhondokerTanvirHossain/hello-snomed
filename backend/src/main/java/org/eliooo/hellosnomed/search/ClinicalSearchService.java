package org.eliooo.hellosnomed.search;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.apache.lucene.analysis.Analyzer;
import org.apache.lucene.analysis.LowerCaseFilter;
import org.apache.lucene.analysis.TokenStream;
import org.apache.lucene.analysis.miscellaneous.PerFieldAnalyzerWrapper;
import org.apache.lucene.analysis.ngram.EdgeNGramTokenFilter;
import org.apache.lucene.analysis.pattern.PatternReplaceFilter;
import org.apache.lucene.analysis.standard.StandardTokenizer;
import org.apache.lucene.analysis.tokenattributes.CharTermAttribute;
import org.apache.lucene.document.Document;
import org.apache.lucene.document.FeatureField;
import org.apache.lucene.document.Field;
import org.apache.lucene.document.StoredField;
import org.apache.lucene.document.StringField;
import org.apache.lucene.document.TextField;
import org.apache.lucene.index.IndexWriter;
import org.apache.lucene.index.IndexWriterConfig;
import org.apache.lucene.index.Term;
import org.apache.lucene.search.BooleanClause;
import org.apache.lucene.search.BooleanQuery;
import org.apache.lucene.search.BoostQuery;
import org.apache.lucene.search.FuzzyQuery;
import org.apache.lucene.search.IndexSearcher;
import org.apache.lucene.search.PrefixQuery;
import org.apache.lucene.search.Query;
import org.apache.lucene.search.ScoreDoc;
import org.apache.lucene.search.SearcherFactory;
import org.apache.lucene.search.SearcherManager;
import org.apache.lucene.search.TermQuery;
import org.apache.lucene.search.TopDocs;
import org.apache.lucene.store.MMapDirectory;
import org.eliooo.hellosnomed.search.BdOpdSeedLoader.CompoundMacroSeed;
import org.eliooo.hellosnomed.search.BdOpdSeedLoader.ConceptSeed;
import org.eliooo.hellosnomed.search.BdOpdSeedLoader.GuidedPromotion;
import org.eliooo.hellosnomed.search.BdOpdSeedLoader.GuidedTemplateSeed;
import org.eliooo.hellosnomed.search.BdOpdSeedLoader.HistoryCategorySeed;
import org.eliooo.hellosnomed.search.BdOpdSeedLoader.SectionSeed;
import org.eliooo.hellosnomed.search.BdOpdSeedLoader.SeedCatalog;
import org.eliooo.hellosnomed.search.BdOpdSeedLoader.SlotCodeSeed;
import org.eliooo.hellosnomed.search.OeVerifiedPackLoader.OeEntrySeed;
import org.eliooo.hellosnomed.search.OeVerifiedPackLoader.OeGuidedSlotsSeed;
import org.eliooo.hellosnomed.search.OeVerifiedPackLoader.OeSlotOptionSeed;
import org.eliooo.hellosnomed.search.OeVerifiedPackLoader.OeVerifiedPack;
import org.eliooo.hellosnomed.search.SearchModels.CommitRequest;
import org.eliooo.hellosnomed.search.SearchModels.CommittedEncounterItem;
import org.eliooo.hellosnomed.search.SearchModels.CompoundMacroDto;
import org.eliooo.hellosnomed.search.SearchModels.ConceptRecord;
import org.eliooo.hellosnomed.search.SearchModels.GuidedCatalogResponse;
import org.eliooo.hellosnomed.search.SearchModels.GuidedPromotionRuleDto;
import org.eliooo.hellosnomed.search.SearchModels.GuidedTemplateDto;
import org.eliooo.hellosnomed.search.SearchModels.HistoryCategory;
import org.eliooo.hellosnomed.search.SearchModels.MatchTier;
import org.eliooo.hellosnomed.search.SearchModels.MatchedConceptDto;
import org.eliooo.hellosnomed.search.SearchModels.NextHopDto;
import org.eliooo.hellosnomed.search.SearchModels.OeSystem;
import org.eliooo.hellosnomed.search.SearchModels.QuickChip;
import org.eliooo.hellosnomed.search.SearchModels.ScoreBreakdown;
import org.eliooo.hellosnomed.search.SearchModels.SearchMode;
import org.eliooo.hellosnomed.search.SearchModels.SearchResponse;
import org.eliooo.hellosnomed.search.SearchModels.SlotCodeDto;
import org.eliooo.hellosnomed.search.SearchModels.UiContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

import java.io.BufferedReader;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

@Service
public class ClinicalSearchService {

    private static final Logger log = LoggerFactory.getLogger(ClinicalSearchService.class);

    private static final Set<String> CLINICAL_TAGS = Set.of(
            "finding", "disorder", "event", "procedure", "situation"
    );
    private static final Set<String> ALLERGY_TAGS = Set.of(
            "substance", "medicinal product"
    );
    private static final Set<String> INDEXED_TAGS = Set.of(
            "finding", "disorder", "event", "procedure", "situation", "substance", "medicinal product"
    );

    private static final int L1_TOP_K = 250;
    private static final int L2_TOP_K = 8;
    private static final int FUZZY_MAX_EXPANSIONS = 25;
    private static final int FUZZY_MAX_QUERY_TOKENS = 4;
    private static final double ALPHA_STATIC_PRIOR = 15.0;
    private static final double USAGE_BOOST_CAP = 2.0;
    private static final double USAGE_BOOST_WEIGHT = 10.0;

    // Field names
    private static final String F_IDX = "idx";
    private static final String F_CONCEPT_ID = "concept_id";
    private static final String F_SEMANTIC_TAG = "semantic_tag";
    private static final String F_PREF_EDGE = "preferred_term_edge";
    private static final String F_PREF_STD = "preferred_term_std";
    private static final String F_SYN_EDGE = "synonyms_edge";
    private static final String F_SYN_STD = "synonyms_std";
    private static final String F_SHORTHAND = "shorthand";
    private static final String F_PHONETIC_EDGE = "phonetic_edge";
    private static final String F_PHONETIC_FOLDED = "phonetic_folded";
    private static final String F_PRIOR = "prior";
    private static final String PRIOR_FEATURE = "clinical_weight";
    private static final String F_OE_ENTRY = "oe_entry";
    private static final String F_OE_SYSTEM = "oe_system";

    // Phonetic token-level patterns
    private static final Pattern P_PH = Pattern.compile("^ph");
    private static final Pattern P_PN = Pattern.compile("^pn");
    private static final Pattern P_PS = Pattern.compile("^ps");
    private static final Pattern P_RH = Pattern.compile("^rh");
    private static final Pattern P_AE_OE = Pattern.compile("ae|oe");
    private static final Pattern P_HOEA = Pattern.compile("hoea");

    // Confusable medical affix / opposite pairs blocked from fuzzy cross-matching
    private static final List<String[]> OPPOSITE_PREFIX_PAIRS = List.of(
            new String[]{"hypo", "hyper"},
            new String[]{"brady", "tachy"},
            new String[]{"abduct", "adduct"}
    );
    private static final List<String[]> OPPOSITE_TERM_PAIRS = List.of(
            new String[]{"dysphagia", "dysphasia"},
            new String[]{"aphasia", "aphagia"},
            new String[]{"perineal", "peroneal"},
            new String[]{"ileum", "ilium"},
            new String[]{"kalemia", "calcemia"},
            new String[]{"prostate", "prostrate"},
            new String[]{"stomy", "tomy"}
    );

    private final List<ConceptRecord> concepts = new ArrayList<>(200_000);
    private final Map<String, ConceptRecord> conceptsById = new HashMap<>(250_000);
    private final Map<String, String> conceptIdByLowerTerm = new HashMap<>(250_000);
    private final Map<String, ConceptSeed> seedById = new HashMap<>();
    private final Map<String, List<String>> frequentIdsBySection = new HashMap<>();
    private final Map<String, List<String>> frequentIdsByHistoryCategory = new HashMap<>();
    private final Map<String, List<String>> pertinentNegativeIdsBySection = new HashMap<>();
    private final Map<String, List<SlotCodeSeed>> slotSnomedCodesByValue = new HashMap<>();
    private final List<CompoundMacroSeed> compoundMacros = new ArrayList<>();
    private final Map<String, OeEntrySeed> oeGuidedEntryByConceptId = new LinkedHashMap<>();
    private final Map<String, OeEntrySeed> oeEntryByLowerTerm = new HashMap<>();
    private OeGuidedSlotsSeed fallbackOeGuidedSlots;
    private int oeVerifiedCount = 0;
    private final ConcurrentHashMap<String, Double> usageBoosts = new ConcurrentHashMap<>();

    private final Analyzer standardAnalyzer = createStandardAnalyzer();
    private final Analyzer edgeNGramAnalyzer = createEdgeNGramAnalyzer();
    private final Analyzer phoneticFoldedAnalyzer = createPhoneticAnalyzer(false);
    private final Analyzer phoneticEdgeAnalyzer = createPhoneticAnalyzer(true);
    private final Analyzer indexAnalyzer = createIndexAnalyzer();

    private Path tempIndexDir;
    private MMapDirectory directory;
    private IndexWriter indexWriter;
    private SearcherManager searcherManager;
    private volatile boolean initialized = false;
    private long loadMs;
    private long indexMs;

    @PostConstruct
    public synchronized void initialize() throws IOException {
        if (initialized) {
            return;
        }
        SeedCatalog seedCatalog = BdOpdSeedLoader.load();
        for (ConceptSeed cs : seedCatalog.concepts()) {
            seedById.put(cs.conceptId(), cs);
        }
        if (seedCatalog.sections() != null) {
            for (Map.Entry<String, SectionSeed> e : seedCatalog.sections().entrySet()) {
                frequentIdsBySection.put(e.getKey(), e.getValue().safeFrequentIds());
                pertinentNegativeIdsBySection.put(e.getKey(), e.getValue().safePertinentNegativeIds());
            }
        }
        for (Map.Entry<String, HistoryCategorySeed> e : seedCatalog.safeHistoryCategories().entrySet()) {
            frequentIdsByHistoryCategory.put(e.getKey(), e.getValue().safeFrequentIds());
        }
        compoundMacros.addAll(seedCatalog.safeCompoundMacros());
        for (Map.Entry<String, List<SlotCodeSeed>> e : seedCatalog.safeSlotSnomedCodes().entrySet()) {
            slotSnomedCodesByValue.put(e.getKey().toLowerCase(Locale.ROOT), e.getValue());
        }

        OeVerifiedPack oePack = OeVerifiedPackLoader.load();
        fallbackOeGuidedSlots = oePack.fallbackGuidedSlots();
        registerOeSlotCodes(fallbackOeGuidedSlots);
        for (OeEntrySeed entry : oePack.safeEntries()) {
            oeEntryByLowerTerm.putIfAbsent(entry.term().toLowerCase(Locale.ROOT), entry);
            if (entry.guidedSlots() != null) {
                oeGuidedEntryByConceptId.putIfAbsent(entry.primarySctid(), entry);
                registerOeSlotCodes(entry.guidedSlots());
            }
        }

        Path tsvPath = BdOpdSeedLoader.resolveSeedFile("snomed_gps_baseline.tsv");
        long startNs = System.nanoTime();
        loadConcepts(tsvPath);
        appendOeVerifiedConcepts(oePack);
        loadMs = (System.nanoTime() - startNs) / 1_000_000L;

        long idxStartNs = System.nanoTime();
        buildIndex();
        indexMs = (System.nanoTime() - idxStartNs) / 1_000_000L;
        initialized = true;
        log.info("Loaded {} active clinical SNOMED CT concepts ({} EDA BD OPD seed, {} verified O/E signs, {} macros) in {} ms | Indexed into Lucene 10.6 MMapDirectory + SearcherManager in {} ms",
                concepts.size(), seedById.size(), oeVerifiedCount, compoundMacros.size(), loadMs, indexMs);
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onApplicationReady() {
        warmup();
    }

    public void warmup() {
        long t0 = System.nanoTime();
        record WarmQuery(String q, UiContext ctx) {}
        List<WarmQuery> warmups = List.of(
                new WarmQuery("fever", UiContext.CHIEF_COMPLAINT),
                new WarmQuery("loose motion", UiContext.CHIEF_COMPLAINT),
                new WarmQuery("acidity", UiContext.CHIEF_COMPLAINT),
                new WarmQuery("H/O RTA", UiContext.MEDICAL_HISTORY),
                new WarmQuery("HTN + DM", UiContext.MEDICAL_HISTORY),
                new WarmQuery("pallor", UiContext.ON_EXAMINATION),
                new WarmQuery("CBC", UiContext.INVESTIGATION),
                new WarmQuery("faryng", UiContext.DIAGNOSIS),
                new WarmQuery("nemonia", UiContext.DIAGNOSIS),
                new WarmQuery("fevr", UiContext.CHIEF_COMPLAINT)
        );
        try {
            for (WarmQuery w : warmups) {
                search(w.q(), w.ctx(), HistoryCategory.ALL, SearchMode.PLAIN, null, null, null, null, null, null, List.of(), List.of());
            }
            long elapsedMs = (System.nanoTime() - t0) / 1_000_000L;
            log.info("Lucene + L2 warmup completed ({} queries across all 5 eRx sections incl. fuzzy) in {} ms",
                    warmups.size(), elapsedMs);
        } catch (IOException ex) {
            log.warn("Warmup encountered an error", ex);
        }
    }

    public int getConceptCount() {
        return concepts.size();
    }

    public long getLoadMs() {
        return loadMs;
    }

    public long getIndexMs() {
        return indexMs;
    }

    public void resetUsageBoosts() {
        usageBoosts.clear();
    }

    public SearchResponse search(String rawQuery, UiContext context) throws IOException {
        return search(rawQuery, context, HistoryCategory.ALL, SearchMode.PLAIN, null, null, null, null, null, null, List.of(), List.of());
    }

    public SearchResponse search(
            String rawQuery,
            UiContext context,
            SearchMode mode,
            String site,
            String cause,
            String laterality,
            String severity,
            String duration,
            String rootConceptId,
            List<String> activeConcepts,
            List<String> ccConcepts
    ) throws IOException {
        return search(rawQuery, context, HistoryCategory.ALL, mode, site, cause, laterality, severity, duration, rootConceptId, activeConcepts, ccConcepts);
    }

    public SearchResponse search(
            String rawQuery,
            UiContext context,
            HistoryCategory historyCategory,
            SearchMode mode,
            String site,
            String cause,
            String laterality,
            String severity,
            String duration,
            String rootConceptId,
            List<String> activeConcepts,
            List<String> ccConcepts
    ) throws IOException {
        return search(
                rawQuery, context, historyCategory, OeSystem.ALL, mode,
                site, cause, laterality, severity, duration,
                rootConceptId, activeConcepts, ccConcepts
        );
    }

    public SearchResponse search(
            String rawQuery,
            UiContext context,
            HistoryCategory historyCategory,
            OeSystem oeSystem,
            SearchMode mode,
            String site,
            String cause,
            String laterality,
            String severity,
            String duration,
            String rootConceptId,
            List<String> activeConcepts,
            List<String> ccConcepts
    ) throws IOException {
        long totalStartNs = System.nanoTime();
        String safeQuery = rawQuery == null ? "" : rawQuery.trim();
        UiContext safeContext = context == null ? UiContext.CHIEF_COMPLAINT : context;
        HistoryCategory safeHistoryCat = historyCategory == null ? HistoryCategory.ALL : historyCategory;
        OeSystem safeOeSystem = oeSystem == null ? OeSystem.ALL : oeSystem;
        SearchMode safeMode = mode == null ? SearchMode.PLAIN : mode;
        List<String> safeActive = activeConcepts == null ? List.of() : activeConcepts;
        List<String> safeCc = ccConcepts == null ? List.of() : ccConcepts;
        String activeFhirResource = resolveFhirResource(safeContext, safeHistoryCat);

        List<String> freqIds = (safeContext == UiContext.MEDICAL_HISTORY && safeHistoryCat != HistoryCategory.ALL)
                ? frequentIdsByHistoryCategory.getOrDefault(safeHistoryCat.name(), List.of())
                : frequentIdsBySection.getOrDefault(safeContext.name(), List.of());
        List<QuickChip> frequentChips = buildSectionChips(freqIds, safeContext, safeHistoryCat);
        List<QuickChip> pertinentNegChips = buildPertinentNegativeChips(safeContext, safeHistoryCat);
        List<CompoundMacroDto> sectionMacros = (safeContext == UiContext.MEDICAL_HISTORY
                && safeHistoryCat != HistoryCategory.ALL
                && safeHistoryCat != HistoryCategory.CHRONIC)
                ? List.of()
                : buildSectionMacros(safeContext);

        if (safeQuery.isEmpty()) {
            List<QuickChip> nextChips = resolveCoOccurrenceChips(safeActive);
            List<QuickChip> crossChips = resolveCrossSectionChips(safeContext, safeCc, safeActive);
            GuidedTemplateDto guided = (safeMode == SearchMode.GUIDED)
                    ? resolveGuidedTemplate(safeContext, rootConceptId, "", site, cause, laterality, severity, duration)
                    : null;
            double serverMs = (System.nanoTime() - totalStartNs) / 1_000_000.0;
            return new SearchResponse(
                    "",
                    safeContext,
                    safeHistoryCat,
                    safeOeSystem,
                    activeFhirResource,
                    safeMode,
                    round2(serverMs),
                    0.0,
                    0.0,
                    0L,
                    0,
                    false,
                    List.of(),
                    guided,
                    nextChips,
                    crossChips,
                    frequentChips,
                    pertinentNegChips,
                    sectionMacros
            );
        }

        long t0 = System.nanoTime();

        String normShorthand = normalizeShorthand(safeQuery);
        String collapsedShorthand = collapseSlashes(normShorthand);
        List<String> queryTokens = analyzeTokens(standardAnalyzer, F_PREF_STD, safeQuery);
        List<String> phoneticTokens = analyzeTokens(phoneticFoldedAnalyzer, F_PHONETIC_FOLDED, safeQuery);

        Query contextFilter = buildContextFilter(safeContext, safeHistoryCat, safeOeSystem);

        Map<Integer, Float> candidateScores = new LinkedHashMap<>();
        Map<Integer, Boolean> fuzzyOnlyFlags = new HashMap<>();
        long totalL1Hits;
        boolean usedFuzzy = false;
        String rawLower = safeQuery.toLowerCase(Locale.ROOT);

        IndexSearcher searcher = searcherManager.acquire();
        try {
            // --- Stage L1: Primary Lucene Retrieval ---
            Query primaryQuery = buildPrimaryQuery(safeQuery, normShorthand, collapsedShorthand, queryTokens, phoneticTokens, contextFilter);
            TopDocs primaryDocs = searcher.search(primaryQuery, L1_TOP_K);

            var storedFields = searcher.storedFields();
            for (ScoreDoc sd : primaryDocs.scoreDocs) {
                int idx = storedFields.document(sd.doc).getField(F_IDX).numericValue().intValue();
                candidateScores.put(idx, sd.score);
                fuzzyOnlyFlags.put(idx, false);
            }
            totalL1Hits = primaryDocs.totalHits.value();

            boolean hasExactPrimary = false;
            for (int idx : candidateScores.keySet()) {
                if (isExactMatch(concepts.get(idx), rawLower, normShorthand, collapsedShorthand)) {
                    hasExactPrimary = true;
                    break;
                }
            }

            // --- Stage L1: Gated Fuzzy Fallback (ONLY whole-word preferred_term_std, synonyms_std, phonetic_folded) ---
            if (!hasExactPrimary
                    && candidateScores.size() < 3
                    && !queryTokens.isEmpty()
                    && queryTokens.size() <= FUZZY_MAX_QUERY_TOKENS) {
                Query fuzzyQuery = buildFuzzyFallbackQuery(queryTokens, phoneticTokens, contextFilter);
                if (fuzzyQuery != null) {
                    usedFuzzy = true;
                    TopDocs fuzzyDocs = searcher.search(fuzzyQuery, L1_TOP_K);
                    totalL1Hits += fuzzyDocs.totalHits.value();
                    for (ScoreDoc sd : fuzzyDocs.scoreDocs) {
                        int idx = storedFields.document(sd.doc).getField(F_IDX).numericValue().intValue();
                        if (!candidateScores.containsKey(idx)) {
                            ConceptRecord rec = concepts.get(idx);
                            if (!isConfusableFuzzyBlocked(queryTokens, rec)) {
                                candidateScores.put(idx, sd.score);
                                fuzzyOnlyFlags.put(idx, true);
                            }
                        }
                    }
                }
            }
        } finally {
            searcherManager.release(searcher);
        }

        long t1 = System.nanoTime();

        // --- Stage L2: Deterministic Java Re-Ranker ---
        List<MatchedConceptDto> ranked = new ArrayList<>(candidateScores.size() + 2);

        // Match compound macros (e.g., "HTN + DM", "DM+HTN", "Nausea + Vomiting")
        for (CompoundMacroSeed macro : compoundMacros) {
            String matchedTrigger = matchMacroTrigger(macro, normShorthand);
            if (matchedTrigger != null) {
                List<QuickChip> expanded = buildSectionChips(macro.safeExpandsTo(), safeContext, safeHistoryCat);
                if (expanded.size() >= 2) {
                    boolean exactTrigger = matchedTrigger.equalsIgnoreCase(normShorthand);
                    double macroScore = exactTrigger ? 650.0 : 420.0;
                    ranked.add(new MatchedConceptDto(
                            macro.macroId(),
                            macro.displayLabel(),
                            macro.displayLabel(),
                            "Compound macro -> " + expanded.stream().map(QuickChip::displayLabel).reduce((a, b) -> a + " + " + b).orElse(""),
                            "macro",
                            exactTrigger ? MatchTier.EXACT : MatchTier.PREFIX,
                            matchedTrigger,
                            false,
                            false,
                            false,
                            safeContext == UiContext.MEDICAL_HISTORY ? "CHRONIC" : null,
                            activeFhirResource,
                            null,
                            null,
                            null,
                            null,
                            activeFhirResource,
                            List.of(),
                            expanded,
                            0.0f,
                            macroScore,
                            0.0,
                            new ScoreBreakdown(exactTrigger ? 100.0 : 75.0, 1.6, 2.5, 1.0, 1.0, 15.0, 0.0, 0.0)
                    ));
                }
            }
        }

        for (Map.Entry<Integer, Float> entry : candidateScores.entrySet()) {
            ConceptRecord c = concepts.get(entry.getKey());
            float l1Score = entry.getValue();
            boolean fuzzyOnly = fuzzyOnlyFlags.getOrDefault(entry.getKey(), false);

            MatchClassification mc = classifyMatch(c, rawLower, normShorthand, collapsedShorthand, queryTokens, phoneticTokens, fuzzyOnly);
            double refsetPrior = (safeContext == UiContext.ON_EXAMINATION && c.oeVerified())
                    ? 2.2
                    : (c.bdOpdCore() ? 1.6 : 1.0);
            double sectionAffinity = (c.sections().contains(safeContext.name())
                    || (safeContext == UiContext.ON_EXAMINATION && c.oeVerified())) ? 1.25 : 1.0;
            double historyCatAffinity = (safeContext == UiContext.MEDICAL_HISTORY
                    && safeHistoryCat != HistoryCategory.ALL
                    && c.historyCategories().contains(safeHistoryCat.name())) ? 1.5 : 1.0;
            double oeSysAffinity = (safeContext == UiContext.ON_EXAMINATION
                    && safeOeSystem != OeSystem.ALL
                    && c.oeSystems().contains(safeOeSystem.name())) ? 1.35 : 1.0;
            double baseCtxMult = (safeContext == UiContext.ON_EXAMINATION && c.oeVerified())
                    ? 2.6
                    : contextMultiplier(safeContext, safeHistoryCat, c.semanticTag());
            double ctxMult = baseCtxMult * sectionAffinity * historyCatAffinity * oeSysAffinity;
            double conciseness = 1.0 / (1.0 + 0.05 * c.preferredTerm().length());
            double noiseFactor = labExamNoiseFactor(safeContext, c);
            double priorTerm = ALPHA_STATIC_PRIOR * c.normalizedStaticPrior();
            double usageBoost = usageBoosts.getOrDefault(c.conceptId(), 0.0);
            double usageBoostTerm = usageBoost * USAGE_BOOST_WEIGHT;

            double l2Score = (mc.mScore * refsetPrior * ctxMult * conciseness * noiseFactor) + priorTerm + usageBoostTerm;

            ScoreBreakdown breakdown = new ScoreBreakdown(
                    mc.mScore,
                    refsetPrior,
                    round2(ctxMult),
                    round3(conciseness),
                    noiseFactor,
                    round2(priorTerm),
                    round2(usageBoost),
                    round2(usageBoostTerm)
            );

            ConceptSeed seed = seedById.get(c.conceptId());
            boolean hasGuided = (safeContext == UiContext.ON_EXAMINATION)
                    || (seed != null && seed.guidedTemplate() != null);
            String inferredHistCat = inferHistoryCategory(c, safeContext, safeHistoryCat);
            String conceptFhir = (safeContext == UiContext.ON_EXAMINATION && c.fhirTarget() != null)
                    ? c.fhirTarget()
                    : resolveFhirResource(safeContext, inferredHistCat != null ? HistoryCategory.parseOrDefault(inferredHistCat) : safeHistoryCat);

            ranked.add(new MatchedConceptDto(
                    c.conceptId(),
                    c.preferredTerm(),
                    c.displayLabel(),
                    c.fsn(),
                    c.semanticTag(),
                    mc.tier,
                    mc.matchedSynonym,
                    mc.tier == MatchTier.FUZZY,
                    hasGuided,
                    c.pertinentNegative(),
                    inferredHistCat,
                    conceptFhir,
                    c.lateralitySctid(),
                    c.secondarySctid(),
                    c.secondaryRole(),
                    c.secondaryFsn(),
                    conceptFhir,
                    c.oeSystems(),
                    List.of(),
                    round3f(l1Score),
                    round2(l2Score),
                    round2(usageBoost),
                    breakdown
            ));
        }

        ranked.sort(Comparator
                .comparingDouble(MatchedConceptDto::l2Score).reversed()
                .thenComparing(Comparator.comparingDouble(MatchedConceptDto::l1Score).reversed())
                .thenComparingInt(h -> h.preferredTerm().length())
                .thenComparing(MatchedConceptDto::conceptId));

        List<MatchedConceptDto> deduped = new ArrayList<>(L2_TOP_K);
        Set<String> seenKeys = new HashSet<>();
        for (MatchedConceptDto dto : ranked) {
            String dedupKey = dto.conceptId()
                    + "|" + (dto.lateralitySctid() == null ? "" : dto.lateralitySctid())
                    + "|" + (dto.secondarySctid() == null ? "" : dto.secondarySctid());
            if (seenKeys.add(dedupKey)) {
                deduped.add(dto);
                if (deduped.size() >= L2_TOP_K) {
                    break;
                }
            }
        }
        List<MatchedConceptDto> top8 = deduped;

        GuidedTemplateDto guidedTemplate = null;
        if (safeMode == SearchMode.GUIDED) {
            String candidateRootId = normalizeOptional(rootConceptId);
            if (candidateRootId == null && !top8.isEmpty() && top8.getFirst().hasGuidedSlots()) {
                candidateRootId = top8.getFirst().conceptId();
            }
            guidedTemplate = resolveGuidedTemplate(safeContext, candidateRootId, safeQuery, site, cause, laterality, severity, duration);
        }

        long t2 = System.nanoTime();

        double l1Ms = (t1 - t0) / 1_000_000.0;
        double l2Ms = (t2 - t1) / 1_000_000.0;
        double serverMs = (t2 - totalStartNs) / 1_000_000.0;

        return new SearchResponse(
                safeQuery,
                safeContext,
                safeHistoryCat,
                safeOeSystem,
                activeFhirResource,
                safeMode,
                round2(serverMs),
                round2(l1Ms),
                round2(l2Ms),
                totalL1Hits,
                candidateScores.size(),
                usedFuzzy,
                top8,
                guidedTemplate,
                List.of(),
                List.of(),
                frequentChips,
                pertinentNegChips,
                sectionMacros
        );
    }

    public GuidedCatalogResponse getGuidedCatalog() {
        Map<String, GuidedTemplateDto> templates = new LinkedHashMap<>();
        for (ConceptSeed cs : seedById.values()) {
            if (cs.guidedTemplate() != null) {
                GuidedTemplateDto dto = resolveGuidedTemplate(UiContext.CHIEF_COMPLAINT, cs.conceptId(), "", null, null, null, null, null);
                if (dto != null) {
                    templates.put(cs.conceptId(), dto);
                }
            }
        }
        for (OeEntrySeed oe : oeGuidedEntryByConceptId.values()) {
            GuidedTemplateDto dto = buildOeGuidedTemplateDto(oe.primarySctid(), oe.term(), oe.fsn(), oe.guidedSlots(), null, null, null);
            if (dto != null) {
                templates.putIfAbsent(oe.primarySctid(), dto);
            }
        }
        Map<String, List<SlotCodeDto>> slotMap = new LinkedHashMap<>();
        for (Map.Entry<String, List<SlotCodeSeed>> entry : slotSnomedCodesByValue.entrySet()) {
            slotMap.put(
                    entry.getKey(),
                    entry.getValue().stream()
                            .map(sc -> new SlotCodeDto("Slot", sc.conceptId(), sc.label(), sc.fsn()))
                            .toList()
            );
        }
        return new GuidedCatalogResponse(templates, slotMap);
    }

    public CommittedEncounterItem commit(CommitRequest request) {
        UiContext context = UiContext.parseOrDefault(request.uiContext());
        int rank = request.selectedRank() != null ? request.selectedRank() : 0;
        boolean hasConceptId = request.conceptId() != null && !request.conceptId().isBlank();
        String cleanConceptId = hasConceptId ? request.conceptId().trim() : null;
        String cleanRootId = normalizeOptional(request.rootConceptId()) != null
                ? normalizeOptional(request.rootConceptId())
                : cleanConceptId;
        ConceptRecord rec = cleanConceptId != null ? conceptsById.get(cleanConceptId) : null;
        ConceptRecord rootRec = cleanRootId != null ? conceptsById.get(cleanRootId) : rec;

        double updatedBoost = 0.0;
        if (cleanConceptId != null) {
            double delta = 0.0;
            if (rank == 1) {
                delta = 0.2;
            } else if (rank >= 2 && rank <= 8) {
                delta = 1.0;
            }
            double finalDelta = delta;
            updatedBoost = usageBoosts.compute(cleanConceptId, (k, existing) -> {
                double base = existing == null ? 0.0 : existing;
                return Math.min(USAGE_BOOST_CAP, round2(base + finalDelta));
            });
        }

        String preferredTerm = rec != null
                ? rec.displayLabel()
                : (request.preferredTerm() != null && !request.preferredTerm().isBlank()
                ? request.preferredTerm().trim()
                : (request.freeText() != null ? request.freeText().trim() : ""));

        String rootLabel = rootRec != null ? rootRec.displayLabel() : preferredTerm;

        String freeText = request.freeText() != null && !request.freeText().isBlank()
                ? request.freeText().trim()
                : null;

        String cleanSite = normalizeOptional(request.site());
        String cleanCause = normalizeOptional(request.cause());
        String cleanLat = normalizeOptional(request.laterality());
        String cleanDur = normalizeOptional(request.duration());
        String cleanSev = normalizeOptional(request.severity());
        String cleanReaction = normalizeOptional(request.reaction());
        String cleanRelative = normalizeOptional(request.relative());
        String cleanYear = normalizeOptional(request.procedureYear());
        String cleanOeSystem = normalizeOptional(request.oeSystem());
        String cleanLatSctid = normalizeOptional(request.lateralitySctid());
        String cleanSecSctid = normalizeOptional(request.secondarySctid());
        String cleanSecRole = normalizeOptional(request.secondaryRole());
        String cleanSecFsn = normalizeOptional(request.secondaryFsn());
        String cleanFhirTarget = normalizeOptional(request.fhirTarget());

        if (context == UiContext.ON_EXAMINATION) {
            OeEntrySeed oeEntry = oeEntryByLowerTerm.get(preferredTerm.toLowerCase(Locale.ROOT));
            if (oeEntry == null && cleanConceptId != null) {
                oeEntry = oeGuidedEntryByConceptId.get(cleanConceptId);
            }
            if (oeEntry != null) {
                if (cleanOeSystem == null && !oeEntry.safeSystems().isEmpty()) {
                    cleanOeSystem = oeEntry.safeSystems().getFirst();
                }
                if (cleanLatSctid == null) cleanLatSctid = oeEntry.lateralitySctid();
                if (cleanSecSctid == null) cleanSecSctid = oeEntry.secondarySctid();
                if (cleanSecRole == null) cleanSecRole = oeEntry.secondaryRole();
                if (cleanSecFsn == null) cleanSecFsn = oeEntry.secondaryFsn();
                if (cleanFhirTarget == null) cleanFhirTarget = oeEntry.safeFhirTarget();
            }
            if (cleanOeSystem == null) {
                cleanOeSystem = "GENERAL";
            }
        }

        HistoryCategory requestedCat = HistoryCategory.parseOrDefault(request.historyCategory());
        String resolvedHistCat = context == UiContext.MEDICAL_HISTORY
                ? (requestedCat != HistoryCategory.ALL
                ? requestedCat.name()
                : (rec != null ? inferHistoryCategory(rec, context, HistoryCategory.ALL) : "CHRONIC"))
                : null;
        String fhirResource = (context == UiContext.ON_EXAMINATION && cleanFhirTarget != null)
                ? cleanFhirTarget
                : resolveFhirResource(
                        context,
                        resolvedHistCat != null ? HistoryCategory.parseOrDefault(resolvedHistCat) : HistoryCategory.ALL
                );

        List<SlotCodeDto> posCodes = hasConceptId
                ? buildPartOfSpeechCodes(
                        cleanRootId, rootLabel, rootRec != null ? rootRec.fsn() : null,
                        cleanLat, cleanSite, cleanCause, cleanSev, cleanDur,
                        cleanReaction, cleanRelative, cleanYear,
                        cleanLatSctid, cleanSecSctid, cleanSecRole, cleanSecFsn)
                : List.of();
        List<NextHopDto> nextHops = (context == UiContext.CHIEF_COMPLAINT && cleanRootId != null)
                ? buildNextHops(cleanRootId)
                : List.of();

        return new CommittedEncounterItem(
                UUID.randomUUID().toString(),
                cleanConceptId,
                cleanRootId,
                rootLabel,
                preferredTerm,
                freeText,
                !hasConceptId,
                rec != null ? rec.semanticTag() : null,
                rec != null ? rec.fsn() : null,
                context,
                resolvedHistCat,
                cleanOeSystem,
                cleanLatSctid,
                cleanSecSctid,
                cleanSecRole,
                cleanSecFsn,
                fhirResource,
                cleanSite,
                cleanCause,
                cleanLat,
                cleanDur,
                cleanSev,
                normalizeOptional(request.status()),
                cleanReaction,
                cleanRelative,
                cleanYear,
                posCodes,
                nextHops,
                rank,
                updatedBoost,
                Instant.now()
        );
    }

    private String matchMacroTrigger(CompoundMacroSeed macro, String normQuery) {
        if (normQuery.length() < 3) {
            return null;
        }
        String collapsedQ = normQuery.replace(" ", "");
        for (String trigger : macro.safeTriggers()) {
            String normTrig = normalizeShorthand(trigger);
            String collapsedTrig = normTrig.replace(" ", "");
            if (normTrig.equals(normQuery) || collapsedTrig.equals(collapsedQ)) {
                return trigger;
            }
            if (normQuery.contains("+") && (normTrig.startsWith(normQuery) || collapsedTrig.startsWith(collapsedQ))) {
                return trigger;
            }
        }
        return null;
    }

    private List<CompoundMacroDto> buildSectionMacros(UiContext context) {
        List<CompoundMacroDto> list = new ArrayList<>();
        for (CompoundMacroSeed macro : compoundMacros) {
            if (macro.safeSections().contains(context.name())) {
                List<QuickChip> expanded = buildSectionChips(macro.safeExpandsTo(), context, HistoryCategory.CHRONIC);
                if (expanded.size() >= 2) {
                    list.add(new CompoundMacroDto(macro.macroId(), macro.displayLabel(), expanded));
                }
            }
        }
        return list;
    }

    private List<QuickChip> buildPertinentNegativeChips(UiContext context, HistoryCategory historyCategory) {
        List<QuickChip> chips = new ArrayList<>(buildSectionChips(
                pertinentNegativeIdsBySection.getOrDefault(context.name(), List.of()),
                context,
                historyCategory
        ));
        if (context == UiContext.ON_EXAMINATION) {
            boolean hasPlantar = chips.stream().anyMatch(c -> "366565002".equals(c.conceptId()));
            if (!hasPlantar) {
                ConceptRecord plantar = conceptsById.get("366565002");
                if (plantar != null) {
                    chips.add(new QuickChip(
                            plantar.conceptId(),
                            plantar.preferredTerm(),
                            "Plantar: Flexor B/L",
                            plantar.semanticTag(),
                            plantar.fsn(),
                            false,
                            true,
                            null,
                            "Observation",
                            null,
                            null
                    ));
                }
            }
        }
        return chips;
    }

    private List<QuickChip> buildSectionChips(List<String> ids, UiContext context, HistoryCategory historyCategory) {
        List<QuickChip> chips = new ArrayList<>(ids.size());
        for (String id : ids) {
            ConceptRecord rec = conceptsById.get(id);
            if (rec != null) {
                ConceptSeed seed = seedById.get(id);
                String inferredCat = inferHistoryCategory(rec, context, historyCategory);
                String fhir = resolveFhirResource(context, inferredCat != null ? HistoryCategory.parseOrDefault(inferredCat) : historyCategory);
                chips.add(new QuickChip(
                        rec.conceptId(),
                        rec.preferredTerm(),
                        rec.displayLabel(),
                        rec.semanticTag(),
                        rec.fsn(),
                        seed != null && seed.guidedTemplate() != null,
                        rec.pertinentNegative(),
                        inferredCat,
                        fhir,
                        null,
                        null
                ));
            }
        }
        return chips;
    }

    private String resolveFhirResource(UiContext context, HistoryCategory historyCategory) {
        return switch (context) {
            case CHIEF_COMPLAINT, DIAGNOSIS -> "Condition";
            case ON_EXAMINATION -> "Observation";
            case INVESTIGATION -> "ServiceRequest";
            case MEDICAL_HISTORY -> (historyCategory == null ? HistoryCategory.ALL : historyCategory).fhirResource();
        };
    }

    private String inferHistoryCategory(ConceptRecord rec, UiContext context, HistoryCategory requested) {
        if (context != UiContext.MEDICAL_HISTORY) {
            return null;
        }
        if (requested != null && requested != HistoryCategory.ALL) {
            return requested.name();
        }
        if (rec.historyCategories() != null && !rec.historyCategories().isEmpty()) {
            return rec.historyCategories().getFirst();
        }
        return switch (rec.semanticTag()) {
            case "substance", "medicinal product" -> "ALLERGY";
            case "procedure" -> "SURGICAL";
            case "finding" -> "SOCIAL";
            default -> "CHRONIC";
        };
    }

    private List<QuickChip> resolveCrossSectionChips(UiContext targetSection, List<String> ccConcepts, List<String> activeInTarget) {
        if (ccConcepts.isEmpty() || targetSection == UiContext.CHIEF_COMPLAINT) {
            return List.of();
        }
        Set<String> alreadyInTarget = new HashSet<>();
        for (String tok : activeInTarget) {
            String id = resolveConceptId(tok);
            if (id != null) alreadyInTarget.add(id);
        }

        Map<String, QuickChip> dedup = new LinkedHashMap<>();
        for (String ccTok : ccConcepts) {
            String ccId = resolveConceptId(ccTok);
            if (ccId == null) continue;
            ConceptSeed seed = seedById.get(ccId);
            if (seed == null) continue;
            List<String> suggestedIds = seed.safeCrossSectionSuggests().getOrDefault(targetSection.name(), List.of());
            for (String targetId : suggestedIds) {
                if (alreadyInTarget.contains(targetId) || dedup.containsKey(targetId)) {
                    continue;
                }
                ConceptRecord rec = conceptsById.get(targetId);
                if (rec != null) {
                    ConceptSeed targetSeed = seedById.get(targetId);
                    dedup.put(targetId, new QuickChip(
                            rec.conceptId(),
                            rec.preferredTerm(),
                            rec.displayLabel(),
                            rec.semanticTag(),
                            rec.fsn(),
                            targetSeed != null && targetSeed.guidedTemplate() != null,
                            rec.pertinentNegative(),
                            null,
                            resolveFhirResource(targetSection, HistoryCategory.ALL),
                            ccId,
                            seed.displayLabel()
                    ));
                }
            }
        }
        return new ArrayList<>(dedup.values());
    }

    private List<SlotCodeDto> buildPartOfSpeechCodes(
            String rootId,
            String rootLabel,
            String rootFsn,
            String laterality,
            String site,
            String cause,
            String severity,
            String duration,
            String reaction,
            String relative,
            String procedureYear,
            String oeLateralitySctid,
            String oeSecondarySctid,
            String oeSecondaryRole,
            String oeSecondaryFsn
    ) {
        List<SlotCodeDto> list = new ArrayList<>();
        if (rootId != null) {
            list.add(new SlotCodeDto("Root", rootId, rootLabel, rootFsn));
        }
        appendSlotCodes(list, "Laterality", laterality);
        if (oeLateralitySctid != null && !oeLateralitySctid.isBlank()) {
            boolean alreadyHasLat = list.stream().anyMatch(sc -> oeLateralitySctid.equals(sc.conceptId()));
            if (!alreadyHasLat) {
                list.add(new SlotCodeDto("Laterality", oeLateralitySctid, lateralityLabelFor(oeLateralitySctid), lateralityFsnFor(oeLateralitySctid)));
            }
        }
        if (oeSecondarySctid != null && !oeSecondarySctid.isBlank()) {
            String secRoleLabel = switch (oeSecondaryRole == null ? "" : oeSecondaryRole) {
                case "finding_site" -> "Finding site";
                case "qualifier" -> "Qualifier";
                case "co_code" -> "Co-code";
                default -> "Secondary";
            };
            String secDisplay = oeSecondaryFsn != null
                    ? stripSemanticTag(oeSecondaryFsn)
                    : oeSecondarySctid;
            list.add(new SlotCodeDto(secRoleLabel, oeSecondarySctid, secDisplay, oeSecondaryFsn));
        }
        appendSlotCodes(list, "Site", site);
        appendSlotCodes(list, "Cause/Course", cause);
        appendSlotCodes(list, "Reaction", reaction);
        appendSlotCodes(list, "Relative", relative);
        appendSlotCodes(list, "Severity", severity);
        if (duration != null && !duration.isBlank()) {
            list.add(new SlotCodeDto("Onset (FHIR)", "onsetString", formatDurationLabel(duration), "FHIR R4 Condition.onsetString"));
        }
        if (procedureYear != null && !procedureYear.isBlank()) {
            list.add(new SlotCodeDto("Performed (FHIR)", "performedString", procedureYear, "FHIR R4 Procedure.performedString"));
        }
        return list;
    }

    private String lateralityLabelFor(String sctid) {
        return switch (sctid) {
            case "7771000" -> "Left";
            case "24028007" -> "Right";
            case "51440002" -> "Bilateral";
            default -> sctid;
        };
    }

    private String lateralityFsnFor(String sctid) {
        return switch (sctid) {
            case "7771000" -> "Left (qualifier value)";
            case "24028007" -> "Right (qualifier value)";
            case "51440002" -> "Right and left (qualifier value)";
            default -> null;
        };
    }

    private String stripSemanticTag(String fsn) {
        int open = fsn.lastIndexOf('(');
        if (open > 0) {
            return fsn.substring(0, open).trim();
        }
        return fsn;
    }

    private static final Set<String> LATERALITY_SCTIDS = Set.of("7771000", "24028007", "51440002");

    private void appendSlotCodes(List<SlotCodeDto> list, String role, String value) {
        if (value == null || value.isBlank()) {
            return;
        }
        List<SlotCodeSeed> mapped = slotSnomedCodesByValue.get(value.trim().toLowerCase(Locale.ROOT));
        if (mapped != null) {
            for (SlotCodeSeed sc : mapped) {
                String resolvedRole = LATERALITY_SCTIDS.contains(sc.conceptId()) ? "Laterality" : role;
                list.add(new SlotCodeDto(resolvedRole, sc.conceptId(), sc.label(), sc.fsn()));
            }
        }
    }

    private String formatDurationLabel(String code) {
        return switch (code) {
            case "2h" -> "2 hours";
            case "1d" -> "1 day";
            case "3d" -> "3 days";
            case "5d" -> "5 days";
            case "1w" -> "1 week";
            case "1m" -> "1 month";
            case "6m" -> "6 months";
            case "1y" -> "1 year";
            default -> code;
        };
    }

    private List<NextHopDto> buildNextHops(String rootId) {
        ConceptSeed seed = seedById.get(rootId);
        if (seed == null || seed.safeCrossSectionSuggests().isEmpty()) {
            return List.of();
        }
        List<NextHopDto> hops = new ArrayList<>();
        for (String targetId : seed.safeCrossSectionSuggests().getOrDefault("DIAGNOSIS", List.of())) {
            ConceptRecord rec = conceptsById.get(targetId);
            if (rec != null) {
                hops.add(new NextHopDto("DIAGNOSIS", "Dx?", rec.conceptId(), rec.displayLabel(), rec.fsn()));
            }
        }
        for (String targetId : seed.safeCrossSectionSuggests().getOrDefault("INVESTIGATION", List.of())) {
            ConceptRecord rec = conceptsById.get(targetId);
            if (rec != null) {
                hops.add(new NextHopDto("INVESTIGATION", "Inv?", rec.conceptId(), rec.displayLabel(), rec.fsn()));
            }
        }
        return hops;
    }

    private GuidedTemplateDto resolveGuidedTemplate(
            UiContext context,
            String rootConceptId,
            String safeQuery,
            String site,
            String cause,
            String laterality,
            String severity,
            String duration
    ) {
        String resolvedRootId = normalizeOptional(rootConceptId);
        if (context == UiContext.ON_EXAMINATION) {
            OeEntrySeed oeEntry = null;
            if (resolvedRootId != null) {
                oeEntry = oeGuidedEntryByConceptId.get(resolvedRootId);
            }
            if (oeEntry == null && !safeQuery.isEmpty()) {
                OeEntrySeed byTerm = oeEntryByLowerTerm.get(safeQuery.toLowerCase(Locale.ROOT));
                if (byTerm != null && byTerm.guidedSlots() != null) {
                    oeEntry = byTerm;
                }
            }
            if (oeEntry != null && oeEntry.guidedSlots() != null) {
                return buildOeGuidedTemplateDto(
                        oeEntry.primarySctid(),
                        oeEntry.term(),
                        oeEntry.fsn(),
                        oeEntry.guidedSlots(),
                        normalizeOptional(site),
                        normalizeOptional(cause),
                        normalizeOptional(laterality)
                );
            }
            if (resolvedRootId != null && fallbackOeGuidedSlots != null) {
                ConceptRecord rec = conceptsById.get(resolvedRootId);
                String label = rec != null ? rec.displayLabel() : safeQuery;
                String fsn = rec != null ? rec.fsn() : null;
                return buildOeGuidedTemplateDto(
                        resolvedRootId,
                        label,
                        fsn,
                        fallbackOeGuidedSlots,
                        normalizeOptional(site),
                        normalizeOptional(cause),
                        normalizeOptional(laterality)
                );
            }
            return null;
        }

        if (resolvedRootId == null && !safeQuery.isEmpty()) {
            String qLower = safeQuery.toLowerCase(Locale.ROOT);
            for (ConceptSeed cs : seedById.values()) {
                if (cs.guidedTemplate() == null) continue;
                if (cs.conceptId().equals(qLower)
                        || cs.displayLabel().toLowerCase(Locale.ROOT).equals(qLower)
                        || cs.safeSynonyms().stream().anyMatch(s -> s.toLowerCase(Locale.ROOT).equals(qLower))) {
                    resolvedRootId = cs.conceptId();
                    break;
                }
            }
        }
        if (resolvedRootId == null) {
            return null;
        }
        ConceptSeed rootSeed = seedById.get(resolvedRootId);
        if (rootSeed == null || rootSeed.guidedTemplate() == null) {
            return null;
        }

        GuidedTemplateSeed tpl = rootSeed.guidedTemplate();
        String cleanSite = normalizeOptional(site);
        String cleanCause = normalizeOptional(cause);
        String cleanLat = normalizeOptional(laterality);
        String cleanSev = normalizeOptional(severity);
        String cleanDur = normalizeOptional(duration);

        List<GuidedPromotionRuleDto> promoRules = new ArrayList<>();
        for (GuidedPromotion p : tpl.safePromotions()) {
            ConceptRecord paired = conceptsById.get(p.pairedConceptId());
            if (paired != null) {
                promoRules.add(new GuidedPromotionRuleDto(
                        p.site(),
                        p.cause(),
                        paired.conceptId(),
                        paired.displayLabel(),
                        paired.fsn()
                ));
            }
        }

        MatchedConceptDto promoted = null;
        if (!tpl.safePromotions().isEmpty()) {
            String matchedPairedId = null;
            for (GuidedPromotion p : tpl.safePromotions()) {
                boolean siteMatches = p.site() != null && cleanSite != null && p.site().equalsIgnoreCase(cleanSite);
                boolean causeMatches = p.cause() != null && cleanCause != null && p.cause().equalsIgnoreCase(cleanCause);
                if (p.site() != null && p.cause() != null && siteMatches && causeMatches) {
                    matchedPairedId = p.pairedConceptId();
                    break;
                }
            }
            if (matchedPairedId == null) {
                for (GuidedPromotion p : tpl.safePromotions()) {
                    if (p.site() != null && p.cause() == null && cleanSite != null && p.site().equalsIgnoreCase(cleanSite)) {
                        matchedPairedId = p.pairedConceptId();
                        break;
                    }
                    if (p.site() == null && p.cause() != null && cleanCause != null && p.cause().equalsIgnoreCase(cleanCause)) {
                        matchedPairedId = p.pairedConceptId();
                        break;
                    }
                }
            }
            if (matchedPairedId != null) {
                ConceptRecord rec = conceptsById.get(matchedPairedId);
                if (rec != null) {
                    promoted = new MatchedConceptDto(
                            rec.conceptId(),
                            rec.preferredTerm(),
                            rec.displayLabel(),
                            rec.fsn(),
                            rec.semanticTag(),
                            MatchTier.EXACT,
                            null,
                            false,
                            false,
                            rec.pertinentNegative(),
                            null,
                            "Condition",
                            null,
                            null,
                            null,
                            null,
                            "Condition",
                            List.of(),
                            List.of(),
                            0.0f,
                            0.0,
                            usageBoosts.getOrDefault(rec.conceptId(), 0.0),
                            null
                    );
                }
            }
        }

        List<SlotCodeDto> posCodes = buildPartOfSpeechCodes(
                rootSeed.conceptId(),
                rootSeed.displayLabel(),
                rootSeed.fsn(),
                cleanLat,
                cleanSite,
                cleanCause,
                cleanSev,
                cleanDur,
                null,
                null,
                null,
                null,
                null,
                null,
                null
        );

        String moreLabel = tpl.moreAttributes() != null ? tpl.moreAttributes().label() : "Severity";
        List<String> moreOptions = tpl.moreAttributes() != null
                ? tpl.moreAttributes().safeOptions()
                : List.of("mild", "moderate", "severe");

        return new GuidedTemplateDto(
                rootSeed.conceptId(),
                rootSeed.displayLabel(),
                rootSeed.fsn(),
                tpl.siteLabel() != null ? tpl.siteLabel() : "Site",
                tpl.sitePrep() != null ? tpl.sitePrep() : "",
                tpl.safeFindingSite(),
                cleanSite,
                tpl.causeLabel() != null ? tpl.causeLabel() : "Cause",
                tpl.causePrep() != null ? tpl.causePrep() : "",
                tpl.safePossibleCauses(),
                cleanCause,
                tpl.builtInLaterality(),
                tpl.safeLaterality(),
                tpl.safeDuration(),
                moreLabel,
                moreOptions,
                promoRules,
                buildNextHops(rootSeed.conceptId()),
                promoted,
                posCodes
        );
    }

    private GuidedTemplateDto buildOeGuidedTemplateDto(
            String rootId,
            String rootLabel,
            String rootFsn,
            OeGuidedSlotsSeed slots,
            String cleanSite,
            String cleanCause,
            String cleanLat
    ) {
        if (slots == null) {
            return null;
        }
        List<String> primaryOpts = slots.safeOptions().stream().map(OeSlotOptionSeed::label).toList();
        List<String> secondaryOpts = slots.safeSecondaryOptions().stream().map(OeSlotOptionSeed::label).toList();
        List<String> latOpts = slots.safeLaterality();

        OeEntrySeed oeEntry = oeGuidedEntryByConceptId.get(rootId);
        List<SlotCodeDto> posCodes = buildPartOfSpeechCodes(
                rootId,
                rootLabel,
                rootFsn,
                cleanLat,
                cleanSite,
                cleanCause,
                null,
                null,
                null,
                null,
                null,
                oeEntry != null ? oeEntry.lateralitySctid() : null,
                oeEntry != null ? oeEntry.secondarySctid() : null,
                oeEntry != null ? oeEntry.secondaryRole() : null,
                oeEntry != null ? oeEntry.secondaryFsn() : null
        );

        return new GuidedTemplateDto(
                rootId,
                rootLabel,
                rootFsn,
                slots.primaryLabel() != null ? slots.primaryLabel() : "Finding",
                "—",
                primaryOpts,
                cleanSite,
                slots.secondaryLabel() != null ? slots.secondaryLabel() : "",
                slots.secondaryLabel() != null ? "· " + slots.secondaryLabel() + ":" : "",
                secondaryOpts,
                cleanCause,
                latOpts.isEmpty(),
                latOpts,
                List.of(),
                "",
                List.of(),
                List.of(),
                List.of(),
                null,
                posCodes
        );
    }

    private void registerOeSlotCodes(OeGuidedSlotsSeed slots) {
        if (slots == null) {
            return;
        }
        for (OeSlotOptionSeed opt : slots.safeOptions()) {
            slotSnomedCodesByValue.putIfAbsent(
                    opt.label().toLowerCase(Locale.ROOT),
                    List.of(new SlotCodeSeed(opt.sctid(), opt.label(), opt.fsn()))
            );
        }
        for (OeSlotOptionSeed opt : slots.safeSecondaryOptions()) {
            slotSnomedCodesByValue.putIfAbsent(
                    opt.label().toLowerCase(Locale.ROOT),
                    List.of(new SlotCodeSeed(opt.sctid(), opt.label(), opt.fsn()))
            );
        }
    }

    private List<QuickChip> resolveCoOccurrenceChips(List<String> activeConcepts) {
        if (activeConcepts.isEmpty()) {
            return List.of();
        }
        Set<String> activeIds = new HashSet<>();
        List<String> orderedActiveIds = new ArrayList<>();
        for (String token : activeConcepts) {
            String resolvedId = resolveConceptId(token);
            if (resolvedId != null && activeIds.add(resolvedId)) {
                orderedActiveIds.add(resolvedId);
            }
        }
        if (orderedActiveIds.isEmpty()) {
            return List.of();
        }

        for (String sourceId : orderedActiveIds) {
            ConceptSeed sourceSeed = seedById.get(sourceId);
            if (sourceSeed == null || sourceSeed.safeCoOccursWith().isEmpty()) {
                continue;
            }
            List<QuickChip> chips = new ArrayList<>();
            for (String targetId : sourceSeed.safeCoOccursWith()) {
                if (activeIds.contains(targetId)) {
                    continue;
                }
                ConceptRecord targetRec = conceptsById.get(targetId);
                if (targetRec != null) {
                    ConceptSeed targetSeed = seedById.get(targetId);
                    chips.add(new QuickChip(
                            targetRec.conceptId(),
                            targetRec.preferredTerm(),
                            targetRec.displayLabel(),
                            targetRec.semanticTag(),
                            targetRec.fsn(),
                            targetSeed != null && targetSeed.guidedTemplate() != null,
                            targetRec.pertinentNegative(),
                            null,
                            "Condition",
                            sourceId,
                            sourceSeed.displayLabel()
                    ));
                }
            }
            if (!chips.isEmpty()) {
                return chips;
            }
        }
        return List.of();
    }

    private String resolveConceptId(String token) {
        if (token == null || token.isBlank()) {
            return null;
        }
        String trimmed = token.trim();
        if (conceptsById.containsKey(trimmed)) {
            return trimmed;
        }
        return conceptIdByLowerTerm.get(trimmed.toLowerCase(Locale.ROOT));
    }

    private void loadConcepts(Path tsvPath) throws IOException {
        int idx = 0;
        try (BufferedReader br = Files.newBufferedReader(tsvPath, StandardCharsets.UTF_8)) {
            String header = br.readLine();
            if (header == null) {
                return;
            }
            String line;
            while ((line = br.readLine()) != null) {
                int t1 = line.indexOf('\t');
                if (t1 < 0) continue;
                int t2 = line.indexOf('\t', t1 + 1);
                if (t2 < 0) continue;
                int t3 = line.indexOf('\t', t2 + 1);
                if (t3 < 0) continue;

                if (t2 - t1 != 2 || line.charAt(t1 + 1) != '1') {
                    continue;
                }

                String fsn = line.substring(t2 + 1, t3);
                String tag = extractSemanticTag(fsn);
                if (tag == null || !INDEXED_TAGS.contains(tag)) {
                    continue;
                }

                String conceptId = line.substring(0, t1);
                String prefTerm = line.substring(t3 + 1);

                ConceptSeed seed = seedById.get(conceptId);
                boolean isBdCore = seed != null;
                boolean pertinentNeg = seed != null && seed.isPertinentNegative();
                String displayLabel = (seed != null && seed.displayLabel() != null && !seed.displayLabel().isBlank())
                        ? seed.displayLabel()
                        : prefTerm;
                List<String> sections = seed != null ? seed.safeSections() : List.of();
                List<String> histCats = seed != null ? seed.safeHistoryCategories() : List.of();
                List<String> syns = seed != null ? seed.safeSynonyms() : List.of();
                List<String> shorthands = seed != null ? seed.safeShorthands() : List.of();

                double staticPrior = isBdCore
                        ? 1.0
                        : Math.max(0.02, 0.25 / (1.0 + 0.08 * prefTerm.length()));

                List<String> prefTokens = analyzeTokens(standardAnalyzer, F_PREF_STD, prefTerm);
                List<String> prefPhonetic = analyzeTokens(phoneticFoldedAnalyzer, F_PHONETIC_FOLDED, prefTerm);

                ConceptRecord rec = new ConceptRecord(
                        idx++,
                        conceptId,
                        prefTerm,
                        displayLabel,
                        fsn,
                        tag,
                        isBdCore,
                        pertinentNeg,
                        staticPrior,
                        sections,
                        histCats,
                        syns,
                        shorthands,
                        prefTokens,
                        prefPhonetic,
                        false,
                        List.of(),
                        null,
                        null,
                        null,
                        null,
                        null
                );
                concepts.add(rec);
                conceptsById.put(conceptId, rec);
                conceptIdByLowerTerm.putIfAbsent(prefTerm.toLowerCase(Locale.ROOT), conceptId);
                conceptIdByLowerTerm.putIfAbsent(displayLabel.toLowerCase(Locale.ROOT), conceptId);
            }
        }
    }

    private void appendOeVerifiedConcepts(OeVerifiedPack oePack) {
        int idx = concepts.size();
        for (OeEntrySeed entry : oePack.safeEntries()) {
            String cid = entry.primarySctid();
            String term = entry.term();
            String fsn = entry.fsn();
            String tag = entry.semanticTag();
            String prefTerm = stripSemanticTag(fsn);

            List<String> syns = new ArrayList<>();
            List<String> shorthands = new ArrayList<>();
            syns.add(term);
            shorthands.add(term);

            String lowerTerm = term.toLowerCase(Locale.ROOT);
            if (lowerTerm.equals("reflexes")) {
                syns.add("Deep Tendon Reflex");
                syns.add("Deep tendon reflexes");
                shorthands.add("DTR");
            } else if (lowerTerm.equals("anaemia")) {
                syns.add("Anemia");
            } else if (lowerTerm.equals("oedema")) {
                syns.add("Edema");
            } else if (lowerTerm.contains("(") && lowerTerm.endsWith(")")) {
                // Cranial Nerves like "I(Olfactory)" -> add "Olfactory", "CN I", "I Olfactory"
                int open = term.indexOf('(');
                String roman = term.substring(0, open).trim();
                String inner = term.substring(open + 1, term.length() - 1).trim();
                if (!roman.isEmpty() && !inner.isEmpty()) {
                    syns.add(inner);
                    syns.add(roman + " " + inner);
                    shorthands.add("CN " + roman);
                }
            }

            List<String> prefTokens = analyzeTokens(standardAnalyzer, F_PREF_STD, term);
            List<String> prefPhonetic = analyzeTokens(phoneticFoldedAnalyzer, F_PHONETIC_FOLDED, term);

            ConceptRecord rec = new ConceptRecord(
                    idx++,
                    cid,
                    prefTerm,
                    term,
                    fsn,
                    tag,
                    true,
                    false,
                    1.0,
                    List.of(UiContext.ON_EXAMINATION.name()),
                    List.of(),
                    syns,
                    shorthands,
                    prefTokens,
                    prefPhonetic,
                    true,
                    entry.safeSystems(),
                    entry.lateralitySctid(),
                    entry.secondarySctid(),
                    entry.secondaryRole(),
                    entry.secondaryFsn(),
                    entry.safeFhirTarget()
            );
            concepts.add(rec);
            conceptsById.putIfAbsent(cid, rec);
            oeVerifiedCount++;
        }
    }

    private void buildIndex() throws IOException {
        tempIndexDir = Files.createTempDirectory("snomed-lucene-");
        Runtime.getRuntime().addShutdownHook(new Thread(this::deleteTempDirQuietly));

        directory = new MMapDirectory(tempIndexDir);
        IndexWriterConfig config = new IndexWriterConfig(indexAnalyzer);
        config.setOpenMode(IndexWriterConfig.OpenMode.CREATE);
        config.setRAMBufferSizeMB(256.0);

        indexWriter = new IndexWriter(directory, config);
        for (ConceptRecord c : concepts) {
            Document doc = new Document();
            doc.add(new StoredField(F_IDX, c.idx()));
            doc.add(new StringField(F_CONCEPT_ID, c.conceptId(), Field.Store.NO));
            doc.add(new StringField(F_SEMANTIC_TAG, c.semanticTag(), Field.Store.NO));
            if (c.oeVerified()) {
                doc.add(new StringField(F_OE_ENTRY, "1", Field.Store.NO));
                for (String sys : c.oeSystems()) {
                    doc.add(new StringField(F_OE_SYSTEM, sys, Field.Store.NO));
                }
            }

            doc.add(new TextField(F_PREF_EDGE, c.preferredTerm(), Field.Store.NO));
            doc.add(new TextField(F_PREF_STD, c.preferredTerm(), Field.Store.NO));
            doc.add(new TextField(F_PHONETIC_EDGE, c.preferredTerm(), Field.Store.NO));
            doc.add(new TextField(F_PHONETIC_FOLDED, c.preferredTerm(), Field.Store.NO));

            if (!c.displayLabel().equalsIgnoreCase(c.preferredTerm())) {
                doc.add(new TextField(F_SYN_EDGE, c.displayLabel(), Field.Store.NO));
                doc.add(new TextField(F_SYN_STD, c.displayLabel(), Field.Store.NO));
                doc.add(new TextField(F_PHONETIC_EDGE, c.displayLabel(), Field.Store.NO));
                doc.add(new TextField(F_PHONETIC_FOLDED, c.displayLabel(), Field.Store.NO));
            }

            for (String syn : c.synonyms()) {
                doc.add(new TextField(F_SYN_EDGE, syn, Field.Store.NO));
                doc.add(new TextField(F_SYN_STD, syn, Field.Store.NO));
                doc.add(new TextField(F_PHONETIC_EDGE, syn, Field.Store.NO));
                doc.add(new TextField(F_PHONETIC_FOLDED, syn, Field.Store.NO));
            }

            for (String sh : c.shorthands()) {
                String norm = normalizeShorthand(sh);
                doc.add(new StringField(F_SHORTHAND, norm, Field.Store.NO));
                String collapsed = collapseSlashes(norm);
                if (!collapsed.equals(norm)) {
                    doc.add(new StringField(F_SHORTHAND, collapsed, Field.Store.NO));
                }
                doc.add(new TextField(F_SYN_EDGE, sh, Field.Store.NO));
                doc.add(new TextField(F_SYN_STD, sh, Field.Store.NO));
            }

            float featureWeight = (float) Math.max(0.01, c.normalizedStaticPrior() * (c.bdOpdCore() ? 5.0 : 1.0));
            doc.add(new FeatureField(F_PRIOR, PRIOR_FEATURE, featureWeight));

            indexWriter.addDocument(doc);
        }
        indexWriter.commit();
        searcherManager = new SearcherManager(indexWriter, new SearcherFactory());
    }

    /**
     * Strictly gates:
     * 1. `substance` and `medicinal product` to MEDICAL_HISTORY + (ALLERGY | ALL)
     * 2. Verified O/E pack entries (including `observable entity`, `body structure`, `qualifier value`)
     *    STRICTLY to ON_EXAMINATION so they NEVER pollute C/C List, Diagnosis, History, or Investigation.
     */
    private Query buildContextFilter(UiContext context, HistoryCategory historyCategory, OeSystem oeSystem) {
        if (context == UiContext.ON_EXAMINATION) {
            if (oeSystem != null && oeSystem != OeSystem.ALL) {
                BooleanQuery.Builder b = new BooleanQuery.Builder();
                b.add(new TermQuery(new Term(F_OE_ENTRY, "1")), BooleanClause.Occur.MUST);
                b.add(new TermQuery(new Term(F_OE_SYSTEM, oeSystem.name())), BooleanClause.Occur.MUST);
                return b.build();
            }
            BooleanQuery.Builder b = new BooleanQuery.Builder();
            b.add(new TermQuery(new Term(F_OE_ENTRY, "1")), BooleanClause.Occur.SHOULD);
            for (String tag : CLINICAL_TAGS) {
                b.add(new TermQuery(new Term(F_SEMANTIC_TAG, tag)), BooleanClause.Occur.SHOULD);
            }
            b.setMinimumNumberShouldMatch(1);
            return b.build();
        }

        BooleanQuery.Builder tagDisj = new BooleanQuery.Builder();
        if (context == UiContext.MEDICAL_HISTORY && historyCategory == HistoryCategory.ALLERGY) {
            tagDisj.add(new TermQuery(new Term(F_SEMANTIC_TAG, "substance")), BooleanClause.Occur.SHOULD);
            tagDisj.add(new TermQuery(new Term(F_SEMANTIC_TAG, "medicinal product")), BooleanClause.Occur.SHOULD);
            tagDisj.add(new TermQuery(new Term(F_SEMANTIC_TAG, "finding")), BooleanClause.Occur.SHOULD);
            tagDisj.add(new TermQuery(new Term(F_SEMANTIC_TAG, "situation")), BooleanClause.Occur.SHOULD);
        } else if (context == UiContext.MEDICAL_HISTORY && historyCategory == HistoryCategory.ALL) {
            for (String tag : INDEXED_TAGS) {
                tagDisj.add(new TermQuery(new Term(F_SEMANTIC_TAG, tag)), BooleanClause.Occur.SHOULD);
            }
        } else {
            for (String tag : CLINICAL_TAGS) {
                tagDisj.add(new TermQuery(new Term(F_SEMANTIC_TAG, tag)), BooleanClause.Occur.SHOULD);
            }
        }
        tagDisj.setMinimumNumberShouldMatch(1);

        BooleanQuery.Builder outer = new BooleanQuery.Builder();
        outer.add(tagDisj.build(), BooleanClause.Occur.MUST);
        outer.add(new TermQuery(new Term(F_OE_ENTRY, "1")), BooleanClause.Occur.MUST_NOT);
        return outer.build();
    }

    private Query buildPrimaryQuery(
            String rawTrimmed,
            String normShorthand,
            String collapsedShorthand,
            List<String> queryTokens,
            List<String> phoneticTokens,
            Query contextFilter
    ) {
        BooleanQuery.Builder matchDisjunction = new BooleanQuery.Builder();
        matchDisjunction.setMinimumNumberShouldMatch(1);

        if (!rawTrimmed.isEmpty() && rawTrimmed.chars().allMatch(Character::isDigit)) {
            matchDisjunction.add(new BoostQuery(new TermQuery(new Term(F_CONCEPT_ID, rawTrimmed)), 20.0f), BooleanClause.Occur.SHOULD);
        }

        if (!normShorthand.isEmpty()) {
            matchDisjunction.add(new BoostQuery(new TermQuery(new Term(F_SHORTHAND, normShorthand)), 20.0f), BooleanClause.Occur.SHOULD);
            matchDisjunction.add(new BoostQuery(new PrefixQuery(new Term(F_SHORTHAND, normShorthand)), 10.0f), BooleanClause.Occur.SHOULD);
            if (!collapsedShorthand.equals(normShorthand)) {
                matchDisjunction.add(new BoostQuery(new TermQuery(new Term(F_SHORTHAND, collapsedShorthand)), 18.0f), BooleanClause.Occur.SHOULD);
                matchDisjunction.add(new BoostQuery(new PrefixQuery(new Term(F_SHORTHAND, collapsedShorthand)), 9.0f), BooleanClause.Occur.SHOULD);
            }
        }

        if (!queryTokens.isEmpty()) {
            matchDisjunction.add(new BoostQuery(allTokensMust(F_PREF_EDGE, queryTokens), 5.0f), BooleanClause.Occur.SHOULD);
            matchDisjunction.add(new BoostQuery(allTokensMust(F_SYN_EDGE, queryTokens), 6.0f), BooleanClause.Occur.SHOULD);
        }

        if (!phoneticTokens.isEmpty()) {
            matchDisjunction.add(new BoostQuery(allTokensMust(F_PHONETIC_EDGE, phoneticTokens), 3.0f), BooleanClause.Occur.SHOULD);
        }

        BooleanQuery.Builder outer = new BooleanQuery.Builder();
        outer.add(contextFilter, BooleanClause.Occur.FILTER);
        outer.add(matchDisjunction.build(), BooleanClause.Occur.MUST);
        outer.add(FeatureField.newSaturationQuery(F_PRIOR, PRIOR_FEATURE, 2.0f, 1.0f), BooleanClause.Occur.SHOULD);
        return outer.build();
    }

    private Query allTokensMust(String field, List<String> tokens) {
        BooleanQuery.Builder b = new BooleanQuery.Builder();
        for (String tok : tokens) {
            b.add(new TermQuery(new Term(field, tok)), BooleanClause.Occur.MUST);
        }
        return b.build();
    }

    /**
     * Strictly runs FuzzyQuery(prefixLength=1) ONLY on whole-word fields
     * (preferred_term_std, synonyms_std, phonetic_folded) and NEVER on EdgeNGram fields.
     */
    private Query buildFuzzyFallbackQuery(
            List<String> queryTokens,
            List<String> phoneticTokens,
            Query contextFilter
    ) {
        BooleanQuery.Builder stdPref = new BooleanQuery.Builder();
        BooleanQuery.Builder stdSyn = new BooleanQuery.Builder();
        BooleanQuery.Builder phonFold = new BooleanQuery.Builder();

        boolean hasEligibleToken = false;
        for (String tok : queryTokens) {
            if (tok.length() >= 3) {
                hasEligibleToken = true;
                int maxEdits = tok.length() <= 5 ? 1 : 2;
                stdPref.add(new FuzzyQuery(new Term(F_PREF_STD, tok), maxEdits, 1, FUZZY_MAX_EXPANSIONS, true), BooleanClause.Occur.MUST);
                stdSyn.add(new FuzzyQuery(new Term(F_SYN_STD, tok), maxEdits, 1, FUZZY_MAX_EXPANSIONS, true), BooleanClause.Occur.MUST);
            } else {
                stdPref.add(new TermQuery(new Term(F_PREF_STD, tok)), BooleanClause.Occur.MUST);
                stdSyn.add(new TermQuery(new Term(F_SYN_STD, tok)), BooleanClause.Occur.MUST);
            }
        }

        for (String tok : phoneticTokens) {
            if (tok.length() >= 3) {
                hasEligibleToken = true;
                int maxEdits = tok.length() <= 5 ? 1 : 2;
                phonFold.add(new FuzzyQuery(new Term(F_PHONETIC_FOLDED, tok), maxEdits, 1, FUZZY_MAX_EXPANSIONS, true), BooleanClause.Occur.MUST);
            } else {
                phonFold.add(new TermQuery(new Term(F_PHONETIC_FOLDED, tok)), BooleanClause.Occur.MUST);
            }
        }

        if (!hasEligibleToken) {
            return null;
        }

        BooleanQuery.Builder disj = new BooleanQuery.Builder();
        disj.setMinimumNumberShouldMatch(1);
        disj.add(stdPref.build(), BooleanClause.Occur.SHOULD);
        disj.add(stdSyn.build(), BooleanClause.Occur.SHOULD);
        disj.add(phonFold.build(), BooleanClause.Occur.SHOULD);

        BooleanQuery.Builder outer = new BooleanQuery.Builder();
        outer.add(contextFilter, BooleanClause.Occur.FILTER);
        outer.add(disj.build(), BooleanClause.Occur.MUST);
        outer.add(FeatureField.newSaturationQuery(F_PRIOR, PRIOR_FEATURE, 1.5f, 1.0f), BooleanClause.Occur.SHOULD);
        return outer.build();
    }

    private boolean isConfusableFuzzyBlocked(List<String> queryTokens, ConceptRecord rec) {
        List<String> targetTokens = rec.prefTokens();
        for (String qTok : queryTokens) {
            for (String[] pair : OPPOSITE_PREFIX_PAIRS) {
                String a = pair[0];
                String b = pair[1];
                if (qTok.startsWith(a) && anyStartsWith(targetTokens, b) && !anyStartsWith(targetTokens, a)) {
                    return true;
                }
                if (qTok.startsWith(b) && anyStartsWith(targetTokens, a) && !anyStartsWith(targetTokens, b)) {
                    return true;
                }
            }
            for (String[] pair : OPPOSITE_TERM_PAIRS) {
                String a = pair[0];
                String b = pair[1];
                if (qTok.contains(a) && anyContains(targetTokens, b) && !anyContains(targetTokens, a)) {
                    return true;
                }
                if (qTok.contains(b) && anyContains(targetTokens, a) && !anyContains(targetTokens, b)) {
                    return true;
                }
            }
        }
        return false;
    }

    private boolean anyStartsWith(List<String> tokens, String prefix) {
        for (String t : tokens) {
            if (t.startsWith(prefix)) return true;
        }
        return false;
    }

    private boolean anyContains(List<String> tokens, String sub) {
        for (String t : tokens) {
            if (t.contains(sub)) return true;
        }
        return false;
    }

    private record MatchClassification(MatchTier tier, double mScore, String matchedSynonym) {
    }

    private boolean isExactMatch(ConceptRecord c, String rawLower, String normShorthand, String collapsedShorthand) {
        if (c.conceptId().equals(rawLower)
                || c.preferredTerm().toLowerCase(Locale.ROOT).equals(rawLower)
                || c.displayLabel().toLowerCase(Locale.ROOT).equals(rawLower)) {
            return true;
        }
        for (String sh : c.shorthands()) {
            String shNorm = normalizeShorthand(sh);
            if (shNorm.equals(normShorthand) || collapseSlashes(shNorm).equals(collapsedShorthand)) {
                return true;
            }
        }
        for (String syn : c.synonyms()) {
            if (syn.toLowerCase(Locale.ROOT).equals(rawLower)) {
                return true;
            }
        }
        return false;
    }

    private MatchClassification classifyMatch(
            ConceptRecord c,
            String rawLower,
            String normShorthand,
            String collapsedShorthand,
            List<String> queryTokens,
            List<String> phoneticTokens,
            boolean fuzzyOnly
    ) {
        if (fuzzyOnly) {
            return new MatchClassification(MatchTier.FUZZY, 35.0, null);
        }

        if (c.conceptId().equals(rawLower)
                || c.preferredTerm().toLowerCase(Locale.ROOT).equals(rawLower)
                || c.displayLabel().toLowerCase(Locale.ROOT).equals(rawLower)) {
            return new MatchClassification(MatchTier.EXACT, 100.0, null);
        }

        for (String sh : c.shorthands()) {
            String shNorm = normalizeShorthand(sh);
            if (shNorm.equals(normShorthand) || collapseSlashes(shNorm).equals(collapsedShorthand)) {
                return new MatchClassification(MatchTier.EXACT, 100.0, sh);
            }
        }

        for (String syn : c.synonyms()) {
            if (syn.toLowerCase(Locale.ROOT).equals(rawLower)) {
                return new MatchClassification(MatchTier.EXACT, 90.0, syn);
            }
        }

        for (String sh : c.shorthands()) {
            String shNorm = normalizeShorthand(sh);
            if (shNorm.startsWith(normShorthand) || collapseSlashes(shNorm).startsWith(collapsedShorthand)) {
                return new MatchClassification(MatchTier.PREFIX, 75.0, sh);
            }
        }

        if (!queryTokens.isEmpty() && allQueryTokensPrefixMatch(queryTokens, c.prefTokens())) {
            return new MatchClassification(MatchTier.PREFIX, 75.0, null);
        }

        for (String syn : c.synonyms()) {
            List<String> synTokens = analyzeTokens(standardAnalyzer, F_SYN_STD, syn);
            if (!queryTokens.isEmpty() && allQueryTokensPrefixMatch(queryTokens, synTokens)) {
                return new MatchClassification(MatchTier.PREFIX, 75.0, syn);
            }
        }

        if (!phoneticTokens.isEmpty() && allQueryTokensPrefixMatch(phoneticTokens, c.prefPhoneticTokens())) {
            return new MatchClassification(MatchTier.PHONETIC, 75.0, null);
        }

        for (String syn : c.synonyms()) {
            List<String> synPhon = analyzeTokens(phoneticFoldedAnalyzer, F_PHONETIC_FOLDED, syn);
            if (!phoneticTokens.isEmpty() && allQueryTokensPrefixMatch(phoneticTokens, synPhon)) {
                return new MatchClassification(MatchTier.PHONETIC, 75.0, syn);
            }
        }

        return new MatchClassification(MatchTier.PREFIX, 75.0, null);
    }

    private boolean allQueryTokensPrefixMatch(List<String> qTokens, List<String> docTokens) {
        for (String qt : qTokens) {
            boolean matched = false;
            for (String dt : docTokens) {
                if (dt.startsWith(qt)) {
                    matched = true;
                    break;
                }
            }
            if (!matched) return false;
        }
        return true;
    }

    private double contextMultiplier(UiContext context, HistoryCategory historyCategory, String semanticTag) {
        if (context == UiContext.MEDICAL_HISTORY) {
            return switch (historyCategory == null ? HistoryCategory.ALL : historyCategory) {
                case CHRONIC -> switch (semanticTag) {
                    case "disorder" -> 2.6;
                    case "situation" -> 2.5;
                    case "finding" -> 1.2;
                    case "procedure" -> 0.6;
                    default -> 0.4;
                };
                case SURGICAL -> switch (semanticTag) {
                    case "procedure" -> 3.4;
                    case "situation" -> 1.2;
                    case "disorder" -> 0.5;
                    case "finding" -> 0.4;
                    default -> 0.2;
                };
                case ALLERGY -> switch (semanticTag) {
                    case "substance" -> 3.4;
                    case "medicinal product" -> 3.0;
                    case "situation" -> 2.6;
                    case "finding" -> 1.6;
                    default -> 0.4;
                };
                case FAMILY -> switch (semanticTag) {
                    case "situation" -> 2.8;
                    case "disorder" -> 2.4;
                    case "finding" -> 0.8;
                    default -> 0.3;
                };
                case SOCIAL -> switch (semanticTag) {
                    case "finding" -> 3.0;
                    case "situation" -> 1.6;
                    case "disorder" -> 0.5;
                    default -> 0.2;
                };
                case ALL -> switch (semanticTag) {
                    case "situation" -> 2.5;
                    case "disorder" -> 1.8;
                    case "finding" -> 1.2;
                    case "procedure" -> 1.0;
                    case "substance" -> 0.75;
                    case "medicinal product" -> 0.65;
                    default -> 0.5;
                };
            };
        }
        return switch (context) {
            case CHIEF_COMPLAINT -> switch (semanticTag) {
                case "finding" -> 1.4;
                case "event" -> 1.2;
                case "disorder" -> 1.1;
                case "situation" -> 0.6;
                case "procedure" -> 0.3;
                default -> 0.5;
            };
            case ON_EXAMINATION -> switch (semanticTag) {
                case "finding" -> 2.6;
                case "disorder" -> 0.9;
                case "event" -> 0.4;
                case "procedure" -> 0.2;
                case "situation" -> 0.4;
                default -> 0.5;
            };
            case INVESTIGATION -> switch (semanticTag) {
                case "procedure" -> 3.2;
                case "finding" -> 0.4;
                case "disorder" -> 0.3;
                case "event" -> 0.2;
                case "situation" -> 0.2;
                default -> 0.2;
            };
            case DIAGNOSIS -> switch (semanticTag) {
                case "disorder" -> 3.0;
                case "finding" -> 1.2;
                case "situation" -> 0.5;
                case "procedure" -> 0.2;
                case "event" -> 0.3;
                default -> 0.5;
            };
            default -> 1.0;
        };
    }

    private double labExamNoiseFactor(UiContext context, ConceptRecord c) {
        if (c.bdOpdCore()) {
            return 1.0;
        }
        if (context != UiContext.CHIEF_COMPLAINT && context != UiContext.DIAGNOSIS) {
            return 1.0;
        }
        String lower = c.preferredTerm().toLowerCase(Locale.ROOT);
        if (lower.endsWith(" present")
                || lower.contains(" reflex")
                || lower.contains(" waveform")
                || lower.contains(" culture")
                || lower.contains(" species")
                || lower.contains(" finding")) {
            return 0.7;
        }
        return 1.0;
    }

    private static String extractSemanticTag(String fsn) {
        int open = fsn.lastIndexOf('(');
        int close = fsn.lastIndexOf(')');
        if (open > 0 && close == fsn.length() - 1 && close > open + 1) {
            return fsn.substring(open + 1, close);
        }
        return null;
    }

    private static String normalizeShorthand(String s) {
        return s.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    }

    private static String collapseSlashes(String norm) {
        return norm.replace("/", "").replaceAll("\\s+", " ").trim();
    }

    private static String normalizeOptional(String s) {
        if (s == null || s.isBlank()) {
            return null;
        }
        return s.trim();
    }

    private static double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private static double round3(double v) {
        return Math.round(v * 1000.0) / 1000.0;
    }

    private static float round3f(float v) {
        return Math.round(v * 1000.0f) / 1000.0f;
    }

    private static List<String> analyzeTokens(Analyzer analyzer, String field, String text) {
        List<String> tokens = new ArrayList<>();
        try (TokenStream ts = analyzer.tokenStream(field, text)) {
            CharTermAttribute attr = ts.addAttribute(CharTermAttribute.class);
            ts.reset();
            while (ts.incrementToken()) {
                tokens.add(attr.toString());
            }
            ts.end();
        } catch (IOException e) {
            throw new RuntimeException(e);
        }
        return tokens;
    }

    private static Analyzer createStandardAnalyzer() {
        return new Analyzer() {
            @Override
            protected TokenStreamComponents createComponents(String fieldName) {
                StandardTokenizer src = new StandardTokenizer();
                TokenStream tok = new LowerCaseFilter(src);
                return new TokenStreamComponents(src, tok);
            }
        };
    }

    private static Analyzer createEdgeNGramAnalyzer() {
        return new Analyzer() {
            @Override
            protected TokenStreamComponents createComponents(String fieldName) {
                StandardTokenizer src = new StandardTokenizer();
                TokenStream tok = new LowerCaseFilter(src);
                tok = new EdgeNGramTokenFilter(tok, 1, 15, false);
                return new TokenStreamComponents(src, tok);
            }
        };
    }

    private static Analyzer createPhoneticAnalyzer(boolean withEdgeNGram) {
        return new Analyzer() {
            @Override
            protected TokenStreamComponents createComponents(String fieldName) {
                StandardTokenizer src = new StandardTokenizer();
                TokenStream tok = new LowerCaseFilter(src);
                tok = new PatternReplaceFilter(tok, P_PH, "f", false);
                tok = new PatternReplaceFilter(tok, P_PN, "n", false);
                tok = new PatternReplaceFilter(tok, P_PS, "s", false);
                tok = new PatternReplaceFilter(tok, P_RH, "r", false);
                tok = new PatternReplaceFilter(tok, P_AE_OE, "e", true);
                tok = new PatternReplaceFilter(tok, P_HOEA, "hea", true);
                if (withEdgeNGram) {
                    tok = new EdgeNGramTokenFilter(tok, 1, 15, false);
                }
                return new TokenStreamComponents(src, tok);
            }
        };
    }

    private Analyzer createIndexAnalyzer() {
        Map<String, Analyzer> perField = new HashMap<>();
        perField.put(F_PREF_EDGE, edgeNGramAnalyzer);
        perField.put(F_SYN_EDGE, edgeNGramAnalyzer);
        perField.put(F_PREF_STD, standardAnalyzer);
        perField.put(F_SYN_STD, standardAnalyzer);
        perField.put(F_PHONETIC_EDGE, phoneticEdgeAnalyzer);
        perField.put(F_PHONETIC_FOLDED, phoneticFoldedAnalyzer);
        return new PerFieldAnalyzerWrapper(standardAnalyzer, perField);
    }

    @PreDestroy
    public void closeResources() {
        try {
            if (searcherManager != null) searcherManager.close();
            if (indexWriter != null) indexWriter.close();
            if (directory != null) directory.close();
            indexAnalyzer.close();
            standardAnalyzer.close();
            edgeNGramAnalyzer.close();
            phoneticFoldedAnalyzer.close();
            phoneticEdgeAnalyzer.close();
        } catch (IOException ignored) {
        }
        deleteTempDirQuietly();
    }

    private void deleteTempDirQuietly() {
        if (tempIndexDir == null || !Files.exists(tempIndexDir)) {
            return;
        }
        try (var stream = Files.walk(tempIndexDir)) {
            stream.sorted(Comparator.reverseOrder()).forEach(p -> {
                try {
                    Files.deleteIfExists(p);
                } catch (IOException ignored) {
                }
            });
        } catch (IOException ignored) {
        }
    }
}
