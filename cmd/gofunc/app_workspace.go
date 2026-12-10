package main

import (
	"fmt"
	"time"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
	"github.com/egoist/mygo/ui/editor"
)

func (l *labWindow) workspaceView() {
	ui.Column().Style(s.Of(s.Width(s.Fill), s.Height(s.Fill), s.Padding(12, 24, 14, 24), s.Gap(10))).Children(func() {
		l.workspaceTopbar()
		ui.Show(func() bool { return l.activeView.Get() != viewChallenges }, l.workspaceControlBar)
		l.workspaceNotices()

		// Main split workbench: full-width observation pane for Challenges,
		// split editor + observation pane otherwise.
		ui.Box().Style(s.Of(
			s.Grow(1), s.Width(s.Fill), s.MinHeight(240), s.Radius(10),
			s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Overflow(s.Clip),
		)).Children(func() {
			ui.Show(func() bool { return l.activeView.Get() == viewChallenges }, l.observationPane, func() {
				ui.SplitPercent(l.editorShare, l.sourcePane, l.observationPane).
					Reset(58).
					Limits(ui.SplitLimits{FirstMin: 240, SecondMin: 280}).
					Style(s.Of(s.Width(s.Fill), s.Height(s.Fill)))
			})
		})

		ui.Show(func() bool { return l.activeView.Get() != viewChallenges }, l.consolePanel)
	})
}

func (l *labWindow) workspaceTopbar() {
	ui.Row().Style(s.Of(s.Width(s.Fill), s.MinHeight(38), s.Align(s.Center), s.Gap(12), s.NoShrink(true))).Children(func() {
		ui.Text(func() string {
			if l.activeView.Get() == viewChallenges {
				return "Challenges"
			}
			if item, ok := l.currentLab(); ok {
				return item.Title
			}
			if n := l.name.Get(); n != "" {
				return n
			}
			return "Scratch experiment"
		}).Style(s.Of(s.FontSize(16), s.FontWeight(s.Medium), s.SingleLine(true)))

		ui.Spacer()

		ui.Show(func() bool { return l.report.Get() != nil }, func() {
			ui.ButtonBase().Label("Export").OnClick(func() { l.exportReport(ui.Current()) }).
				Style(s.Of(
					s.Padding(6, 12), s.Radius(8), s.Gap(6),
					s.Background(colorBannerBtnBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
					s.Hover(s.Background(colorNavHover)),
				)).
				Children(func() {
					ui.Icon(iconDownload).Style(s.Of(s.Width(14), s.Height(14), s.TextColor(colorNavText)))
					ui.Text("Export").Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium)))
				})
		})
	})
}

func (l *labWindow) workspaceControlBar() {
	ui.Row().Style(s.Of(s.Width(s.Fill), s.Align(s.Center), s.Gap(12), s.Wrap(true), s.NoShrink(true))).Children(func() {
		// Variant switcher when a curated pattern lab is active.
		ui.Show(func() bool { return l.selectedLab.Get() != "" }, func() {
			ui.Row().Style(s.Of(
				s.Padding(3), s.Radius(8), s.Gap(2), s.Background(colorBannerBg),
				s.BorderWidth(1), s.BorderColor(colorCardBorder), s.NoShrink(true),
			)).Children(func() {
				for _, v := range []struct{ key, label string }{
					{"minimal", "Minimal"},
					{"production", "Realistic"},
					{"broken", "Broken"},
				} {
					variant := v
					ui.ButtonBase().Label(variant.label).OnClick(func() { l.switchVariant(variant.key) }).
						Style(s.Of(
							s.Padding(5, 10), s.Radius(6), s.Gap(6),
							s.Dynamic(func() s.Attr {
								if l.variant.Get() == variant.key {
									return s.Of(s.Background(colorNavActiveBg), s.TextColor(colorNavActiveTxt))
								}
								return s.Of(s.TextColor(colorNavText), s.Hover(s.Background(colorNavHover)))
							}),
						)).
						Children(func() {
							ui.Icon(iconFlaskConical).Style(s.Of(s.Width(13), s.Height(13)))
							ui.Text(variant.label).Style(s.Of(s.FontSize(12), s.FontWeight(s.Medium)))
						})
				}
			})
		})

		// Tool selector
		ui.Row().Style(s.Of(s.Align(s.Center), s.Gap(6), s.NoShrink(true))).Children(func() {
			ui.Text("Tool").Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
			l.compactSelect(l.modeLabel, "Tool", func() []string {
				opts := make([]string, len(allToolModes))
				for i, m := range allToolModes {
					opts[i] = modeOptionLabel(m)
				}
				return opts
			}(), func(chosen string) {
				l.mode.Set(modeOptionValue(chosen))
			})
		})

		// GOMAXPROCS (P) selector
		ui.Row().Style(s.Of(s.Align(s.Center), s.Gap(6), s.NoShrink(true))).Children(func() {
			ui.Text("P").Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
			l.compactSelect(l.procsLabel, "GOMAXPROCS", []string{"1", "2", "4", "8"}, nil)
		})

		// GOGC selector
		ui.Row().Style(s.Of(s.Align(s.Center), s.Gap(6), s.NoShrink(true))).Children(func() {
			ui.Text("GOGC").Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
			l.compactSelect(l.gogcLabel, "GOGC", []string{"20", "100", "500"}, nil)
		})

		ui.Spacer()

		// Run / Stop primary action button
		ui.Show(l.busy, func() {
			ui.ButtonBase().Label("Stop experiment").OnClick(l.stopExperiment).
				Style(s.Of(
					s.Padding(8, 16), s.Radius(8), s.Gap(8), s.NoShrink(true),
					s.Background(s.LightDark(s.Hex("#eff6ff"), s.RGBA(37, 99, 235, 0.16))),
					s.BorderWidth(1), s.BorderColor(s.LightDark(s.Hex("#93c5fd"), s.Hex("#1d4ed8"))),
					s.TextColor(s.LightDark(s.Hex("#1d4ed8"), s.Hex("#93c5fd"))),
				)).
				Children(func() {
					ui.Icon(iconSquare).Style(s.Of(s.Width(13), s.Height(13)))
					ui.Text("Stop experiment").Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium)))
				})
		}, func() {
			ui.ButtonBase().Label("Run experiment").OnClick(func() { l.runExperiment(ui.Current(), nil) }).
				Style(s.Of(
					s.Padding(8, 16), s.Radius(8), s.Gap(10), s.NoShrink(true),
					s.Background(colorBrandBlue), s.TextColor(s.Hex("#ffffff")),
					s.Hover(s.Background(colorBrandBlueHov)),
				)).
				Children(func() {
					ui.Icon(iconPlay).Style(s.Of(s.Width(14), s.Height(14), s.TextColor(s.Hex("#ffffff"))))
					ui.Text("Run experiment").Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium), s.TextColor(s.Hex("#ffffff"))))
					ui.Text("Ctrl ↵").Style(s.Of(s.FontSize(11), s.TextColor(s.RGBA(255, 255, 255, 0.72))))
				})
		})
	})
}

func (l *labWindow) compactSelect(selected *ui.Signal[string], label string, options []string, onChoose func(string)) {
	sel := ui.SelectBase(selected)
	sel.Trigger.Label(label).Style(s.Of(
		s.Padding(5, 10), s.Radius(6), s.Gap(6), s.NoShrink(true),
		s.Background(colorBannerBtnBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
		s.Hover(s.Background(colorNavHover)),
	)).Children(func() {
		ui.Text(selected).Style(s.Of(s.FontSize(12), s.SingleLine(true)))
		ui.Icon(iconChevronDown).Style(s.Of(s.Width(13), s.Height(13), s.TextColor(colorNavText)))
	})
	sel.Popup(func(panel ui.Element) {
		panel.Style(s.Of(
			s.Padding(4), s.Radius(10), s.MinWidth(130), s.MaxHeight(260), s.Overflow(s.Scroll),
			s.Background(colorMainBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
		))
		for _, opt := range options {
			option := opt
			item := sel.Item(option).Label(option).Style(s.Of(
				s.Width(s.Fill), s.Padding(6, 8), s.Radius(6), s.Gap(8), s.Align(s.Center),
				s.Hover(s.Background(colorNavHover)),
			))
			if onChoose != nil {
				item.OnClick(func() { onChoose(option) })
			}
			item.Children(func() {
				ui.Box().Style(s.Of(s.Width(14), s.Height(14), s.Align(s.Center), s.Justify(s.Center))).Children(func() {
					ui.Show(func() bool { return selected.Get() == option }, func() {
						ui.Icon(iconCheck).Style(s.Of(s.Width(13), s.Height(13), s.TextColor(colorBrandBlue)))
					})
				})
				ui.Text(option).Style(s.Of(s.FontSize(12), s.SingleLine(true)))
			})
		}
	})
}

func (l *labWindow) workspaceNotices() {
	ui.Show(l.busy, func() {
		l.noticeBanner("Collecting evidence from the real toolchain…", false)
	})
	ui.Show(func() bool { return l.notice.Get() != "" }, func() {
		ui.Row().Style(s.Of(
			s.Width(s.Fill), s.Padding(10, 14), s.Radius(8), s.Gap(10), s.Align(s.Center),
			s.Background(colorBannerBg), s.BorderWidth(1), s.BorderColor(colorCardBorder), s.NoShrink(true),
		)).Children(func() {
			ui.Icon(iconCircleHelp).Style(s.Of(s.Width(16), s.Height(16), s.TextColor(colorBrandBlue)))
			ui.Text(l.notice).Style(s.Of(s.Grow(1), s.FontSize(13)))
			ui.ButtonBase().Label("Dismiss notification").OnClick(func() { l.notice.Set("") }).
				Style(s.Of(s.Width(24), s.Height(24), s.Radius(6), s.Hover(s.Background(colorNavHover)))).
				Children(func() { ui.Icon(iconX).Style(s.Of(s.Width(14), s.Height(14), s.TextColor(colorNavText))) })
		})
	})
	ui.Show(func() bool {
		r := l.report.Get()
		_ = l.editorState.Version()
		return r != nil && r.Source == ""
	}, func() {
		l.noticeBanner("This capture has no attached source. The editor is a separate scratch program.", false)
	})
	ui.Show(func() bool {
		r := l.report.Get()
		_ = l.editorState.Version()
		return r != nil && r.Source != "" && r.Source != l.editorBuf.String()
	}, func() {
		l.noticeBanner("Source has changed since this capture. Run again to update the evidence.", false)
	})
}

func (l *labWindow) noticeBanner(msg string, isErr bool) {
	bg := colorBannerBg
	txt := colorNavText
	if isErr {
		bg = s.LightDark(s.Hex("#fef2f2"), s.RGBA(239, 68, 68, 0.14))
		txt = s.Palette.Danger
	}
	ui.Row().Style(s.Of(
		s.Width(s.Fill), s.Padding(8, 12), s.Radius(8), s.Gap(8), s.Align(s.Center),
		s.Background(bg), s.NoShrink(true),
	)).Children(func() {
		ui.Text(msg).Style(s.Of(s.FontSize(12), s.TextColor(txt)))
	})
}

func (l *labWindow) sourcePane() {
	ui.Column().Style(s.Of(s.Width(s.Fill), s.Height(s.Fill), s.Background(colorMainBg))).Children(func() {
		// Editor header: Go badge + main.go + Copy button
		ui.Row().Style(s.Of(
			s.Width(s.Fill), s.MinHeight(40), s.Padding(6, 12), s.Align(s.Center), s.Gap(8), s.NoShrink(true),
		)).Children(func() {
			ui.Image(iconGoBadge).Style(s.Of(s.Width(28), s.Height(11), s.NoShrink(true)))
			ui.Text("main.go").Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium)))
			ui.Spacer()
			ui.ButtonBase().Label("Copy source code").Tooltip("Copy source code").
				OnClick(func() { l.copySource(ui.Current()) }).
				Style(s.Of(s.Width(28), s.Height(28), s.Radius(6), s.Hover(s.Background(colorNavHover)))).
				Children(func() {
					ui.Icon(func() *ui.SVG {
						if l.copied.Get() {
							return iconCheck
						}
						return iconCopy
					}).Style(s.Of(s.Width(15), s.Height(15), s.Dynamic(func() s.Attr {
						if l.copied.Get() {
							return s.TextColor(colorBrandBlue)
						}
						return s.TextColor(colorNavText)
					})))
				})
		})

		// Native Go code editor
		editor.View(l.editorState).Style(s.Of(s.Grow(1), s.Width(s.Fill), s.MinHeight(120)))

		// Curated lab parameters when a lab is active
		ui.Show(func() bool { return l.selectedLab.Get() != "" }, func() {
			ui.Row().Style(s.Of(
				s.Width(s.Fill), s.Padding(8, 12), s.Gap(12), s.Wrap(true), s.Align(s.Center),
				s.BorderWidth(1, 0, 0, 0), s.BorderColor(colorCardBorder), s.NoShrink(true),
			)).Children(func() {
				l.paramField("jobs", l.paramJobs, 1, 64)
				l.paramField("workers", l.paramWorkers, 1, 64)
				l.paramField("buffer", l.paramBuffer, 0, 64)
				l.paramField("delayMS", l.paramDelayMS, 0, 100)
			})
		})

		// Collapsible "Predict the outcome" section
		ui.Column().Style(s.Of(
			s.Width(s.Fill), s.Padding(8, 12), s.BorderWidth(1, 0, 0, 0), s.BorderColor(colorCardBorder), s.NoShrink(true),
		)).Children(func() {
			co := ui.CollapsibleBase(l.predictOpen)
			co.Trigger.Label("Predict the outcome").Style(s.Of(
				s.Width(s.Fill), s.Padding(4, 2), s.Gap(8), s.Align(s.Center), s.Radius(6),
				s.Hover(s.Background(colorNavHover)),
			)).Children(func() {
				ui.Icon(iconCircleHelp).Style(s.Of(s.Width(14), s.Height(14), s.TextColor(colorNavText)))
				ui.Text("Predict the outcome").Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))
			})
			co.Panel(func(panel ui.Element) {
				panel.Style(s.Of(s.Width(s.Fill), s.Padding(8, 0, 2, 0)))
				ui.TextArea(l.prediction).
					Placeholder(func() string {
						if item, ok := l.currentLab(); ok && item.Question != "" {
							return item.Question
						}
						return "Which goroutine do you expect to block first?"
					}).
					Lines(2, 5).
					Style(s.Of(s.Width(s.Fill), s.FontSize(13)))
			})
		})
	})
}

func (l *labWindow) paramField(name string, sig *ui.Signal[string], minVal, maxVal int) {
	ui.Row().Style(s.Of(s.Align(s.Center), s.Gap(6), s.NoShrink(true))).Children(func() {
		ui.Text(name).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
		ui.TextInput(sig).
			OnSubmit(func() { l.applyParam(name, sig, minVal, maxVal) }).
			Label(name).
			Style(s.Of(s.Width(58), s.MinWidth(0), s.Padding(4, 8), s.FontSize(12))).
			OnFocus(func(focused bool) {
				if !focused {
					l.applyParam(name, sig, minVal, maxVal)
				}
			})
	})
}

func (l *labWindow) observationPane() {
	pane := ui.Column().Style(s.Of(s.Width(s.Fill), s.Height(s.Fill), s.Background(colorMainBg)))
	obsSize := pane.Size()
	isSideInspector := func() bool {
		return l.chosenEvent.Get() != nil && obsSize.Get().Width >= 700
	}
	pane.Children(func() {
		// View tabs bar: Timeline | G-M-P | Memory & GC | Profiles | More views v
		ui.Row().Style(s.Of(
			s.Width(s.Fill), s.MinHeight(40), s.Padding(0, 12), s.Gap(4), s.Align(s.Center),
			s.BorderWidth(0, 0, 1, 0), s.BorderColor(colorCardBorder), s.NoShrink(true),
		)).Children(func() {
			for _, v := range primaryWorkspaceViews {
				viewName := v
				l.viewTabButton(viewName)
			}
			l.moreViewsMenu()
		})

		// Scrollable view content + responsive Event details inspector (right column when >=700px wide, bottom otherwise)
		ui.ScrollView().Style(s.Of(s.Grow(1), s.Width(s.Fill))).Children(func() {
			ui.Column().Style(s.Of(
				s.Width(s.Fill), s.Padding(16, 18), s.Gap(16),
				s.Dynamic(func() s.Attr {
					if isSideInspector() {
						return s.Of(s.Direction(s.Horizontal), s.Align(s.Start))
					}
					return s.Of(s.Direction(s.Vertical), s.Align(s.Stretch))
				}),
			)).Children(func() {
				ui.Column().Style(s.Of(
					s.Gap(14),
					s.Dynamic(func() s.Attr {
						if isSideInspector() {
							return s.Of(s.Grow(1), s.Width(0), s.MinWidth(0))
						}
						return s.Of(s.Width(s.Fill))
					}),
				)).Children(func() {
					ui.Show(func() bool { return l.activeView.Get() == viewTimeline }, l.timelineTabView)
					ui.Show(func() bool { return l.activeView.Get() == viewGMP }, l.gmpTabView)
					ui.Show(func() bool { return l.activeView.Get() == viewMemory }, l.memoryTabView)
					ui.Show(func() bool { return l.activeView.Get() == viewProfiles }, l.profilesTabView)
					ui.Show(func() bool { return l.activeView.Get() == viewCompiler }, l.compilerTabView)
					ui.Show(func() bool { return l.activeView.Get() == viewLearn || l.activeView.Get() == viewInterview }, l.learnTabView)
					ui.Show(func() bool { return l.activeView.Get() == viewCompare }, l.compareTabView)
					ui.Show(func() bool { return l.activeView.Get() == viewRepository }, l.repositoryTabView)
					ui.Show(func() bool { return l.activeView.Get() == viewDistributed }, l.distributedTabView)
					ui.Show(func() bool { return l.activeView.Get() == viewChallenges }, l.challengesTabView)
					ui.Show(func() bool { return l.activeView.Get() == viewTools }, l.toolsTabView)
				})

				// Event details inspector shown whenever an event is selected
				ui.Show(func() bool { return l.chosenEvent.Get() != nil }, func() {
					ui.Column().Style(s.Of(
						s.Dynamic(func() s.Attr {
							if isSideInspector() {
								return s.Of(s.Width(240), s.NoShrink(true), s.Position(s.Sticky), s.Top(0))
							}
							return s.Of(s.Width(s.Fill))
						}),
					)).Children(l.eventInspectorSection)
				})
			})
		})
	})
}

func (l *labWindow) viewTabButton(viewName string) {
	ui.ButtonBase().Label(viewName).OnClick(func() { l.activeView.Set(viewName) }).
		Style(s.Of(
			s.Padding(9, 10), s.NoShrink(true),
			s.Dynamic(func() s.Attr {
				if l.activeView.Get() == viewName {
					return s.Of(
						s.TextColor(colorNavActiveTxt),
						s.BorderWidth(0, 0, 2, 0), s.BorderColor(colorBrandBlue),
					)
				}
				return s.Of(s.TextColor(colorNavText), s.Hover(s.TextColor(colorNavActiveTxt)))
			}),
		)).
		Children(func() {
			ui.Text(viewName).Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium), s.SingleLine(true)))
		})
}

func (l *labWindow) moreViewsMenu() {
	btn := ui.ButtonBase().Label("More views").Style(s.Of(
		s.Padding(9, 10), s.Gap(6), s.NoShrink(true),
		s.Dynamic(func() s.Attr {
			cur := l.activeView.Get()
			for _, v := range secondaryWorkspaceViews {
				if v == cur {
					return s.Of(s.TextColor(colorNavActiveTxt), s.BorderWidth(0, 0, 2, 0), s.BorderColor(colorBrandBlue))
				}
			}
			return s.Of(s.TextColor(colorNavText), s.Hover(s.TextColor(colorNavActiveTxt)))
		}),
	))
	btn.Children(func() {
		ui.Text(func() string {
			cur := l.activeView.Get()
			for _, v := range secondaryWorkspaceViews {
				if v == cur {
					return cur
				}
			}
			return "More views"
		}).Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium), s.SingleLine(true)))
		ui.Icon(iconChevronDown).Style(s.Of(s.Width(13), s.Height(13)))
	})
	btn.PopoverMenuButton(func(m *ui.Menu) {
		cur := l.activeView.Peek()
		for _, v := range secondaryWorkspaceViews {
			viewName := v
			m.Item(viewName).Checked(cur == viewName).OnClick(func() { l.activeView.Set(viewName) })
		}
	})
}

func (l *labWindow) consolePanel() {
	ui.Column().Style(s.Of(
		s.Width(s.Fill), s.Radius(10), s.BorderWidth(1), s.BorderColor(colorCardBorder),
		s.Background(colorMainBg), s.NoShrink(true),
	)).Children(func() {
		// Output header row
		ui.Row().Style(s.Of(
			s.Width(s.Fill), s.Padding(7, 12), s.Align(s.Center), s.Gap(8),
			s.BorderWidth(0, 0, 1, 0), s.BorderColor(colorCardBorder),
		)).Children(func() {
			ui.Icon(iconTerminal).Style(s.Of(s.Width(13), s.Height(13), s.TextColor(colorNavText)))
			ui.Text("OUTPUT").Style(s.Of(s.FontSize(11), s.FontWeight(s.Semibold), s.TextColor(colorNavText)))
			ui.Spacer()
			ui.Text(func() string {
				r := l.report.Get()
				if r == nil {
					return "READY"
				}
				if r.Error != "" {
					return fmt.Sprintf("FAILED · %.0f ms", r.DurationMS)
				}
				return fmt.Sprintf("EXIT %d · %.0f ms", r.ExitCode, r.DurationMS)
			}).Style(s.Of(s.FontSize(11), s.Font("monospace"), s.TextColor(colorNavText)))
		})

		// Program console text
		ui.ScrollView().Style(s.Of(s.Width(s.Fill), s.MinHeight(56), s.MaxHeight(130), s.Padding(8, 12))).Children(func() {
			ui.Text(func() string {
				r := l.report.Get()
				if r == nil {
					return "Your program’s output will appear here."
				}
				out := r.Output
				if out == "" && r.Error == "" {
					return "(no output)"
				}
				if r.Error != "" {
					if out != "" {
						out += "\n\n"
					}
					out += r.Error
				}
				return out
			}).Style(s.Of(s.Font("monospace"), s.FontSize(12))).Selectable()
		})

		// Collection notes & evidence boundaries
		ui.Show(func() bool { return l.report.Get() != nil }, func() {
			ui.Column().Style(s.Of(
				s.Width(s.Fill), s.Padding(6, 12), s.BorderWidth(1, 0, 0, 0), s.BorderColor(colorCardBorder),
			)).Children(func() {
				co := ui.CollapsibleBase(l.notesOpen)
				co.Trigger.Label("Collection notes & evidence boundaries").Style(s.Of(
					s.Width(s.Fill), s.Padding(4, 2), s.Gap(8), s.Align(s.Center),
				)).Children(func() {
					ui.Text("Collection notes & evidence boundaries").Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
					ui.Text(func() string {
						r := l.report.Get()
						if r == nil {
							return "0"
						}
						n := len(r.Warnings)
						if r.Trace != nil {
							n += len(r.Trace.Warnings)
						}
						return fmt.Sprintf("%d", n)
					}).Style(s.Of(s.FontSize(11), s.Padding(1, 6), s.Radius(4), s.Background(colorBadgeBg), s.TextColor(colorNavText)))
				})
				co.Panel(func(panel ui.Element) {
					panel.Style(s.Of(s.Width(s.Fill), s.Padding(6, 0, 2, 0), s.Gap(6)))
					r := l.report.Peek()
					if r == nil {
						return
					}
					for _, w := range r.Warnings {
						ui.Text(w).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
					}
					if r.Trace != nil {
						for _, w := range r.Trace.Warnings {
							ui.Text(w).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
						}
					}
					if len(r.Artifacts) > 0 {
						ui.Row().Style(s.Of(s.Gap(8), s.Wrap(true))).Children(func() {
							for name, data := range r.Artifacts {
								artName := name
								artData := data
								ui.ButtonBase().Label("Save "+artName).OnClick(func() { l.saveArtifact(artName, artData) }).
									Style(s.Of(s.Padding(5, 10), s.Radius(6), s.Gap(6), s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Hover(s.Background(colorNavHover)))).
									Children(func() {
										ui.Icon(iconDownload).Style(s.Of(s.Width(12), s.Height(12)))
										ui.Text(artName).Style(s.Of(s.FontSize(12)))
									})
							}
						})
					}
				})
			})
		})
	})
}

func (l *labWindow) emptyStateCard(icon *ui.SVG, title, body, actionLabel string, onAction func()) {
	ui.Column().Style(s.Of(
		s.Width(s.Fill), s.MaxWidth(520), s.AlignSelf(s.Center), s.Align(s.Center),
		s.Padding(40, 20), s.Gap(12),
	)).Children(func() {
		ui.Icon(icon).Style(s.Of(s.Width(30), s.Height(30), s.TextColor(colorBrandBlue)))
		ui.Text(title).Style(s.Of(s.FontSize(18), s.FontWeight(s.Medium)))
		ui.Text(body).Style(s.Of(s.FontSize(14), s.TextColor(colorNavText), s.TextAlign(s.Center)))
		if actionLabel != "" && onAction != nil {
			ui.ButtonBase().Label(actionLabel).OnClick(onAction).
				Style(s.Of(
					s.Margin(6, 0, 0, 0), s.Padding(8, 16), s.Radius(8), s.Gap(8),
					s.Background(colorBannerBtnBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
					s.Hover(s.Background(colorNavHover)),
				)).
				Children(func() {
					ui.Icon(iconPlay).Style(s.Of(s.Width(13), s.Height(13)))
					ui.Text(actionLabel).Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium)))
				})
		}
	})
}

func (l *labWindow) copySource(c *ui.Context) {
	if c == nil {
		return
	}
	c.Clipboard().SetText(l.editorBuf.String())
	l.copied.Set(true)
	go func() {
		time.Sleep(1500 * time.Millisecond)
		c.Post(func() { l.copied.Set(false) })
	}()
}
