// Package server turns a lab or a project into an experiment run, the way
// the CLI, the native lab and the MCP server ask for one.
package server

import (
	"context"
	"errors"

	"github.com/atharvamhaske/gofunc/internal/experiment"
	"github.com/atharvamhaske/gofunc/internal/labs"
)

type RunRequest struct {
	experiment.Request
	Lab     string         `json:"lab,omitempty"`
	Variant string         `json:"variant,omitempty"`
	Params  map[string]int `json:"params,omitempty"`
}

func Execute(ctx context.Context, req RunRequest) (*experiment.Report, error) {
	if req.Lab != "" {
		if req.Source != "" || req.Dir != "" {
			return nil, errors.New("lab cannot be combined with source or directory")
		}
		source, err := labs.Source(req.Lab, req.Variant, req.Params)
		if err != nil {
			return nil, err
		}
		req.Source = source
	}
	return experiment.Run(ctx, req.Request)
}
