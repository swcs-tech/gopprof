package main

import (
	_ "embed"
	"errors"
	"flag"
	"fmt"
	"html/template"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"

	"github.com/atharvamhaske/gofunc/internal/experiment"
)

//go:embed viewer.html
var viewerHTML string

type captureView struct {
	Name   string
	Report *experiment.Report
}

func openCapture(args []string) error {
	fs := flag.NewFlagSet("open", flag.ContinueOnError)
	output := fs.String("out", "", "write a standalone HTML dashboard without launching a browser")
	if err := fs.Parse(args); err != nil {
		return err
	}
	if fs.NArg() != 1 {
		return errors.New("usage: gofunc open [-out viewer.html] capture.json")
	}
	path := fs.Arg(0)
	report, err := readCapture(path)
	if err != nil {
		return err
	}
	return showCaptures(*output, []captureView{{filepath.Base(path), report}})
}

func showCaptures(output string, views []captureView) error {
	tpl, err := template.New("capture").Parse(viewerHTML)
	if err != nil {
		return err
	}
	var f *os.File
	if output == "" {
		f, err = os.CreateTemp("", "gofunc-capture-*.html")
	} else {
		f, err = os.OpenFile(output, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	}
	if err != nil {
		return err
	}
	// Binary artifacts duplicate the parsed data and are unnecessary in the viewer.
	for i, v := range views {
		r := *v.Report
		r.Artifacts = nil
		views[i].Report = &r
	}
	err = tpl.Execute(f, views)
	closeErr := f.Close()
	if err = errors.Join(err, closeErr); err != nil {
		_ = os.Remove(f.Name())
		return err
	}
	fmt.Fprintln(os.Stderr, "Capture dashboard:", f.Name())
	if output != "" {
		return nil
	}
	return launchBrowser(f.Name())
}

func launchBrowser(target string) error {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.Command("open", target)
	case "linux":
		cmd = exec.Command("xdg-open", target)
	default:
		return errors.New("open the printed dashboard location in your browser")
	}
	if err := cmd.Run(); err != nil {
		return fmt.Errorf("browser launch failed; open the printed location in your browser: %w", err)
	}
	return nil
}
