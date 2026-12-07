package org.eliooo.hellosnomed.search;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class SearchModels {

    private SearchModels() {
    }

    public enum UiContext {
        CHIEF_COMPLAINT,
        MEDICAL_HISTORY,
        ON_EXAMINATION,
        INVESTIGATION,
        DIAGNOSIS;

        public static UiContext parseOrDefault(String raw) {
            if (raw == null || raw.isBlank()) {
                return CHIEF_COMPLAINT;
            }
            String norm = raw.trim().toUpperCase();
            if (norm.equals("RFE")) {
                return MEDICAL_HISTORY;
            }
            try {
                return UiContext.valueOf(norm);
            } catch (IllegalArgumentException ex) {
                return CHIEF_COMPLAINT;
            }
        }
    }

    public enum HistoryCategory {
        ALL,
        CHRONIC,
        SURGICAL,
        ALLERGY,
        FAMILY,
        SOCIAL;

        public static HistoryCategory parseOrDefault(String raw) {
            if (raw == null || raw.isBlank()) {
                return ALL;
            }
            try {
                return HistoryCategory.valueOf(raw.trim().toUpperCase());
            } catch (IllegalArgumentException ex) {
                return ALL;
            }
        }

        public String fhirResource() {
            return switch (this) {
                case CHRONIC, ALL -> "Condition";
                case SURGICAL -> "Procedure";
                case ALLERGY -> "AllergyIntolerance";
                case FAMILY -> "FamilyMemberHistory";
                case SOCIAL -> "Observation";
            };
        }
    }

    public enum OeSystem {
        ALL,
        GENERAL,
        CARDIOVASCULAR,
        RESPIRATORY,
        ABDOMINAL,
        NEUROLOGICAL,
        LOCOMOTOR,
        UROGENITAL;

        public static OeSystem parseOrDefault(String raw) {
            if (raw == null || raw.isBlank()) {
                return ALL;
            }
            try {
                return OeSystem.valueOf(raw.trim().toUpperCase());
            } catch (IllegalArgumentException ex) {
                return ALL;
            }
        }
    }

    public enum SearchMode {
        PLAIN,
        GUIDED;

        public static SearchMode parseOrDefault(String raw) {
            if (raw == null || raw.isBlank()) {
                return PLAIN;
            }
            try {
                return SearchMode.valueOf(raw.trim().toUpperCase());
            } catch (IllegalArgumentException ex) {
                return PLAIN;
            }
        }
    }

    public enum MatchTier {
        EXACT,
        PREFIX,
        PHONETIC,
        FUZZY
    }

    public record ConceptRecord(
            int idx,
            String conceptId,
            String preferredTerm,
            String displayLabel,
            String fsn,
            String semanticTag,
            boolean bdOpdCore,
            boolean pertinentNegative,
            double normalizedStaticPrior,
            List<String> sections,
            List<String> historyCategories,
            List<String> synonyms,
            List<String> shorthands,
            List<String> prefTokens,
            List<String> prefPhoneticTokens,
            boolean oeVerified,
            List<String> oeSystems,
            String lateralitySctid,
            String secondarySctid,
            String secondaryRole,
            String secondaryFsn,
            String fhirTarget
    ) {
    }

    public record ScoreBreakdown(
            double mScore,
            double refsetPrior,
            double contextMultiplier,
            double concisenessBoost,
            double noiseFactor,
            double staticPriorTerm,
            double usageBoost,
            double usageBoostTerm
    ) {
    }

    public record SlotCodeDto(
            String role,
            String conceptId,
            String label,
            String fsn
    ) {
    }

    public record NextHopDto(
            String targetSection,
            String tag,
            String conceptId,
            String displayLabel,
            String fsn
    ) {
    }

    public record QuickChip(
            String conceptId,
            String preferredTerm,
            String displayLabel,
            String semanticTag,
            String fsn,
            boolean hasGuidedSlots,
            boolean pertinentNegative,
            String historyCategory,
            String fhirResource,
            String sourceConceptId,
            String sourceLabel
    ) {
    }

    public record CompoundMacroDto(
            String macroId,
            String displayLabel,
            List<QuickChip> expandsTo
    ) {
    }

    public record MatchedConceptDto(
            String conceptId,
            String preferredTerm,
            String displayLabel,
            String fsn,
            String semanticTag,
            MatchTier matchTier,
            String matchedSynonym,
            boolean didYouMean,
            boolean hasGuidedSlots,
            boolean pertinentNegative,
            String historyCategory,
            String fhirResource,
            String lateralitySctid,
            String secondarySctid,
            String secondaryRole,
            String secondaryFsn,
            String fhirTarget,
            List<String> oeSystems,
            List<QuickChip> compoundExpandsTo,
            float l1Score,
            double l2Score,
            double usageBoost,
            ScoreBreakdown scoreBreakdown
    ) {
    }

    public record GuidedPromotionRuleDto(
            String site,
            String cause,
            String pairedConceptId,
            String pairedLabel,
            String pairedFsn
    ) {
    }

    public record GuidedTemplateDto(
            String rootConceptId,
            String rootLabel,
            String rootFsn,
            String siteLabel,
            String sitePrep,
            List<String> findingSite,
            String selectedSite,
            String causeLabel,
            String causePrep,
            List<String> possibleCauses,
            String selectedCause,
            boolean hasBuiltInLaterality,
            List<String> laterality,
            List<String> duration,
            String moreLabel,
            List<String> moreOptions,
            List<GuidedPromotionRuleDto> promotions,
            List<NextHopDto> nextHops,
            MatchedConceptDto promotedConcept,
            List<SlotCodeDto> partOfSpeechCodes
    ) {
    }

    public record GuidedCatalogResponse(
            Map<String, GuidedTemplateDto> templates,
            Map<String, List<SlotCodeDto>> slotSnomedCodes
    ) {
    }

    public record SearchResponse(
            String query,
            UiContext uiContext,
            HistoryCategory historyCategory,
            OeSystem oeSystem,
            String fhirResource,
            SearchMode mode,
            double serverMs,
            double l1Ms,
            double l2Ms,
            long totalL1Hits,
            int l1CandidatesEvaluated,
            boolean usedFuzzyFallback,
            List<MatchedConceptDto> matchedConcepts,
            GuidedTemplateDto guidedTemplate,
            List<QuickChip> nextSymptomChips,
            List<QuickChip> crossSectionChips,
            List<QuickChip> frequentChips,
            List<QuickChip> pertinentNegativeChips,
            List<CompoundMacroDto> compoundMacros
    ) {
    }

    public record CommitRequest(
            String conceptId,
            String rootConceptId,
            String preferredTerm,
            String freeText,
            Integer selectedRank,
            String uiContext,
            String historyCategory,
            String oeSystem,
            String lateralitySctid,
            String secondarySctid,
            String secondaryRole,
            String secondaryFsn,
            String fhirTarget,
            String site,
            String cause,
            String laterality,
            String duration,
            String severity,
            String status,
            String reaction,
            String relative,
            String procedureYear
    ) {
    }

    public record CommittedEncounterItem(
            String id,
            String conceptId,
            String rootConceptId,
            String rootLabel,
            String preferredTerm,
            String freeText,
            boolean isFreeText,
            String semanticTag,
            String fsn,
            UiContext uiContext,
            String historyCategory,
            String oeSystem,
            String lateralitySctid,
            String secondarySctid,
            String secondaryRole,
            String secondaryFsn,
            String fhirResource,
            String site,
            String cause,
            String laterality,
            String duration,
            String severity,
            String status,
            String reaction,
            String relative,
            String procedureYear,
            List<SlotCodeDto> partOfSpeechCodes,
            List<NextHopDto> nextHops,
            int selectedRank,
            double usageBoost,
            Instant committedAt
    ) {
    }
}
