package labs

import (
	"bytes"
	"go/parser"
	"go/token"
	"os"
	"testing"
)

func TestCatalog(t *testing.T) {
	all, err := All()
	if err != nil {
		t.Fatal(err)
	}
	if len(all) != 46 {
		t.Fatalf("catalog size=%d", len(all))
	}
	seen := map[string]bool{}
	for _, lab := range all {
		if seen[lab.ID] {
			t.Fatal("duplicate", lab.ID)
		}
		seen[lab.ID] = true
		for _, variant := range []string{"minimal", "production", "broken"} {
			source, err := Source(lab.ID, variant, map[string]int{"workers": 2})
			if err != nil {
				t.Fatal(err)
			}
			if _, err := parser.ParseFile(token.NewFileSet(), lab.ID+".go", source, parser.AllErrors); err != nil {
				t.Fatalf("%s/%s: %v", lab.ID, variant, err)
			}
		}
	}
}
func TestRejectParameters(t *testing.T) {
	for key, value := range map[string]int{"workers": 0, "delayMS": 101, "source": 1} {
		if _, err := Source("worker-pool", "minimal", map[string]int{key: value}); err == nil {
			t.Fatal("invalid parameter accepted", key)
		}
	}
}

func TestBrowserCatalogMatchesEmbedded(t *testing.T) {
	data, err := os.ReadFile("../../web/public/labs.json")
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(data, catalog) {
		t.Fatal("browser catalog differs from embedded catalog")
	}
}
