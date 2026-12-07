package org.eliooo.hellosnomed;

import ca.uhn.fhir.context.FhirContext;
import org.apache.lucene.analysis.standard.StandardAnalyzer;
import org.apache.lucene.document.Document;
import org.apache.lucene.document.Field;
import org.apache.lucene.document.TextField;
import org.apache.lucene.index.DirectoryReader;
import org.apache.lucene.index.IndexWriter;
import org.apache.lucene.index.IndexWriterConfig;
import org.apache.lucene.search.IndexSearcher;
import org.apache.lucene.search.TermQuery;
import org.apache.lucene.index.Term;
import org.apache.lucene.store.MMapDirectory;
import org.hl7.fhir.r4.model.CodeableConcept;
import org.hl7.fhir.r4.model.Coding;
import org.hl7.fhir.r4.model.Condition;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.test.context.SpringBootTest;

import java.nio.file.Path;
import java.sql.DriverManager;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
class HelloSnomedApplicationTests {

    @Test
    void contextLoadsAndCoreStackWorks(@TempDir Path tempDir) throws Exception {
        // 1. Verify HAPI FHIR R4 serialization works under Spring Boot 4.1.1 / Java 25
        FhirContext fhirContext = FhirContext.forR4();
        Condition condition = new Condition();
        condition.setCode(new CodeableConcept().addCoding(
                new Coding("http://snomed.info/sct", "74699008", "Foreign body in nose")
        ));
        String json = fhirContext.newJsonParser().encodeResourceToString(condition);
        assertThat(json).contains("74699008").contains("Foreign body in nose");

        // 2. Verify Lucene 10.6.0 MMapDirectory indexing + search works under Java 25
        try (MMapDirectory dir = new MMapDirectory(tempDir.resolve("lucene-smoke"));
             StandardAnalyzer analyzer = new StandardAnalyzer()) {
            try (IndexWriter writer = new IndexWriter(dir, new IndexWriterConfig(analyzer))) {
                Document doc = new Document();
                doc.add(new TextField("term", "Foreign body in nose", Field.Store.YES));
                writer.addDocument(doc);
            }
            try (DirectoryReader reader = DirectoryReader.open(dir)) {
                IndexSearcher searcher = new IndexSearcher(reader);
                var topDocs = searcher.search(new TermQuery(new Term("term", "nose")), 5);
                assertThat(topDocs.totalHits.value()).isEqualTo(1);
            }
        }

        // 3. Verify sqlite-jdbc driver works
        try (var conn = DriverManager.getConnection("jdbc:sqlite::memory:");
             var stmt = conn.createStatement();
             var rs = stmt.executeQuery("SELECT 1")) {
            assertThat(rs.next()).isTrue();
            assertThat(rs.getInt(1)).isEqualTo(1);
        }
    }
}
