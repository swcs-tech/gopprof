LOW_MEMORY ?= 0
GO_BUILD = go build
ifeq ($(LOW_MEMORY),1)
GO_BUILD = GOMAXPROCS=2 go build -p=1
endif

.PHONY: test integration check build wasm web dev tui app mygo sandbox vercel
build:
	$(GO_BUILD) -o bin/gofunc$(shell go env GOEXE) ./cmd/gofunc
wasm:
	mkdir -p web/public
	GOOS=js GOARCH=wasm $(GO_BUILD) -trimpath -ldflags="-s -w" -o web/public/trace.wasm ./cmd/tracewasm
	cp "$$(go env GOROOT)/lib/wasm/wasm_exec.js" web/public/wasm_exec.js
web: wasm
	bun run build
dev: build web
	./bin/gofunc serve
tui: build
	bun run tui
app: build
	./bin/gofunc$(shell go env GOEXE) app
mygo:
	go tool mygo build -version "$(shell git describe --tags --always)"
sandbox:
	docker build -f Dockerfile.sandbox -t gofunc-sandbox:local .
test:
	go test -race ./...
integration:
	go test -tags=integration -v ./...
check: test integration
	go vet ./...
	go tool mygo vet ./cmd/gofunc
	bun run check:tui
	bun test tui/app.test.tsx web/src/model.test.ts
	bun run build

vercel: web
	bun run scripts/package-vercel.ts
