package org.eliooo.hellosnomed.playground;

import org.eliooo.hellosnomed.search.ClinicalSearchService;
import org.eliooo.hellosnomed.search.SearchModels.MatchTier;
import org.eliooo.hellosnomed.search.SearchModels.MatchedConceptDto;
import org.eliooo.hellosnomed.search.SearchModels.ScoreBreakdown;
import org.eliooo.hellosnomed.search.SearchModels.SearchResponse;
import org.eliooo.hellosnomed.search.SearchModels.UiContext;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

/**
 * Interactive CLI to test two-stage Lucene 10.6 L1 + Java L2 search
 * over the 193,232 active clinical SNOMED CT GPS concepts across all 5 eRx sections.
 */
public class SnomedCliPlayground {

    public static void main(String[] args) throws Exception {
        ClinicalSearchService service = new ClinicalSearchService();
        try {
            service.initialize();
            service.warmup();

            System.out.printf(
                    "Loaded %,d active clinical SNOMED CT concepts in %d ms | Indexed into Lucene 10.6 MMapDirectory in %d ms (total: %d ms)%n",
                    service.getConceptCount(),
                    service.getLoadMs(),
                    service.getIndexMs(),
                    service.getLoadMs() + service.getIndexMs()
            );
            System.out.println("Commands: :cc | :hx (MEDICAL_HISTORY) | :oe (ON_EXAMINATION) | :inv (INVESTIGATION) | :dx (DIAGNOSIS) | :explain | :quit");
            System.out.println();

            UiContext context = UiContext.CHIEF_COMPLAINT;
            boolean explain = false;

            try (BufferedReader in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8))) {
                while (true) {
                    System.out.printf("[%s%s]> ", context.name(), explain ? "|EXPLAIN" : "");
                    System.out.flush();
                    String line = in.readLine();
                    if (line == null) {
                        break;
                    }
                    String trimmed = line.trim();
                    if (trimmed.isEmpty()) {
                        continue;
                    }
                    if (trimmed.equalsIgnoreCase(":quit") || trimmed.equalsIgnoreCase(":q") || trimmed.equalsIgnoreCase("exit")) {
                        break;
                    }
                    if (trimmed.equalsIgnoreCase(":cc")) {
                        context = UiContext.CHIEF_COMPLAINT;
                        System.out.println("-> Context switched to CHIEF_COMPLAINT");
                        continue;
                    }
                    if (trimmed.equalsIgnoreCase(":hx") || trimmed.equalsIgnoreCase(":rfe")) {
                        context = UiContext.MEDICAL_HISTORY;
                        System.out.println("-> Context switched to MEDICAL_HISTORY");
                        continue;
                    }
                    if (trimmed.equalsIgnoreCase(":oe")) {
                        context = UiContext.ON_EXAMINATION;
                        System.out.println("-> Context switched to ON_EXAMINATION");
                        continue;
                    }
                    if (trimmed.equalsIgnoreCase(":inv")) {
                        context = UiContext.INVESTIGATION;
                        System.out.println("-> Context switched to INVESTIGATION");
                        continue;
                    }
                    if (trimmed.equalsIgnoreCase(":dx")) {
                        context = UiContext.DIAGNOSIS;
                        System.out.println("-> Context switched to DIAGNOSIS");
                        continue;
                    }
                    if (trimmed.equalsIgnoreCase(":explain")) {
                        explain = !explain;
                        System.out.println("-> Explain mode: " + (explain ? "ON" : "OFF"));
                        continue;
                    }

                    SearchResponse result = service.search(trimmed, context);
                    printResult(trimmed, context, explain, result);
                }
            }
        } finally {
            service.closeResources();
        }
    }

    private static void printResult(String query, UiContext context, boolean explain, SearchResponse result) {
        System.out.printf(
                "Query: \"%s\" | Context: %s | L1: %.2f ms + L2: %.2f ms = Total: %.2f ms | L1 hits: %,d (eval: %d)%s%n",
                query,
                context.name(),
                result.l1Ms(),
                result.l2Ms(),
                result.serverMs(),
                result.totalL1Hits(),
                result.l1CandidatesEvaluated(),
                result.usedFuzzyFallback() ? " [FUZZY FALLBACK]" : ""
        );

        if (result.matchedConcepts().isEmpty()) {
            System.out.println("  (no matches)");
            System.out.println();
            return;
        }

        int rank = 1;
        for (MatchedConceptDto hit : result.matchedConcepts()) {
            String synPart = hit.matchedSynonym() != null ? "  (matchedSynonym: \"" + hit.matchedSynonym() + "\")" : "";
            String fuzzyPart = hit.matchTier() == MatchTier.FUZZY ? "  [Did you mean?]" : "";
            System.out.printf(
                    "  %d. %-11s | %-44s | [%-9s] | %-8s%s%s%n",
                    rank++,
                    hit.conceptId(),
                    truncate(hit.displayLabel(), 44),
                    hit.semanticTag(),
                    hit.matchTier().name(),
                    synPart,
                    fuzzyPart
            );
            if (explain && hit.scoreBreakdown() != null) {
                ScoreBreakdown b = hit.scoreBreakdown();
                System.out.printf(
                        "     L1=%.3f | L2=%.2f  [M=%.0f × refset=%.1f × C=%.2f × L=%.3f + prior=%.2f + U=%.2f]%n",
                        hit.l1Score(),
                        hit.l2Score(),
                        b.mScore(),
                        b.refsetPrior(),
                        b.contextMultiplier(),
                        b.concisenessBoost(),
                        b.staticPriorTerm(),
                        b.usageBoostTerm()
                );
            }
        }
        System.out.println();
    }

    private static String truncate(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max - 1) + "…";
    }
}
