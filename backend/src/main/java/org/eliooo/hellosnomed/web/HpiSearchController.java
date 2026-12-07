package org.eliooo.hellosnomed.web;

import org.eliooo.hellosnomed.search.ClinicalSearchService;
import org.eliooo.hellosnomed.search.SearchModels.CommitRequest;
import org.eliooo.hellosnomed.search.SearchModels.CommittedEncounterItem;
import org.eliooo.hellosnomed.search.SearchModels.GuidedCatalogResponse;
import org.eliooo.hellosnomed.search.SearchModels.HistoryCategory;
import org.eliooo.hellosnomed.search.SearchModels.OeSystem;
import org.eliooo.hellosnomed.search.SearchModels.SearchMode;
import org.eliooo.hellosnomed.search.SearchModels.SearchResponse;
import org.eliooo.hellosnomed.search.SearchModels.UiContext;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.util.Arrays;
import java.util.List;

@RestController
@RequestMapping("/api")
public class HpiSearchController {

    private final ClinicalSearchService searchService;

    public HpiSearchController(ClinicalSearchService searchService) {
        this.searchService = searchService;
    }

    @GetMapping("/search")
    public SearchResponse search(
            @RequestParam(name = "q", defaultValue = "") String q,
            @RequestParam(name = "uiContext", defaultValue = "CHIEF_COMPLAINT") String uiContext,
            @RequestParam(name = "historyCategory", defaultValue = "ALL") String historyCategory,
            @RequestParam(name = "oeSystem", defaultValue = "ALL") String oeSystem,
            @RequestParam(name = "mode", defaultValue = "PLAIN") String mode,
            @RequestParam(name = "site", required = false) String site,
            @RequestParam(name = "cause", required = false) String cause,
            @RequestParam(name = "laterality", required = false) String laterality,
            @RequestParam(name = "severity", required = false) String severity,
            @RequestParam(name = "duration", required = false) String duration,
            @RequestParam(name = "rootConceptId", required = false) String rootConceptId,
            @RequestParam(name = "activeConcepts", required = false) String activeConcepts,
            @RequestParam(name = "ccConcepts", required = false) String ccConcepts
    ) throws IOException {
        UiContext parsedContext = UiContext.parseOrDefault(uiContext);
        HistoryCategory parsedHistoryCat = HistoryCategory.parseOrDefault(historyCategory);
        OeSystem parsedOeSystem = OeSystem.parseOrDefault(oeSystem);
        SearchMode parsedMode = SearchMode.parseOrDefault(mode);
        List<String> activeList = parseCsv(activeConcepts);
        List<String> ccList = parseCsv(ccConcepts);
        return searchService.search(
                q, parsedContext, parsedHistoryCat, parsedOeSystem, parsedMode,
                site, cause, laterality, severity, duration,
                rootConceptId, activeList, ccList
        );
    }

    @GetMapping("/guided/catalog")
    public GuidedCatalogResponse guidedCatalog() {
        return searchService.getGuidedCatalog();
    }

    @PostMapping("/commit")
    public CommittedEncounterItem commit(@RequestBody CommitRequest request) {
        return searchService.commit(request);
    }

    private List<String> parseCsv(String csv) {
        if (csv == null || csv.isBlank()) {
            return List.of();
        }
        return Arrays.stream(csv.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }
}
