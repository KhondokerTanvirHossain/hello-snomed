package org.eliooo.hellosnomed.search;

import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

public final class BdOpdSeedLoader {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private BdOpdSeedLoader() {
    }

    public record SectionSeed(
            String label,
            List<String> frequentConceptIds,
            List<String> pertinentNegativeIds
    ) {
        public List<String> safeFrequentIds() {
            return frequentConceptIds == null ? List.of() : frequentConceptIds;
        }

        public List<String> safePertinentNegativeIds() {
            return pertinentNegativeIds == null ? List.of() : pertinentNegativeIds;
        }
    }

    public record CompoundMacroSeed(
            String macroId,
            String displayLabel,
            List<String> sections,
            List<String> triggers,
            List<String> compoundExpandsTo
    ) {
        public List<String> safeSections() {
            return sections == null ? List.of() : sections;
        }

        public List<String> safeTriggers() {
            return triggers == null ? List.of() : triggers;
        }

        public List<String> safeExpandsTo() {
            return compoundExpandsTo == null ? List.of() : compoundExpandsTo;
        }
    }

    public record SlotCodeSeed(
            String conceptId,
            String label,
            String fsn
    ) {
    }

    public record MoreAttributesSeed(
            String label,
            List<String> options
    ) {
        public List<String> safeOptions() {
            return options == null ? List.of() : options;
        }
    }

    public record GuidedPromotion(
            String site,
            String cause,
            String pairedConceptId
    ) {
    }

    public record GuidedTemplateSeed(
            String siteLabel,
            String sitePrep,
            List<String> findingSite,
            String causeLabel,
            String causePrep,
            List<String> possibleCauses,
            Boolean hasBuiltInLaterality,
            List<String> laterality,
            List<String> duration,
            MoreAttributesSeed moreAttributes,
            List<GuidedPromotion> promotions
    ) {
        public boolean builtInLaterality() {
            return Boolean.TRUE.equals(hasBuiltInLaterality);
        }

        public List<String> safeFindingSite() {
            return findingSite == null ? List.of() : findingSite;
        }

        public List<String> safePossibleCauses() {
            return possibleCauses == null ? List.of() : possibleCauses;
        }

        public List<String> safeLaterality() {
            return laterality == null ? List.of() : laterality;
        }

        public List<String> safeDuration() {
            return duration == null ? List.of() : duration;
        }

        public List<GuidedPromotion> safePromotions() {
            return promotions == null ? List.of() : promotions;
        }
    }

    public record HistoryCategorySeed(
            String label,
            String fhirResource,
            List<String> frequentConceptIds
    ) {
        public List<String> safeFrequentIds() {
            return frequentConceptIds == null ? List.of() : frequentConceptIds;
        }
    }

    public record ConceptSeed(
            String conceptId,
            String displayLabel,
            String fsn,
            String semanticTag,
            List<String> sections,
            List<String> historyCategories,
            List<String> synonyms,
            List<String> shorthands,
            Boolean pertinentNegative,
            List<String> coOccursWith,
            Map<String, List<String>> crossSectionSuggests,
            GuidedTemplateSeed guidedTemplate
    ) {
        public List<String> safeSections() {
            return sections == null ? List.of() : sections;
        }

        public List<String> safeHistoryCategories() {
            return historyCategories == null ? List.of() : historyCategories;
        }

        public List<String> safeSynonyms() {
            return synonyms == null ? List.of() : synonyms;
        }

        public List<String> safeShorthands() {
            return shorthands == null ? List.of() : shorthands;
        }

        public boolean isPertinentNegative() {
            return Boolean.TRUE.equals(pertinentNegative);
        }

        public List<String> safeCoOccursWith() {
            return coOccursWith == null ? List.of() : coOccursWith;
        }

        public Map<String, List<String>> safeCrossSectionSuggests() {
            return crossSectionSuggests == null ? Map.of() : crossSectionSuggests;
        }
    }

    public record SeedCatalog(
            String version,
            Map<String, SectionSeed> sections,
            Map<String, HistoryCategorySeed> historyCategories,
            Map<String, List<SlotCodeSeed>> slotSnomedCodes,
            List<CompoundMacroSeed> compoundMacros,
            List<ConceptSeed> concepts
    ) {
        public Map<String, HistoryCategorySeed> safeHistoryCategories() {
            return historyCategories == null ? Map.of() : historyCategories;
        }
        public Map<String, List<SlotCodeSeed>> safeSlotSnomedCodes() {
            return slotSnomedCodes == null ? Map.of() : slotSnomedCodes;
        }

        public List<CompoundMacroSeed> safeCompoundMacros() {
            return compoundMacros == null ? List.of() : compoundMacros;
        }
    }

    public static Path resolveSeedFile(String filename) {
        List<Path> candidates = List.of(
                Path.of("../seed/" + filename),
                Path.of("seed/" + filename)
        );
        for (Path p : candidates) {
            if (Files.isRegularFile(p)) {
                return p.toAbsolutePath().normalize();
            }
        }
        throw new IllegalStateException("Could not locate seed/" + filename + " from " + Path.of("").toAbsolutePath());
    }

    public static SeedCatalog load() throws IOException {
        Path path = resolveSeedFile("bd_opd_snomed_seed.json");
        return MAPPER.readValue(Files.readString(path), SeedCatalog.class);
    }
}
