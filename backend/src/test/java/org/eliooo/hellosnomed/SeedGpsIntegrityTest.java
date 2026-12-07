package org.eliooo.hellosnomed;

import org.eliooo.hellosnomed.search.BdOpdSeedLoader;
import org.eliooo.hellosnomed.search.BdOpdSeedLoader.CompoundMacroSeed;
import org.eliooo.hellosnomed.search.BdOpdSeedLoader.ConceptSeed;
import org.eliooo.hellosnomed.search.BdOpdSeedLoader.GuidedPromotion;
import org.eliooo.hellosnomed.search.BdOpdSeedLoader.HistoryCategorySeed;
import org.eliooo.hellosnomed.search.BdOpdSeedLoader.SectionSeed;
import org.eliooo.hellosnomed.search.BdOpdSeedLoader.SeedCatalog;
import org.eliooo.hellosnomed.search.BdOpdSeedLoader.SlotCodeSeed;
import org.eliooo.hellosnomed.search.OeVerifiedPackLoader;
import org.eliooo.hellosnomed.search.OeVerifiedPackLoader.OeEntrySeed;
import org.eliooo.hellosnomed.search.OeVerifiedPackLoader.OeSlotOptionSeed;
import org.eliooo.hellosnomed.search.OeVerifiedPackLoader.OeVerifiedPack;
import org.junit.jupiter.api.Test;

import java.io.BufferedReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Verifies EVERY conceptId, pairedConceptId, slotSnomedCodes entry, compoundExpandsTo,
 * coOccursWith, crossSectionSuggests, frequentConceptIds, and pertinentNegativeIds entry
 * in seed/bd_opd_snomed_seed.json exists in seed/snomed_gps_baseline.tsv, has Active == 1,
 * and matches its exact GPS FSN and semantic tag.
 */
class SeedGpsIntegrityTest {

    private record GpsRow(String conceptId, boolean active, String fsn, String semanticTag, String preferredTerm) {
    }

    @Test
    void everySeedConceptAndSlotCodeMatchesActiveGpsBaseline() throws Exception {
        Map<String, GpsRow> gps = loadGpsBaseline();
        SeedCatalog catalog = BdOpdSeedLoader.load();

        assertThat(catalog.concepts()).hasSizeGreaterThanOrEqualTo(50);
        assertThat(catalog.sections().keySet()).containsExactlyInAnyOrder(
                "CHIEF_COMPLAINT", "MEDICAL_HISTORY", "ON_EXAMINATION", "INVESTIGATION", "DIAGNOSIS"
        );
        assertThat(catalog.safeCompoundMacros()).isNotEmpty();
        assertThat(catalog.safeSlotSnomedCodes()).isNotEmpty();

        // 1. Validate EVERY slotSnomedCodes entry against GPS (Active == 1 + exact FSN)
        for (Map.Entry<String, List<SlotCodeSeed>> entry : catalog.safeSlotSnomedCodes().entrySet()) {
            assertThat(entry.getValue())
                    .as("slotSnomedCodes[%s] must not be empty", entry.getKey())
                    .isNotEmpty();
            for (SlotCodeSeed sc : entry.getValue()) {
                GpsRow row = requireActive(gps, sc.conceptId(), "slotSnomedCodes[" + entry.getKey() + "]");
                assertThat(sc.fsn())
                        .as("FSN mismatch for slot code %s (%s)", sc.conceptId(), entry.getKey())
                        .isEqualTo(row.fsn());
            }
        }

        // 2. Validate EVERY concept, coOccursWith, crossSectionSuggests, and guidedTemplate
        Set<String> seenIds = new HashSet<>();
        int guidedTemplateCount = 0;

        for (ConceptSeed concept : catalog.concepts()) {
            String cid = concept.conceptId();
            assertThat(seenIds.add(cid))
                    .as("Duplicate conceptId in bd_opd_snomed_seed.json: %s", cid)
                    .isTrue();

            GpsRow row = requireActive(gps, cid, "conceptId " + concept.displayLabel());
            assertThat(concept.fsn())
                    .as("FSN mismatch for %s", cid)
                    .isEqualTo(row.fsn());
            assertThat(concept.semanticTag())
                    .as("Semantic tag mismatch for %s", cid)
                    .isEqualTo(row.semanticTag());

            for (String coId : concept.safeCoOccursWith()) {
                requireActive(gps, coId, "coOccursWith on " + cid);
            }

            for (Map.Entry<String, List<String>> cross : concept.safeCrossSectionSuggests().entrySet()) {
                for (String targetId : cross.getValue()) {
                    requireActive(gps, targetId, "crossSectionSuggests[" + cross.getKey() + "] on " + cid);
                }
            }

            if (concept.guidedTemplate() != null) {
                guidedTemplateCount++;
                // V24-6 safety: if hasBuiltInLaterality is true, separate laterality list must be empty
                if (concept.guidedTemplate().builtInLaterality()) {
                    assertThat(concept.guidedTemplate().safeLaterality())
                            .as("Guided root %s embeds laterality in site and must not expose contradictory laterality pills", cid)
                            .isEmpty();
                }
                for (GuidedPromotion promo : concept.guidedTemplate().safePromotions()) {
                    requireActive(gps, promo.pairedConceptId(), "pairedConceptId on guided root " + cid);
                }
            }
        }

        assertThat(guidedTemplateCount)
                .as("Should have EDA-proven guided slot templates + Nasal obstruction (>= 10)")
                .isGreaterThanOrEqualTo(10);

        // 3. Validate compound macros
        for (CompoundMacroSeed macro : catalog.safeCompoundMacros()) {
            assertThat(macro.safeExpandsTo()).hasSizeGreaterThanOrEqualTo(2);
            for (String targetId : macro.safeExpandsTo()) {
                requireActive(gps, targetId, "compoundExpandsTo on macro " + macro.macroId());
            }
        }

        // 4. Validate section frequent & pertinent negative IDs + history category frequent IDs
        for (Map.Entry<String, SectionSeed> entry : catalog.sections().entrySet()) {
            for (String freqId : entry.getValue().safeFrequentIds()) {
                requireActive(gps, freqId, "frequentConceptId in section " + entry.getKey());
            }
            for (String negId : entry.getValue().safePertinentNegativeIds()) {
                requireActive(gps, negId, "pertinentNegativeId in section " + entry.getKey());
            }
        }
        assertThat(catalog.safeHistoryCategories().keySet()).containsExactlyInAnyOrder(
                "CHRONIC", "SURGICAL", "ALLERGY", "FAMILY", "SOCIAL"
        );
        for (Map.Entry<String, HistoryCategorySeed> entry : catalog.safeHistoryCategories().entrySet()) {
            for (String freqId : entry.getValue().safeFrequentIds()) {
                requireActive(gps, freqId, "historyCategory frequentConceptId in " + entry.getKey());
            }
        }
    }

    @Test
    void everyOeVerifiedPackSctidMatchesActiveGpsBaseline() throws Exception {
        Map<String, GpsRow> gps = loadGpsBaseline();
        OeVerifiedPack pack = OeVerifiedPackLoader.load();

        assertThat(pack.safeEntries()).hasSize(502);
        assertThat(pack.fallbackGuidedSlots()).isNotNull();
        for (OeSlotOptionSeed opt : pack.fallbackGuidedSlots().safeOptions()) {
            GpsRow row = requireActive(gps, opt.sctid(), "fallbackGuidedSlots " + opt.label());
            assertThat(opt.fsn()).isEqualTo(row.fsn());
        }

        for (OeEntrySeed entry : pack.safeEntries()) {
            GpsRow primary = requireActive(gps, entry.primarySctid(), "O/E primarySctid " + entry.term());
            assertThat(entry.fsn())
                    .as("FSN mismatch for O/E %s (%s)", entry.term(), entry.primarySctid())
                    .isEqualTo(primary.fsn());
            assertThat(entry.semanticTag())
                    .as("Semantic tag mismatch for O/E %s (%s)", entry.term(), entry.primarySctid())
                    .isEqualTo(primary.semanticTag());

            if (entry.lateralitySctid() != null && !entry.lateralitySctid().isBlank()) {
                requireActive(gps, entry.lateralitySctid(), "O/E lateralitySctid " + entry.term());
            }
            if (entry.secondarySctid() != null && !entry.secondarySctid().isBlank()) {
                GpsRow sec = requireActive(gps, entry.secondarySctid(), "O/E secondarySctid " + entry.term());
                assertThat(entry.secondaryRole()).isIn("co_code", "finding_site", "qualifier");
                if (entry.secondaryFsn() != null) {
                    assertThat(entry.secondaryFsn()).isEqualTo(sec.fsn());
                }
            }
            if (entry.primarySctid().equals("53524009") || entry.primarySctid().equals("373620007")) {
                assertThat(entry.safeFhirTarget()).isEqualTo("Observation.method");
            } else {
                assertThat(entry.safeFhirTarget()).isEqualTo("Observation");
            }
            if (entry.guidedSlots() != null) {
                for (OeSlotOptionSeed opt : entry.guidedSlots().safeOptions()) {
                    requireActive(gps, opt.sctid(), "O/E guidedSlot option " + entry.term() + " -> " + opt.label());
                }
                for (OeSlotOptionSeed opt : entry.guidedSlots().safeSecondaryOptions()) {
                    requireActive(gps, opt.sctid(), "O/E guidedSlot secondary option " + entry.term() + " -> " + opt.label());
                }
            }
        }
    }

    private GpsRow requireActive(Map<String, GpsRow> gps, String cid, String context) {
        GpsRow row = gps.get(cid);
        assertThat(row)
                .as("%s (%s) must exist in snomed_gps_baseline.tsv", cid, context)
                .isNotNull();
        assertThat(row.active())
                .as("%s (%s) must have Active == 1", cid, context)
                .isTrue();
        return row;
    }

    private Map<String, GpsRow> loadGpsBaseline() throws Exception {
        Path tsv = BdOpdSeedLoader.resolveSeedFile("snomed_gps_baseline.tsv");
        Map<String, GpsRow> map = new HashMap<>(400_000);
        try (BufferedReader br = Files.newBufferedReader(tsv, StandardCharsets.UTF_8)) {
            br.readLine();
            String line;
            while ((line = br.readLine()) != null) {
                int t1 = line.indexOf('\t');
                if (t1 < 0) continue;
                int t2 = line.indexOf('\t', t1 + 1);
                if (t2 < 0) continue;
                int t3 = line.indexOf('\t', t2 + 1);
                if (t3 < 0) continue;

                String id = line.substring(0, t1);
                boolean active = (t2 - t1 == 2 && line.charAt(t1 + 1) == '1');
                String fsn = line.substring(t2 + 1, t3);
                String pt = line.substring(t3 + 1);
                String tag = extractSemanticTag(fsn);
                map.put(id, new GpsRow(id, active, fsn, tag, pt));
            }
        }
        return map;
    }

    private String extractSemanticTag(String fsn) {
        int open = fsn.lastIndexOf('(');
        int close = fsn.lastIndexOf(')');
        if (open > 0 && close == fsn.length() - 1 && close > open + 1) {
            return fsn.substring(open + 1, close);
        }
        return null;
    }
}
