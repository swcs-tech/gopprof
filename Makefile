LOW_MEMORY ?= 0
GO_BUILD = go build
ifeq ($(LOW_MEMORY),1)
GO_BUILD = GOMAXPROCS=2 go build -p=1
endif

.PHONY: test integration check build tui app mygo
build:
	$(GO_BUILD) -o bin/gofunc$(shell go env GOEXE) ./cmd/gofunc
tui: build
	bun run tui
app: build
	./bin/gofunc$(shell go env GOEXE) app
mygo:
	go tool mygo build -version "$(shell git describe --tags --always)"
test:
	go test -race ./...
integration:
	go test -tags=integration -v ./...
check: test integration
	go vet ./...
	go tool mygo vet ./cmd/gofunc
	bun run check:tui
	bun run check
	bun run test
