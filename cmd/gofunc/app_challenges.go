package main

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
)

//go:embed challenges.json
var challengesJSON []byte

type challengeItem struct {
	ID       string `json:"id"`
	Title    string `json:"title"`
	Path     string `json:"path"`
	URL      string `json:"url"`
	Track    string `json:"track"`
	Category string `json:"category"`
}

var allChallenges = func() []challengeItem {
	var items []challengeItem
	if err := json.Unmarshal(challengesJSON, &items); err != nil {
		panic(fmt.Sprintf("parse challenges.json: %v", err))
	}
	return items
}()

func challengesForTrack(track string) []challengeItem {
	var out []challengeItem
	for _, c := range allChallenges {
		if c.Track == track {
			out = append(out, c)
		}
	}
	return out
}

func challengeShortID(c challengeItem) string {
	id := strings.TrimPrefix(c.ID, "fly-")
	return strings.TrimPrefix(id, "kata-")
}

func challengePartID(c challengeItem) string {
	if _, rest, ok := strings.Cut(c.ID, "-"); ok {
		return rest
	}
	return c.ID
}

func (l *labWindow) challengesTabView() {
	flyCount := len(challengesForTrack("Fly.io"))
	kataCount := len(challengesForTrack("go-kata"))

	ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(16))).Children(func() {
		// Header matching challenges.tsx
		ui.Column().Style(s.Of(s.MaxWidth(640), s.Gap(6))).Children(func() {
			ui.Text("Practice with Go challenges").Style(s.Of(s.FontSize(22), s.FontWeight(s.Medium)))
			ui.Text("Choose an exercise, work on it locally, then inspect its runtime behavior in gofunc. Fly.io covers distributed systems. Go Katas focuses on Go language exercises.").
				Style(s.Of(s.FontSize(14), s.TextColor(colorNavText)))
		})

		// Track toggle group + Find an exercise search button
		ui.Row().Style(s.Of(
			s.Width(s.Fill), s.Align(s.Center), s.Wrap(true), s.Gap(12),
			s.Padding(0, 0, 14, 0), s.BorderWidth(0, 0, 1, 0), s.BorderColor(colorCardBorder),
		)).Children(func() {
			ui.Row().Style(s.Of(
				s.Padding(4), s.Radius(8), s.Gap(4), s.Background(colorBannerBg),
			)).Children(func() {
				l.challengeTrackButton("Fly.io", flyCount)
				l.challengeTrackButton("go-kata", kataCount)
			})

			ui.Spacer()

			ui.ButtonBase().Label("Find an exercise").OnClick(func() {
				l.challengeQuery.Set("")
				l.challengeSearchOpen.Set(true)
			}).Style(s.Of(
				s.MinHeight(38), s.MinWidth(240), s.Padding(6, 12), s.Radius(8), s.Gap(10), s.Align(s.Center),
				s.Background(colorBannerBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
				s.Hover(s.Background(colorMainBg)),
			)).Children(func() {
				ui.Icon(iconSearch).Style(s.Of(s.Width(15), s.Height(15), s.TextColor(colorNavText)))
				ui.Text("Find an exercise").Style(s.Of(s.Grow(1), s.FontSize(13), s.TextColor(colorNavText)))
				ui.Box().Style(s.Of(
					s.Padding(2, 6), s.Radius(4),
					s.Background(colorMainBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
				)).Children(func() {
					ui.Text("Ctrl K").Style(s.Of(s.FontSize(11), s.TextColor(colorMutedLabel)))
				})
			})
		})

		// Track attribution line
		ui.Text(func() string {
			if l.challengeTrack.Get() == "Fly.io" {
				return "Gossip Glomers by Fly.io and Kyle Kingsbury. Validate Go nodes with Maelstrom."
			}
			return "Go Katas by MedUnes. Practice idiomatic Go with the upstream exercises (MIT license)."
		}).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))

		// Master-detail exercises layout
		ui.Row().Style(s.Of(s.Width(s.Fill), s.Gap(20), s.Align(s.Start))).Children(func() {
			// Exercise list navigation rail
			ui.Box().Style(s.Of(
				s.Width(270), s.MaxHeight(540), s.Padding(6), s.Radius(8), s.NoShrink(true),
				s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Overflow(s.Scroll),
			)).Children(func() {
				ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(4))).Children(func() {
					ui.Dynamic(func() {
						track := l.challengeTrack.Get()
						selected := l.challengeSelectedID.Get()
						visible := challengesForTrack(track)
						activeID := selected
						found := false
						for _, item := range visible {
							if item.ID == activeID {
								found = true
								break
							}
						}
						if !found && len(visible) > 0 {
							activeID = visible[0].ID
						}

						if len(visible) == 0 {
							ui.Text("No matching exercises. Try a different title or category.").
								Style(s.Of(s.Padding(16, 12), s.FontSize(13), s.TextColor(colorNavText)))
							return
						}

						for _, c := range visible {
							item := c
							isCurrent := item.ID == activeID
							ui.ButtonBase().Label(item.Title).OnClick(func() {
								l.challengeSelectedID.Set(item.ID)
							}).Style(s.Of(
								s.Width(s.Fill), s.Padding(9, 12), s.Radius(6),
								s.Dynamic(func() s.Attr {
									if isCurrent {
										return s.Of(
											s.Background(s.LightDark(s.Hex("#eff6ff"), s.RGBA(59, 130, 246, 0.12))),
											s.TextColor(s.LightDark(s.Hex("#1d4ed8"), s.Hex("#93c5fd"))),
										)
									}
									return s.Of(s.Hover(s.Background(colorNavHover)))
								}),
							)).Children(func() {
								ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(2))).Children(func() {
									ui.Textf("%s · %s", challengeShortID(item), item.Category).
										Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
									ui.Text(item.Title).
										Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium)))
								})
							})
						}
					})
				})
			})

			// Active exercise detail card
			ui.Column().Style(s.Of(
				s.Grow(1), s.Padding(20), s.Radius(8), s.Gap(12),
				s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Background(colorMainBg),
			)).Children(func() {
				ui.Dynamic(func() {
					track := l.challengeTrack.Get()
					selected := l.challengeSelectedID.Get()
					visible := challengesForTrack(track)
					if len(visible) == 0 {
						return
					}
					current := visible[0]
					for _, item := range visible {
						if item.ID == selected {
							current = item
							break
						}
					}

					ui.Textf("%s / %s", current.Track, challengePartID(current)).
						Style(s.Of(s.FontSize(11), s.FontWeight(s.Medium), s.TextColor(colorNavText)))
					ui.Text(current.Title).Style(s.Of(s.FontSize(22), s.FontWeight(s.Medium)))

					desc := fmt.Sprintf("Practice %s in your local checkout. Read the exercise requirements, implement your solution, and run its tests.", strings.ToLower(current.Category))
					if track == "Fly.io" {
						desc = fmt.Sprintf("Practice %s by implementing a Go node. Read the specification for the required behavior and validation command.", strings.ToLower(current.Category))
					}
					ui.Text(desc).Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))

					l.externalLinkButton("Read the original challenge", current.URL)

					if track == "Fly.io" {
						ui.Text("Build and validate locally").Style(s.Of(s.Padding(6, 0, 0, 0), s.FontSize(14), s.FontWeight(s.Medium)))
						for i, step := range []string{
							"Follow the Echo setup guide to install Maelstrom, Java, Graphviz, and gnuplot.",
							"Implement this stage in Go. Keep protocol messages on stdout and diagnostics on stderr.",
							"Build your node and run the evaluation command from this challenge's specification.",
							"Inspect Maelstrom's results for failures, consistency violations, and the stage's performance targets.",
						} {
							ui.Textf("%d. %s", i+1, step).Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))
						}

						l.externalLinkButton("Open the Go and Maelstrom setup guide", "https://fly.io/dist-sys/1/")

						ui.Text("Inspect with gofunc").Style(s.Of(s.Padding(6, 0, 0, 0), s.FontSize(14), s.FontWeight(s.Medium)))
						ui.Text("Capture a Go runtime trace or pprof profile from each instrumented node, then import those artifacts. Use the Distributed view to correlate explicit request IDs.").
							Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))

						ui.Box().Style(s.Of(s.Width(s.Fill), s.Padding(12), s.Radius(6), s.Background(colorBannerBg))).Children(func() {
							ui.Text("These are local Maelstrom exercises. The editor's Run button does not launch a cluster or grade these challenges. Maelstrom result files are not Go runtime traces.").
								Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))
						})
					} else {
						ui.Text("Work on the exercise").Style(s.Of(s.Padding(6, 0, 0, 0), s.FontSize(14), s.FontWeight(s.Medium)))
						for i, step := range []string{
							"Clone the upstream repository and open the selected exercise directory.",
							"Read its README for the requirements and edit your local solution.",
							"Run its tests, then inspect races or capture a runtime trace with the controls below.",
						} {
							ui.Textf("%d. %s", i+1, step).Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))
						}

						snippet := fmt.Sprintf("git clone https://github.com/MedUnes/go-kata.git\ncd go-kata\ngo test -race ./%s", current.Path)
						ui.Column().Style(s.Of(
							s.Width(s.Fill), s.Radius(8), s.BorderWidth(1), s.BorderColor(colorCardBorder),
							s.Background(colorBannerBg), s.Overflow(s.Clip),
						)).Children(func() {
							ui.Row().Style(s.Of(
								s.Width(s.Fill), s.Padding(6, 12), s.Align(s.Center),
								s.BorderWidth(0, 0, 1, 0), s.BorderColor(colorCardBorder),
							)).Children(func() {
								ui.Icon(iconTerminal).Style(s.Of(s.Width(13), s.Height(13), s.TextColor(colorNavText)))
								ui.Text("Terminal").Style(s.Of(s.Padding(0, 0, 0, 6), s.FontSize(12), s.FontWeight(s.Medium), s.TextColor(colorNavText)))
								ui.Spacer()
								ui.ButtonBase().Label("Copy command").OnClick(func() {
									l.copySnippet(ui.Current(), snippet)
								}).Style(s.Of(
									s.Padding(3, 8), s.Radius(6), s.Gap(4), s.Hover(s.Background(colorNavHover)),
								)).Children(func() {
									ui.Icon(iconCopy).Style(s.Of(s.Width(12), s.Height(12), s.TextColor(colorNavText)))
									ui.Text("Copy").Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
								})
							})
							ui.Box().Style(s.Of(s.Width(s.Fill), s.Padding(10, 12))).Children(func() {
								ui.Text(snippet).Style(s.Of(s.Font("monospace"), s.FontSize(12))).Selectable()
							})
						})

						ui.Text("Local go-kata repository root").Style(s.Of(s.FontSize(12), s.FontWeight(s.Medium)))
						ui.Row().Style(s.Of(s.Width(s.Fill), s.Gap(8), s.Align(s.Center))).Children(func() {
							ui.TextInput(l.repoDir).Placeholder("D:\\path\\to\\go-kata").Label("Local go-kata repository root").
								Style(s.Of(s.Grow(1), s.FontSize(13)))
							ui.Button("Browse…").OnClick(func() { l.browseRepository(ui.Current()) })
						})

						ui.Row().Style(s.Of(s.Gap(8), s.Wrap(true))).Children(func() {
							ui.ButtonBase().Label("Prepare race check").
								Disabled(func() bool { return strings.TrimSpace(l.repoDir.Get()) == "" }).
								OnClick(func() { l.prepareChallenge(current.Path, false) }).
								Style(s.Of(
									s.Padding(7, 12), s.Radius(6),
									s.Background(colorBannerBtnBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
									s.Hover(s.Background(colorNavHover)),
								)).
								Children(func() {
									ui.Text("Prepare race check").Style(s.Of(s.FontSize(12), s.FontWeight(s.Medium)))
								})

							ui.ButtonBase().Label("Prepare test trace").
								Disabled(func() bool { return strings.TrimSpace(l.repoDir.Get()) == "" }).
								OnClick(func() { l.prepareChallenge(current.Path, true) }).
								Style(s.Of(
									s.Padding(7, 12), s.Radius(6),
									s.Background(colorBannerBtnBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
									s.Hover(s.Background(colorNavHover)),
								)).
								Children(func() {
									ui.Text("Prepare test trace").Style(s.Of(s.FontSize(12), s.FontWeight(s.Medium)))
								})
						})

						ui.Text("This opens Repository with the selected test command. Review it, then run.").
							Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))
					}
				})
			})
		})
	})
}

func (l *labWindow) challengeTrackButton(track string, count int) {
	ui.ButtonBase().Label(track).OnClick(func() {
		l.challengeTrack.Set(track)
		list := challengesForTrack(track)
		if len(list) > 0 {
			l.challengeSelectedID.Set(list[0].ID)
		}
	}).Style(s.Of(
		s.MinHeight(34), s.Padding(5, 12), s.Radius(6), s.Gap(6), s.Align(s.Center),
		s.Dynamic(func() s.Attr {
			if l.challengeTrack.Get() == track {
				return s.Of(s.Background(colorNavActiveBg), s.TextColor(colorNavActiveTxt))
			}
			return s.Of(s.TextColor(colorNavText), s.Hover(s.Background(colorNavHover)))
		}),
	)).Children(func() {
		ui.Text(track).Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium)))
		ui.Textf("%d", count).Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
	})
}

func (l *labWindow) externalLinkButton(label, url string) {
	ui.ButtonBase().Label(label).OnClick(func() {
		if url != "" {
			if c := ui.Current(); c != nil {
				c.OpenURL(url)
			}
		}
	}).Style(s.Of(
		s.Padding(6, 12), s.Radius(6), s.Gap(6), s.Align(s.Center),
		s.Background(colorBannerBtnBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
		s.Hover(s.Background(colorNavHover)),
	)).Children(func() {
		ui.Text(label).Style(s.Of(s.FontSize(12), s.FontWeight(s.Medium)))
		ui.Icon(iconArrowUpRight).Style(s.Of(s.Width(14), s.Height(14), s.TextColor(colorNavText)))
	})
}

func (l *labWindow) prepareChallenge(exercisePath string, trace bool) {
	args := []string{"go", "test"}
	if !trace {
		args = append(args, "-race")
	}
	args = append(args, "./"+exercisePath)
	encoded, err := json.Marshal(args)
	if err == nil {
		l.repoCommand.Set(string(encoded))
	}
	l.repoEntry.Set(".")
	if trace {
		l.setMode("trace")
	} else {
		l.setMode("run")
	}
	l.activeView.Set(viewRepository)
}

func (l *labWindow) challengeSearchDialog() {
	ui.Dialog(l.challengeSearchOpen, func(panel ui.Element) {
		panel.Style(s.Of(s.Width(540), s.Padding(0), s.Radius(12), s.Overflow(s.Clip)))

		// Search input row
		ui.Row().Style(s.Of(
			s.Width(s.Fill), s.Padding(10, 14), s.Gap(10), s.Align(s.Center),
			s.BorderWidth(0, 0, 1, 0), s.BorderColor(colorCardBorder),
		)).Children(func() {
			ui.Icon(iconSearch).Style(s.Of(s.Width(17), s.Height(17), s.TextColor(colorNavText)))
			ui.TextInput(l.challengeQuery).
				Placeholder("Search all exercises...").
				Label("Search all exercises").
				Style(s.Of(s.Grow(1), s.FontSize(14)))
			ui.ButtonBase().Label("Close exercise search").OnClick(func() {
				l.challengeSearchOpen.Set(false)
			}).Style(s.Of(
				s.Padding(3, 8), s.Radius(4), s.BorderWidth(1), s.BorderColor(colorCardBorder),
				s.Hover(s.Background(colorNavHover)),
			)).Children(func() {
				ui.Text("Esc").Style(s.Of(s.FontSize(10), s.TextColor(colorNavText)))
			})
		})

		// Matching exercises list
		ui.ScrollView().Style(s.Of(s.Width(s.Fill), s.MaxHeight(340))).Children(func() {
			ui.Column().Style(s.Of(s.Width(s.Fill), s.Padding(8), s.Gap(4))).Children(func() {
				ui.Dynamic(func() {
					q := strings.ToLower(strings.TrimSpace(l.challengeQuery.Get()))
					var matches []challengeItem
					for _, item := range allChallenges {
						hay := strings.ToLower(item.Title + " " + item.Category + " " + item.Track + " " + item.ID)
						if q == "" || strings.Contains(hay, q) {
							matches = append(matches, item)
						}
					}
					if len(matches) == 0 {
						ui.Text("No exercises found. Try a title, track, or category.").
							Style(s.Of(s.Padding(24, 16), s.FontSize(13), s.TextColor(colorNavText), s.TextAlign(s.Center)))
						return
					}
					for _, c := range matches {
						item := c
						ui.ButtonBase().Label(item.Title).OnClick(func() {
							l.challengeTrack.Set(item.Track)
							l.challengeSelectedID.Set(item.ID)
							l.challengeSearchOpen.Set(false)
						}).Style(s.Of(
							s.Width(s.Fill), s.Padding(8, 12), s.Radius(8), s.Gap(12), s.Align(s.Center),
							s.Hover(s.Background(colorNavHover)),
						)).Children(func() {
							ui.Column().Style(s.Of(s.Grow(1), s.Gap(2))).Children(func() {
								ui.Text(item.Title).Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium)))
								ui.Text(item.Category).Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
							})
							ui.Textf("%s · %s", item.Track, challengePartID(item)).
								Style(s.Of(s.FontSize(11), s.TextColor(colorNavText), s.NoShrink(true)))
						})
					}
				})
			})
		})

		// Footer hints
		ui.Row().Style(s.Of(
			s.Width(s.Fill), s.Padding(8, 14), s.Gap(16), s.Background(colorBannerBg),
			s.BorderWidth(1, 0, 0, 0), s.BorderColor(colorCardBorder),
		)).Children(func() {
			ui.Text("↑ ↓ Navigate").Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
			ui.Text("Enter Open exercise").Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
		})
	})
}

func (l *labWindow) copySnippet(c *ui.Context, text string) {
	if c == nil || text == "" {
		return
	}
	c.Clipboard().SetText(text)
	l.copied.Set(true)
	go func() {
		time.Sleep(1500 * time.Millisecond)
		c.Post(func() { l.copied.Set(false) })
	}()
}

// toolEvidenceView maps web/src/tooling.tsx <ToolEvidence /> 1:1.
func (l *labWindow) toolEvidenceView() {
	ui.Dynamic(func() {
		r := l.report.Get()
		if r == nil {
			return
		}
		ui.Column().Style(s.Of(s.Width(s.Fill), s.Padding(6, 0, 0, 0), s.Gap(10))).Children(func() {
			if rawMetrics := r.Artifacts["metrics.json"]; len(rawMetrics) > 0 {
				var rows []map[string]any
				if err := json.Unmarshal(rawMetrics, &rows); err == nil && len(rows) > 0 {
					ui.Textf("Runtime metric snapshot · %d metrics", len(rows)).
						Style(s.Of(s.FontSize(14), s.FontWeight(s.Semibold)))
					ui.Box().Style(s.Of(s.Width(s.Fill), s.Padding(10, 12), s.Radius(8), s.Background(colorBannerBg))).Children(func() {
						ui.Text("Values describe the instrumented process at collection time. Cumulative values include runtime startup and collection overhead. Histogram bounds are strings to preserve infinity.").
							Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
					})
					ui.Box().Style(s.Of(
						s.Width(s.Fill), s.MaxHeight(260), s.Padding(8), s.Radius(8),
						s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Overflow(s.Scroll),
					)).Children(func() {
						ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(4))).Children(func() {
							for _, row := range rows {
								l.metricSnapshotRow(row)
							}
						})
					})
				}
			}

			if inv := string(r.Artifacts[".gofunc-tools/toolexec.jsonl"]); inv != "" {
				l.toolOutputBlock("Observed tool invocations", inv)
			}
			if cov := string(r.Artifacts["coverage.out"]); cov != "" {
				l.toolOutputBlock("Atomic statement coverage", cov)
			}

			cmdJSON := "[]"
			if encoded, err := json.Marshal(r.Command); err == nil {
				cmdJSON = string(encoded)
			}
			l.toolOutputBlock("Executed command", cmdJSON)

			out := r.Output
			if out == "" {
				out = "No console output."
			}
			l.toolOutputBlock("Tool output", out)

			if r.Error != "" {
				l.noticeBanner(r.Error, true)
			}
		})
	})
}

func (l *labWindow) metricSnapshotRow(row map[string]any) {
	open := ui.NewSignal(false)
	name := fmt.Sprint(row["name"])
	val := fmt.Sprint(row["value"])
	if fmt.Sprint(row["kind"]) == "histogram" {
		val = "histogram"
	}
	desc := fmt.Sprint(row["description"])
	pretty, _ := json.MarshalIndent(row, "", "  ")

	co := ui.CollapsibleBase(open)
	co.Trigger.Label(name).Style(s.Of(
		s.Width(s.Fill), s.Padding(5, 8), s.Radius(6), s.Gap(8), s.Align(s.Center),
		s.Hover(s.Background(colorNavHover)),
	)).Children(func() {
		ui.Icon(func() *ui.SVG {
			if open.Get() {
				return iconChevronDown
			}
			return iconChevronRight
		}).Style(s.Of(s.Width(12), s.Height(12), s.TextColor(colorNavText)))
		ui.Text(name).Style(s.Of(s.Font("monospace"), s.FontSize(12), s.FontWeight(s.Medium)))
		ui.Text("· "+val).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
	})
	co.Panel(func(panel ui.Element) {
		panel.Style(s.Of(s.Width(s.Fill), s.Padding(4, 12, 8, 22), s.Gap(6)))
		if desc != "" && desc != "<nil>" {
			ui.Text(desc).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
		}
		l.toolPreBox(string(pretty))
	})
}

func (l *labWindow) toolOutputBlock(title, content string) {
	ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(4))).Children(func() {
		ui.Text(title).Style(s.Of(s.FontSize(13), s.FontWeight(s.Semibold)))
		l.toolPreBox(content)
	})
}

func (l *labWindow) toolPreBox(content string) {
	ui.Box().Style(s.Of(
		s.Width(s.Fill), s.MaxHeight(220), s.Padding(10, 12), s.Radius(8),
		s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Background(colorBannerBg), s.Overflow(s.Scroll),
	)).Children(func() {
		ui.Text(content).Style(s.Of(s.Font("monospace"), s.FontSize(11))).Selectable()
	})
}
