package org.eliooo.hellosnomed.search;

import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

public final class OeVerifiedPackLoader {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private OeVerifiedPackLoader() {
    }

    public record OeSlotOptionSeed(
            String label,
            String sctid,
            String fsn
    ) {
    }

    public record OeGuidedSlotsSeed(
            String primaryLabel,
            List<OeSlotOptionSeed> options,
            String secondaryLabel,
            List<OeSlotOptionSeed> secondaryOptions,
            List<String> laterality
    ) {
        public List<OeSlotOptionSeed> safeOptions() {
            return options == null ? List.of() : options;
        }

        public List<OeSlotOptionSeed> safeSecondaryOptions() {
            return secondaryOptions == null ? List.of() : secondaryOptions;
        }

        public List<String> safeLaterality() {
            return laterality == null ? List.of() : laterality;
        }
    }

    public record OeEntrySeed(
            String term,
            List<String> systems,
            String primarySctid,
            String fsn,
            String semanticTag,
            String lateralitySctid,
            String secondarySctid,
            String secondaryRole,
            String secondaryFsn,
            String fhirTarget,
            OeGuidedSlotsSeed guidedSlots
    ) {
        public List<String> safeSystems() {
            return systems == null ? List.of() : systems;
        }

        public String safeFhirTarget() {
            return (fhirTarget == null || fhirTarget.isBlank()) ? "Observation" : fhirTarget;
        }
    }

    public record OeVerifiedPack(
            String version,
            String sourceTsv,
            String sourceGridJson,
            int totalEntries,
            int skippedRows,
            int guidedParentCount,
            List<String> systems,
            OeGuidedSlotsSeed fallbackGuidedSlots,
            List<OeEntrySeed> entries
    ) {
        public List<OeEntrySeed> safeEntries() {
            return entries == null ? List.of() : entries;
        }
    }

    public static OeVerifiedPack load() throws IOException {
        Path path = BdOpdSeedLoader.resolveSeedFile("oe_clinical_signs_verified.json");
        return MAPPER.readValue(Files.readString(path), OeVerifiedPack.class);
    }
}
