//go:build js && wasm

package main

import (
	"encoding/json"
	"github.com/atharvamhaske/gofunc/internal/analysis"
	"syscall/js"
)

func main() {
	parse := js.FuncOf(func(this js.Value, args []js.Value) any {
		if len(args) != 2 {
			return `{"error":"expected artifact type and bytes"}`
		}
		if args[1].Get("byteLength").Int() > analysis.MaxArtifactBytes {
			return `{"error":"artifact exceeds 64 MiB limit"}`
		}
		data := make([]byte, args[1].Get("byteLength").Int())
		js.CopyBytesToGo(data, args[1])
		var result any
		var err error
		if args[0].String() == "trace" {
			result, err = analysis.ParseTrace(data)
		} else {
			result, err = analysis.ParseProfile(data)
		}
		if err != nil {
			result = map[string]string{"error": err.Error()}
		}
		encoded, err := json.Marshal(result)
		if err != nil {
			return `{"error":"cannot serialize artifact"}`
		}
		return string(encoded)
	})
	js.Global().Set("gofuncParse", parse)
	select {}
}
