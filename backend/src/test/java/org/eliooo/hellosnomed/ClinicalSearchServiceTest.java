package org.eliooo.hellosnomed;

import org.eliooo.hellosnomed.search.ClinicalSearchService;
import org.eliooo.hellosnomed.search.SearchModels.CommitRequest;
import org.eliooo.hellosnomed.search.SearchModels.CommittedEncounterItem;
import org.eliooo.hellosnomed.search.SearchModels.HistoryCategory;
import org.eliooo.hellosnomed.search.SearchModels.MatchTier;
import org.eliooo.hellosnomed.search.SearchModels.MatchedConceptDto;
import org.eliooo.hellosnomed.search.SearchModels.OeSystem;
import org.eliooo.hellosnomed.search.SearchModels.SearchMode;
import org.eliooo.hellosnomed.search.SearchModels.SearchResponse;
import org.eliooo.hellosnomed.search.SearchModels.UiContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
class ClinicalSearchServiceTest {

    @Autowired
    private ClinicalSearchService searchService;

    @BeforeEach
    void setUp() {
        searchService.resetUsageBoosts();
    }

    @Test
    void loadsFullClinicalCorpusAndWarmsUp() {
        assertThat(searchService.getConceptCount()).isGreaterThan(190_000);
        assertThat(searchService.getGuidedCatalog().templates()).hasSizeGreaterThanOrEqualTo(10);
        assertThat(searchService.getGuidedCatalog().slotSnomedCodes()).containsKeys("left", "right", "foreign body", "mild");
    }

    @Test
    void allFiveErxSectionsAndEdaDuplicatesResolveCleanly() throws Exception {
        SearchResponse looseMotion = searchService.search("loose motion", UiContext.CHIEF_COMPLAINT);
        assertThat(looseMotion.matchedConcepts().getFirst().conceptId()).isEqualTo("62315008");

        SearchResponse acidity = searchService.search("acidity", UiContext.CHIEF_COMPLAINT);
        List<String> acidityIds = acidity.matchedConcepts().stream().map(MatchedConceptDto::conceptId).toList();
        assertThat(acidityIds).contains("16331000", "162031009");

        SearchResponse rta = searchService.search("H/O RTA", UiContext.MEDICAL_HISTORY);
        assertThat(rta.matchedConcepts().getFirst().conceptId()).isEqualTo("1332133006");

        SearchResponse htnDm = searchService.search("HTN + DM", UiContext.MEDICAL_HISTORY);
        assertThat(htnDm.matchedConcepts().getFirst().compoundExpandsTo())
                .extracting("conceptId")
                .containsExactly("38341003", "73211009");

        SearchResponse pallor = searchService.search("pallor", UiContext.ON_EXAMINATION);
        assertThat(pallor.matchedConcepts().getFirst().conceptId()).isEqualTo("719640000");

        assertThat(searchService.search("mri brain", UiContext.INVESTIGATION).matchedConcepts().getFirst().conceptId())
                .isEqualTo("241601008");
        assertThat(searchService.search("blood sugar - random", UiContext.INVESTIGATION).matchedConcepts().getFirst().conceptId())
                .isEqualTo("33747003");
        assertThat(searchService.search("ECG", UiContext.INVESTIGATION).matchedConcepts().getFirst().conceptId())
                .isEqualTo("29303009");

        assertThat(searchService.search("faryng", UiContext.DIAGNOSIS).matchedConcepts().getFirst().conceptId())
                .isEqualTo("405737000");
        assertThat(searchService.search("nemonia", UiContext.DIAGNOSIS).matchedConcepts().getFirst().conceptId())
                .isEqualTo("233604007");

        SearchResponse fevr = searchService.search("fevr", UiContext.CHIEF_COMPLAINT);
        assertThat(fevr.usedFuzzyFallback()).isTrue();
        assertThat(fevr.matchedConcepts().getFirst().conceptId()).isEqualTo("386661006");
        assertThat(fevr.matchedConcepts().getFirst().matchTier()).isEqualTo(MatchTier.FUZZY);
        assertThat(fevr.matchedConcepts().getFirst().didYouMean()).isTrue();
        assertThat(fevr.serverMs()).isLessThan(12.0);
    }

    @Test
    void v24_6StrictLexicalPromotionNeverMakesDiagnosticLeaps() throws Exception {
        // 1. Headache + unilateral + throbbing MUST NOT auto-promote to Migraine in C/C!
        SearchResponse headache = searchService.search(
                "Headache", UiContext.CHIEF_COMPLAINT, SearchMode.GUIDED,
                "unilateral", "throbbing", null, "moderate", "1d",
                "25064002", List.of(), List.of()
        );
        assertThat(headache.guidedTemplate().promotedConcept()).isNull();
        assertThat(headache.guidedTemplate().nextHops())
                .extracting("conceptId")
                .contains("37796009", "398057008", "241601008");
        assertThat(headache.guidedTemplate().partOfSpeechCodes())
                .extracting("conceptId")
                .contains("25064002", "66459002", "6736007", "onsetString");

        // 2. Low back pain + left lower limb MUST NOT auto-promote to Lumbosacral radiculopathy in C/C!
        SearchResponse lbpRad = searchService.search(
                "Low back pain", UiContext.CHIEF_COMPLAINT, SearchMode.GUIDED,
                "left lower limb", "radiating / radicular", null, null, "1d",
                "279039007", List.of(), List.of()
        );
        assertThat(lbpRad.guidedTemplate().promotedConcept()).isNull();
        assertThat(lbpRad.guidedTemplate().hasBuiltInLaterality()).isTrue();
        assertThat(lbpRad.guidedTemplate().laterality()).isEmpty();
        assertThat(lbpRad.guidedTemplate().partOfSpeechCodes())
                .extracting("conceptId")
                .contains("279039007", "61685007", "7771000", "onsetString");
        assertThat(lbpRad.guidedTemplate().nextHops())
                .extracting("conceptId")
                .contains("2415007", "241648005");

        // 3. Strict lexical pre-coordination: Low back pain + localized lumbar + mechanical -> Mechanical low back pain
        SearchResponse lbpMech = searchService.search(
                "Low back pain", UiContext.CHIEF_COMPLAINT, SearchMode.GUIDED,
                "localized lumbar", "mechanical", null, null, null,
                "279039007", List.of(), List.of()
        );
        assertThat(lbpMech.guidedTemplate().promotedConcept()).isNotNull();
        assertThat(lbpMech.guidedTemplate().promotedConcept().conceptId()).isEqualTo("279040009");

        // 4. Strict lexical pre-coordination: Nasal obstruction + foreign body -> 74699008; polyp -> 736500007
        SearchResponse nasalFb = searchService.search(
                "Nasal obstruction", UiContext.CHIEF_COMPLAINT, SearchMode.GUIDED,
                "nose", "foreign body", "Left", null, "2h",
                "232209000", List.of(), List.of()
        );
        assertThat(nasalFb.guidedTemplate().promotedConcept().conceptId()).isEqualTo("74699008");
        assertThat(nasalFb.guidedTemplate().partOfSpeechCodes())
                .extracting("conceptId")
                .contains("232209000", "7771000", "45206002", "19227008", "onsetString");

        SearchResponse nasalPolyp = searchService.search(
                "Nasal obstruction", UiContext.CHIEF_COMPLAINT, SearchMode.GUIDED,
                "nose", "polyp", "Left", null, "2h",
                "232209000", List.of(), List.of()
        );
        assertThat(nasalPolyp.guidedTemplate().promotedConcept().conceptId()).isEqualTo("736500007");
    }

    @Test
    void medicalHistoryFiveSubCategoriesAndSubstanceIsolationWork() throws Exception {
        // 1. SURGICAL -> Procedure
        SearchResponse surg = searchService.search(
                "Appendectomy", UiContext.MEDICAL_HISTORY, HistoryCategory.SURGICAL, SearchMode.PLAIN,
                null, null, null, null, null, null, List.of(), List.of()
        );
        assertThat(surg.fhirResource()).isEqualTo("Procedure");
        assertThat(surg.matchedConcepts().getFirst().conceptId()).isEqualTo("80146002");

        // 2. ALLERGY -> AllergyIntolerance (Penicillin substance & NKDA)
        SearchResponse allergy = searchService.search(
                "Penicillin", UiContext.MEDICAL_HISTORY, HistoryCategory.ALLERGY, SearchMode.PLAIN,
                null, null, null, null, null, null, List.of(), List.of()
        );
        assertThat(allergy.fhirResource()).isEqualTo("AllergyIntolerance");
        assertThat(allergy.matchedConcepts().getFirst().conceptId()).isEqualTo("764146007");
        assertThat(allergy.matchedConcepts().getFirst().semanticTag()).isEqualTo("substance");

        SearchResponse nkda = searchService.search(
                "NKDA", UiContext.MEDICAL_HISTORY, HistoryCategory.ALLERGY, SearchMode.PLAIN,
                null, null, null, null, null, null, List.of(), List.of()
        );
        assertThat(nkda.matchedConcepts().getFirst().conceptId()).isEqualTo("409137002");

        // 3. FAMILY -> FamilyMemberHistory
        SearchResponse fam = searchService.search(
                "Diabetes", UiContext.MEDICAL_HISTORY, HistoryCategory.FAMILY, SearchMode.PLAIN,
                null, null, null, null, null, null, List.of(), List.of()
        );
        assertThat(fam.fhirResource()).isEqualTo("FamilyMemberHistory");
        assertThat(fam.matchedConcepts().getFirst().conceptId()).isEqualTo("73211009");

        // 4. SOCIAL -> Observation
        SearchResponse soc = searchService.search(
                "Smoker", UiContext.MEDICAL_HISTORY, HistoryCategory.SOCIAL, SearchMode.PLAIN,
                null, null, null, null, null, null, List.of(), List.of()
        );
        assertThat(soc.fhirResource()).isEqualTo("Observation");
        assertThat(soc.matchedConcepts().getFirst().conceptId()).isEqualTo("77176002");

        // 5. Isolation: substance / medicinal product MUST NEVER leak into CHIEF_COMPLAINT or DIAGNOSIS
        SearchResponse ccPen = searchService.search("Penicillin", UiContext.CHIEF_COMPLAINT);
        assertThat(ccPen.matchedConcepts())
                .extracting("semanticTag")
                .doesNotContain("substance", "medicinal product");

        SearchResponse dxPen = searchService.search("Penicillin", UiContext.DIAGNOSIS);
        assertThat(dxPen.matchedConcepts())
                .extracting("semanticTag")
                .doesNotContain("substance", "medicinal product");
    }

    @Test
    void commitReturnsPartOfSpeechCodesNextHopsAndPositionBiasedUsageBoost() {
        CommittedEncounterItem first = searchService.commit(new CommitRequest(
                "74699008", "232209000", "Foreign body in nose", null, 1,
                "CHIEF_COMPLAINT", null, null, null, null, null, null, null,
                "nose", "foreign body", "Left", "2h", "mild", null, null, null, null
        ));
        assertThat(first.usageBoost()).isEqualTo(0.2);
        assertThat(first.partOfSpeechCodes())
                .extracting("conceptId")
                .contains("232209000", "7771000", "45206002", "19227008", "255604002", "onsetString");

        CommittedEncounterItem second = searchService.commit(new CommitRequest(
                "74699008", "232209000", "Foreign body in nose", null, 2,
                "CHIEF_COMPLAINT", null, null, null, null, null, null, null,
                "nose", "foreign body", "Left", "2h", null, null, null, null, null
        ));
        assertThat(second.usageBoost()).isEqualTo(1.2);

        CommittedEncounterItem third = searchService.commit(new CommitRequest(
                "74699008", "232209000", "Foreign body in nose", null, 3,
                "DIAGNOSIS", null, null, null, null, null, null, null,
                null, null, null, null, null, "Provisional", null, null, null
        ));
        assertThat(third.usageBoost()).isEqualTo(2.0);
        assertThat(third.status()).isEqualTo("Provisional");

        CommittedEncounterItem allergyCommit = searchService.commit(new CommitRequest(
                "764146007", "764146007", "Penicillin", null, 1,
                "MEDICAL_HISTORY", "ALLERGY", null, null, null, null, null, null,
                null, null, null, null, "severe", null, "rash", null, null
        ));
        assertThat(allergyCommit.fhirResource()).isEqualTo("AllergyIntolerance");
        assertThat(allergyCommit.partOfSpeechCodes())
                .extracting("conceptId")
                .contains("764146007", "271807003", "24484000");
    }

    @Test
    void oeVerifiedPackSearchSystemFilteringDynamicSlotsAndStrictIsolationWork() throws Exception {
        // 1. Flanks full -> 41931001 + finding_site 58602004
        SearchResponse flanks = searchService.search(
                "flanks full", UiContext.ON_EXAMINATION, HistoryCategory.ALL, OeSystem.ABDOMINAL, SearchMode.GUIDED,
                null, null, null, null, null, null, List.of(), List.of()
        );
        assertThat(flanks.matchedConcepts()).isNotEmpty();
        MatchedConceptDto flanksHit = flanks.matchedConcepts().getFirst();
        assertThat(flanksHit.conceptId()).isEqualTo("41931001");
        assertThat(flanksHit.secondarySctid()).isEqualTo("58602004");
        assertThat(flanksHit.secondaryRole()).isEqualTo("finding_site");
        assertThat(flanksHit.fhirTarget()).isEqualTo("Observation");

        // 2. I(Olfactory) -> 80909000 + finding_site 11522000 + dynamic guidedTemplate
        SearchResponse olf = searchService.search(
                "I(Olfactory)", UiContext.ON_EXAMINATION, HistoryCategory.ALL, OeSystem.NEUROLOGICAL, SearchMode.GUIDED,
                null, null, null, null, null, null, List.of(), List.of()
        );
        assertThat(olf.matchedConcepts()).isNotEmpty();
        assertThat(olf.matchedConcepts().getFirst().conceptId()).isEqualTo("80909000");
        assertThat(olf.matchedConcepts().getFirst().secondarySctid()).isEqualTo("11522000");
        assertThat(olf.guidedTemplate()).isNotNull();
        assertThat(olf.guidedTemplate().findingSite()).contains("Normal", "Anosmia", "Parosmia");
        assertThat(olf.guidedTemplate().laterality()).containsExactly("Left", "Right");

        // 3. Respiratory signs: trachea, stony dull, pigeon chest
        SearchResponse trachea = searchService.search(
                "trachea", UiContext.ON_EXAMINATION, HistoryCategory.ALL, OeSystem.RESPIRATORY, SearchMode.GUIDED,
                null, null, null, null, null, null, List.of(), List.of()
        );
        assertThat(trachea.matchedConcepts().getFirst().conceptId()).isEqualTo("271628005");
        assertThat(trachea.guidedTemplate().findingSite()).containsExactly("central", "deviated to left", "deviated to right");

        assertThat(searchService.search("stony dull", UiContext.ON_EXAMINATION).matchedConcepts().getFirst().conceptId())
                .isEqualTo("47861000");
        assertThat(searchService.search("pigeon chest", UiContext.ON_EXAMINATION).matchedConcepts().getFirst().conceptId())
                .isEqualTo("38774000");

        // 4. Locomotor TIPs -> 725412007 + laterality 51440002
        SearchResponse tips = searchService.search(
                "TIPs", UiContext.ON_EXAMINATION, HistoryCategory.ALL, OeSystem.LOCOMOTOR, SearchMode.PLAIN,
                null, null, null, null, null, null, List.of(), List.of()
        );
        assertThat(tips.matchedConcepts().getFirst().conceptId()).isEqualTo("725412007");
        assertThat(tips.matchedConcepts().getFirst().lateralitySctid()).isEqualTo("51440002");

        // 5. Procedure codes -> Observation.method
        SearchResponse fundoscopy = searchService.search("Fundoscopy", UiContext.ON_EXAMINATION);
        assertThat(fundoscopy.matchedConcepts().getFirst().conceptId()).isEqualTo("53524009");
        assertThat(fundoscopy.matchedConcepts().getFirst().fhirTarget()).isEqualTo("Observation.method");

        SearchResponse romberg = searchService.search("Romberg's test", UiContext.ON_EXAMINATION);
        assertThat(romberg.matchedConcepts().getFirst().conceptId()).isEqualTo("373620007");
        assertThat(romberg.matchedConcepts().getFirst().fhirTarget()).isEqualTo("Observation.method");

        // 6. Strict isolation: observable entity / body structure / qualifier value NEVER pollute C/C or Diagnosis
        SearchResponse ccTrachea = searchService.search("trachea", UiContext.CHIEF_COMPLAINT);
        assertThat(ccTrachea.matchedConcepts())
                .extracting("semanticTag")
                .doesNotContain("observable entity", "body structure", "qualifier value");

        SearchResponse dxStony = searchService.search("stony dull", UiContext.DIAGNOSIS);
        assertThat(dxStony.matchedConcepts())
                .extracting("semanticTag")
                .doesNotContain("observable entity", "body structure", "qualifier value");

        // 7. Server latency stays well under 10ms
        assertThat(trachea.serverMs()).isLessThan(10.0);
        assertThat(flanks.serverMs()).isLessThan(10.0);
    }
}
