package main

import (
	"fmt"
	"math"
	"net/url"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/atharvamhaske/gofunc/internal/analysis"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
)

func (l *labWindow) timelineTabView() {
	ui.Dynamic(func() {
		tr := l.trace.Get()
		if tr == nil {
			l.emptyStateCard(
				iconActivity,
				"No execution captured",
				"Capture a run to see when each goroutine runs, waits, or becomes ready. Filter the timeline by goroutine and select an interval to inspect the recorded event. Playback follows the captured run.",
				"Capture a trace",
				func() { l.runExperiment(ui.Current(), map[string]string{"mode": "trace"}) },
			)
			return
		}
		ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(12))).Children(func() {
			// Header
			ui.Column().Style(s.Of(s.Gap(4))).Children(func() {
				ui.Text("Goroutine activity").Style(s.Of(s.FontSize(18), s.FontWeight(s.Medium)))
				ui.Text("Select an interval to inspect its state, duration, and stack.").
					Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))
			})

			// Filter toolbar
			ui.Row().Style(s.Of(s.Width(s.Fill), s.Gap(10), s.Align(s.Center), s.Wrap(true))).Children(func() {
				ui.Row().Style(s.Of(s.Gap(6), s.Align(s.Center), s.NoShrink(true))).Children(func() {
					ui.Box().Style(s.Of(s.Width(6), s.Height(6), s.Radius(999), s.Background(colorBrandBlue)))
					ui.Text("Captured trace").Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
				})
				ui.TextInput(l.filter).Placeholder("Filter goroutines…").Label("Filter goroutines").
					Style(s.Of(s.Grow(1), s.MinWidth(140), s.FontSize(13)))
				ui.Checkbox(l.runtimeRows, "Include runtime rows")
			})

			// Count + Zoom controls
			ui.Row().Style(s.Of(s.Width(s.Fill), s.Align(s.Center), s.Gap(8))).Children(func() {
				ui.Text(func() string {
					return fmt.Sprintf("%d of %d goroutines", len(l.visibleGoroutines.Get()), len(tr.Goroutines))
				}).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
				ui.Spacer()
				l.zoomControlBar()
			})

			// Waterfall container
			l.waterfallView(tr)

			// Selected interval detail card
			l.selectedIntervalCard(tr)

			// Legend + Transport footer
			l.timelineLegendAndTransport(tr)

			// 4-card summary grid
			l.timelineSummaryGrid(tr)

			// How totals are calculated
			co := ui.CollapsibleBase(l.totalsNoteOpen)
			co.Trigger.Label("How totals are calculated").Style(s.Of(s.Padding(4, 2), s.Gap(6), s.Align(s.Center))).Children(func() {
				ui.Icon(iconChevronRight).Style(s.Of(s.Width(13), s.Height(13), s.TextColor(colorNavText)))
				ui.Text("How totals are calculated").Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
			})
			co.Panel(func(panel ui.Element) {
				panel.Style(s.Of(s.Padding(4, 0, 0, 18)))
				ui.Text("Totals include hidden rows. Waiting is summed across goroutines and can exceed the capture duration. Waiting alone does not indicate a leak.").
					Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
			})

			if tr.Incomplete {
				l.noticeBanner("Partial capture. Missing intervals cannot be reconstructed reliably.", true)
			}
		})
	})
}

func (l *labWindow) zoomControlBar() {
	ui.Row().Style(s.Of(
		s.Padding(2), s.Radius(9), s.BorderWidth(1), s.BorderColor(colorCardBorder),
		s.Background(colorMainBg), s.Align(s.Center), s.Gap(2), s.NoShrink(true),
	)).Children(func() {
		ui.ButtonBase().Label("Zoom out timeline").
			Disabled(func() bool { return l.timelineZoom.Get() <= 1 }).
			OnClick(func() { l.timelineZoom.Set(max(1, l.timelineZoom.Peek()/2)) }).
			Style(s.Of(s.MinWidth(28), s.MinHeight(26), s.Radius(7), s.Hover(s.Background(colorNavHover)))).
			Children(func() { ui.Text("−").Style(s.Of(s.FontSize(12))) })

		ui.Text(func() string { return fmt.Sprintf("%d×", l.timelineZoom.Get()) }).
			Style(s.Of(s.MinWidth(30), s.TextAlign(s.Center), s.FontSize(12)))

		ui.ButtonBase().Label("Zoom in timeline").
			Disabled(func() bool { return l.timelineZoom.Get() >= 8 }).
			OnClick(func() { l.timelineZoom.Set(min(8, l.timelineZoom.Peek()*2)) }).
			Style(s.Of(s.MinWidth(28), s.MinHeight(26), s.Radius(7), s.Hover(s.Background(colorNavHover)))).
			Children(func() { ui.Text("+").Style(s.Of(s.FontSize(12))) })

		ui.ButtonBase().Label("Reset").
			Disabled(func() bool { return l.timelineZoom.Get() <= 1 }).
			OnClick(func() { l.timelineZoom.Set(1) }).
			Style(s.Of(s.Padding(4, 8), s.MinHeight(26), s.BorderWidth(0, 0, 0, 1), s.BorderColor(colorCardBorder), s.Hover(s.Background(colorNavHover)))).
			Children(func() { ui.Text("Reset").Style(s.Of(s.FontSize(12))) })
	})
}

func (l *labWindow) waterfallView(tr *analysis.Trace) {
	heapPts, goalPts := extractMetricSeries(tr)
	gCountPts := extractGoroutineCounts(tr)
	var heapPeak float64
	for _, p := range heapPts {
		if p.value > heapPeak {
			heapPeak = p.value
		}
	}
	var gPeak float64
	for _, p := range gCountPts {
		if p.value > gPeak {
			gPeak = p.value
		}
	}

	ui.Box().Style(s.Of(
		s.Width(s.Fill), s.MaxHeight(380), s.Radius(10),
		s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Background(colorMainBg),
		s.Overflow(s.Scroll),
	)).Children(func() {
		ui.Column().Style(s.Of(
			s.Dynamic(func() s.Attr {
				z := l.timelineZoom.Get()
				if z <= 1 {
					return s.Width(s.Fill)
				}
				return s.Width(float32(560 * z))
			}),
		)).Children(func() {
			// Axis row
			l.waterfallAxisRow("Goroutine", tr.Duration)

			// Heap counter sparkline row
			if len(heapPts) > 0 {
				l.waterfallCounterRow("Heap", formatMiB(heapPeak), s.Hex("#2563eb"), tr.Duration, []counterSeries{
					{pts: heapPts, color: s.Hex("#2563eb"), fill: true},
					{pts: goalPts, color: s.Hex("#7c3aed"), dashed: true},
				})
			}

			// Goroutines count sparkline row
			if len(gCountPts) > 0 {
				l.waterfallCounterRow("Goroutines", fmt.Sprintf("%.0f", gPeak), s.Hex("#059669"), tr.Duration, []counterSeries{
					{pts: gCountPts, color: s.Hex("#059669"), fill: false},
				})
			}

			// Goroutine swimlanes
			ui.For(l.visibleGoroutines, func(g *analysis.Goroutine) int64 { return g.ID }, func(g *analysis.Goroutine) {
				l.goroutineSwimlane(tr, g)
			})

			ui.Show(func() bool { return len(l.visibleGoroutines.Get()) == 0 }, func() {
				ui.Text("No goroutines match these filters.").
					Style(s.Of(s.Padding(14), s.FontSize(13), s.TextColor(colorNavText)))
			})
		})
	})
}

type counterSeries struct {
	pts    []timePoint
	color  s.Color
	fill   bool
	dashed bool
}

func (l *labWindow) waterfallCounterRow(label, peakText string, peakColor s.Color, duration int64, series []counterSeries) {
	maxVal := 1.0
	for _, ser := range series {
		for _, pt := range ser.pts {
			if pt.value > maxVal {
				maxVal = pt.value
			}
		}
	}
	ui.Row().Style(s.Of(
		s.Width(s.Fill), s.Height(28), s.Align(s.Center),
		s.BorderWidth(0, 0, 1, 0), s.BorderColor(colorCardBorder),
	)).Children(func() {
		ui.Row().Style(s.Of(
			s.Width(108), s.Height(s.Fill), s.Padding(0, 8), s.Gap(6), s.Align(s.Center),
			s.BorderWidth(0, 1, 0, 0), s.BorderColor(colorCardBorder), s.NoShrink(true),
		)).Children(func() {
			ui.Text(label).Style(s.Of(s.FontSize(11), s.FontWeight(s.Semibold)))
			ui.Text(peakText).Style(s.Of(s.FontSize(10), s.TextColor(peakColor), s.SingleLine(true)))
		})
		canvas := ui.Box().Style(s.Of(s.Grow(1), s.Height(s.Fill), s.Margin(0, 8, 0, 0)))
		canvas.Draw(func(p *ui.Painter, r ui.Rect) {
			paintGridLines(p, r)
			endNS := float64(duration) * l.progress.Peek() / 100.0
			dur := max(float64(duration), 1)
			for _, ser := range series {
				var pts [][2]float32
				var lastY float32
				for _, pt := range ser.pts {
					if float64(pt.time) > endNS {
						break
					}
					px := r.X + float32(float64(pt.time)/dur)*r.W
					py := r.Y + r.H - 3 - float32(pt.value/maxVal)*(r.H-6)
					if len(pts) > 0 {
						pts = append(pts, [2]float32{px, lastY})
					}
					pts = append(pts, [2]float32{px, py})
					lastY = py
				}
				if len(pts) > 0 {
					endX := r.X + float32(min(endNS, dur)/dur)*r.W
					pts = append(pts, [2]float32{endX, lastY})
					if ser.fill {
						var area ui.Path
						area.MoveTo(pts[0][0], r.Y+r.H)
						for _, pt := range pts {
							area.LineTo(pt[0], pt[1])
						}
						area.LineTo(pts[len(pts)-1][0], r.Y+r.H)
						area.Close()
						p.FillPath(&area, ser.color.Alpha(0.18))
					}
					p.StrokePolyline(pts, 1.3, ser.color)
				}
			}
		})
		ui.Effect(func() {
			_ = l.progress.Get()
			canvas.Repaint()
		})
	})
}

func (l *labWindow) goroutineSwimlane(tr *analysis.Trace, g *analysis.Goroutine) {
	ui.Row().Style(s.Of(
		s.Width(s.Fill), s.Height(28), s.Align(s.Center),
		s.Dynamic(func() s.Attr {
			ev := l.chosenEvent.Get()
			if ev != nil && ev.G == g.ID {
				return s.Background(s.LightDark(s.Hex("#eff6ff"), s.RGBA(37, 99, 235, 0.14)))
			}
			return s.Attr{}
		}),
	)).Children(func() {
		// Clickable G<id> label
		ui.ButtonBase().Label(fmt.Sprintf("Inspect intervals for G%d", g.ID)).
			OnClick(func() {
				for _, seg := range g.Segments {
					if seg.End > seg.Start && seg.State != "NotExist" {
						if ev := l.eventByID(seg.Event); ev != nil {
							l.playing.Set(false)
							l.selectEvent(ev)
							return
						}
					}
				}
			}).
			Style(s.Of(
				s.Width(108), s.Height(s.Fill), s.Padding(0, 8), s.Gap(5),
				s.Justify(s.Start), s.Align(s.Center),
				s.BorderWidth(0, 1, 0, 0), s.BorderColor(colorCardBorder),
				s.Hover(s.Background(colorNavHover)), s.NoShrink(true),
			)).
			Children(func() {
				ui.Text(fmt.Sprintf("G%d", g.ID)).Style(s.Of(s.FontSize(11), s.Font("monospace"), s.FontWeight(s.Semibold)))
				name := shortGoroutineName(g.Name)
				if name == "" {
					name = "Unnamed"
				}
				ui.Text(name).Style(s.Of(s.Grow(1), s.FontSize(10), s.TextColor(colorNavText), s.SingleLine(true)))
			})

		// Waterfall segments track
		track := ui.Box().Style(s.Of(s.Grow(1), s.Height(s.Fill), s.Margin(0, 8, 0, 0), s.Cursor(s.CursorPointer)))
		var painted []paintedSeg
		track.Draw(func(p *ui.Painter, r ui.Rect) {
			painted = painted[:0]
			paintGridLines(p, r)
			dur := max(float64(tr.Duration), 1)
			prog := l.progress.Peek()
			endNS := int64(dur * prog / 100.0)
			chosen := l.chosenEvent.Peek()
			white := s.RGB(255, 255, 255)
			outline := p.Theme().Resolve(s.Palette.Text)

			for _, seg := range g.Segments {
				if seg.Start >= endNS || seg.End <= seg.Start || seg.State == "NotExist" {
					continue
				}
				ev := l.eventByID(seg.Event)
				x0 := r.X + float32(float64(seg.Start)/dur)*r.W
				segEnd := min(seg.End, endNS)
				w := max(float32(float64(segEnd-seg.Start)/dur)*r.W, 2)
				bar := ui.Rect{X: x0, Y: r.Y + 5, W: w, H: 18}
				painted = append(painted, paintedSeg{x0: x0 - r.X, x1: x0 - r.X + w, eventID: seg.Event})
				col := waterfallStateColor(seg.State)
				if seg.State == "Waiting" {
					reason := ""
					if ev != nil {
						reason = ev.Reason
					}
					col = waitReasonColor(reason)
				}
				p.Fill(bar, col.Alpha(0.92), 4)
				if chosen != nil && chosen.ID == seg.Event {
					p.Border(ui.Rect{X: bar.X - 1.5, Y: bar.Y - 1.5, W: bar.W + 3, H: bar.H + 3}, outline, 1.5, 4)
				}
				if w > 38 {
					lbl := ""
					if seg.State == "Waiting" {
						if ev != nil && ev.Reason != "" {
							lbl = ev.Reason
						} else {
							lbl = "waiting"
						}
					} else if seg.State == "Syscall" {
						lbl = "syscall"
					}
					if lbl != "" {
						tl := p.ShapeText(lbl, s.Of(s.FontSize(10), s.FontWeight(s.Medium)), 0)
						if tl.Width+8 <= w {
							p.Text(tl, bar.X+4, bar.Y+(bar.H-tl.Height)/2, white)
						}
					}
				}
			}

			if prog < 100 {
				px := r.X + float32(prog/100.0)*r.W
				p.Line(px, r.Y, px, r.Y+r.H, 1.5, colorBrandBlue)
			}
		})
		track.OnPointer(func(ev ui.PointerEvent) {
			if ev.Kind != ui.PointerPress {
				return
			}
			if eventID := findClosestHitSegment(painted, ev.X); eventID >= 0 {
				if recorded := l.eventByID(eventID); recorded != nil {
					l.playing.Set(false)
					l.selectEvent(recorded)
				}
			}
		})
		ui.Effect(func() {
			_ = l.progress.Get()
			_ = l.chosenEvent.Get()
			_ = l.timelineZoom.Get()
			track.Repaint()
		})
	})
}

type paintedSeg struct {
	x0, x1  float32
	eventID int
}

func findClosestHitSegment(segs []paintedSeg, x float32) int {
	bestID := -1
	bestGap := float32(1e9)
	bestDist := float32(1e9)
	for _, seg := range segs {
		if x < seg.x0-5 || x > seg.x1+5 {
			continue
		}
		gap := float32(0)
		if x < seg.x0 {
			gap = seg.x0 - x
		} else if x > seg.x1 {
			gap = x - seg.x1
		}
		mid := (seg.x0 + seg.x1) * 0.5
		dist := float32(math.Abs(float64(x - mid)))
		if gap < bestGap || (gap == bestGap && dist < bestDist) {
			bestGap = gap
			bestDist = dist
			bestID = seg.eventID
		}
	}
	return bestID
}

func (l *labWindow) waterfallAxisRow(leftTitle string, duration int64) {
	ui.Row().Style(s.Of(
		s.Width(s.Fill), s.Height(30), s.Align(s.Center),
		s.Background(colorBannerBg), s.BorderWidth(0, 0, 1, 0), s.BorderColor(colorCardBorder),
	)).Children(func() {
		ui.Box().Style(s.Of(
			s.Width(108), s.Height(s.Fill), s.Padding(0, 8), s.Align(s.Center),
			s.BorderWidth(0, 1, 0, 0), s.BorderColor(colorCardBorder), s.NoShrink(true),
		)).Children(func() {
			ui.Text(leftTitle).Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
		})
		ticksBox := ui.Box().Style(s.Of(s.Grow(1), s.Height(s.Fill), s.Margin(0, 8, 0, 0)))
		ticksBox.Draw(func(p *ui.Painter, r ui.Rect) {
			tickColor := p.Theme().Resolve(colorNavText)
			for i := 0; i < 5; i++ {
				frac := float32(i) / 4.0
				lbl := formatNS(int64(float64(duration) * float64(frac)))
				tl := p.ShapeText(lbl, s.Of(s.FontSize(10)), 0)
				tx := r.X + frac*r.W
				switch i {
				case 0:
				case 4:
					tx -= tl.Width
				default:
					tx -= tl.Width / 2
				}
				p.Text(tl, tx, r.Y+(r.H-tl.Height)/2, tickColor)
			}
		})
	})
}

func paintGridLines(p *ui.Painter, r ui.Rect) {
	lineCol := p.Theme().Resolve(colorCardBorder).Alpha(0.65)
	for i := 1; i <= 3; i++ {
		x := r.X + (float32(i)/4.0)*r.W
		p.Line(x, r.Y, x, r.Y+r.H, 1, lineCol)
	}
}

func (l *labWindow) selectedIntervalCard(tr *analysis.Trace) {
	ui.Column().Style(s.Of(
		s.Width(s.Fill), s.Padding(12, 14), s.Radius(8), s.Gap(4),
		s.Background(s.LightDark(s.Hex("#eff6ff"), s.RGBA(37, 99, 235, 0.10))),
		s.BorderWidth(1), s.BorderColor(s.LightDark(s.Hex("#bfdbfe"), s.RGBA(59, 130, 246, 0.30))),
	)).Children(func() {
		ui.Show(func() bool { return l.chosenEvent.Get() == nil }, func() {
			ui.Text("Select an interval or goroutine to inspect its activity.").
				Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))
		}, func() {
			ui.Text(func() string {
				ev, seg := l.chosenEvent.Get(), l.selectedSegment.Get()
				if ev == nil || seg == nil {
					return "Select an interval or goroutine to inspect its activity."
				}
				return fmt.Sprintf("G%d · %s · %s", ev.G, seg.State, formatNS(seg.End-seg.Start))
			}).Style(s.Of(s.FontSize(13), s.FontWeight(s.Semibold)))

			ui.Text(func() string {
				seg := l.selectedSegment.Get()
				if seg == nil {
					return ""
				}
				txt := fmt.Sprintf("%s to %s", formatNS(seg.Start), formatNS(seg.End))
				if seg.Open {
					txt += " · Ends at the capture boundary"
				}
				return txt
			}).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))

			ui.Show(func() bool {
				ev := l.chosenEvent.Get()
				return ev != nil && ev.Reason != ""
			}, func() {
				ui.Text(func() string {
					if ev := l.chosenEvent.Get(); ev != nil {
						return ev.Reason
					}
					return ""
				}).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
			})

			ui.Show(func() bool {
				_, idx, total := l.selectedSegmentPosition()
				return total > 0 && idx >= 0
			}, func() {
				ui.Row().Style(s.Of(s.Gap(8), s.Align(s.Center), s.Padding(6, 0, 0, 0))).Children(func() {
					ui.ButtonBase().Label("Previous interval").
						Disabled(func() bool {
							_, idx, _ := l.selectedSegmentPosition()
							return idx <= 0
						}).
						OnClick(func() { l.stepSelectedInterval(-1) }).
						Style(s.Of(s.Padding(4, 8), s.Radius(6), s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Hover(s.Background(colorNavHover)))).
						Children(func() { ui.Icon(iconArrowLeft).Style(s.Of(s.Width(13), s.Height(13))) })

					ui.Text(func() string {
						gID, idx, total := l.selectedSegmentPosition()
						return fmt.Sprintf("Interval %d of %d · G%d", idx+1, total, gID)
					}).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))

					ui.ButtonBase().Label("Next interval").
						Disabled(func() bool {
							_, idx, total := l.selectedSegmentPosition()
							return idx < 0 || idx >= total-1
						}).
						OnClick(func() { l.stepSelectedInterval(1) }).
						Style(s.Of(s.Padding(4, 8), s.Radius(6), s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Hover(s.Background(colorNavHover)))).
						Children(func() { ui.Icon(iconArrowRight).Style(s.Of(s.Width(13), s.Height(13))) })
				})
			})
		})
	})
}

func (l *labWindow) timelineLegendAndTransport(tr *analysis.Trace) {
	reasonsSeen := map[string]bool{}
	var waitReasons []string
	for _, ev := range tr.Events {
		if ev.To == "Waiting" && !reasonsSeen[ev.Reason] {
			reasonsSeen[ev.Reason] = true
			waitReasons = append(waitReasons, ev.Reason)
		}
	}
	sort.Strings(waitReasons)

	ui.Column().Style(s.Of(
		s.Width(s.Fill), s.Padding(12, 0), s.Gap(12),
		s.BorderWidth(1, 0, 0, 0), s.BorderColor(colorCardBorder),
	)).Children(func() {
		// Legend pills
		ui.Row().Style(s.Of(s.Width(s.Fill), s.Gap(8), s.Wrap(true))).Children(func() {
			for _, st := range []string{"Running", "Runnable", "Syscall"} {
				l.legendPill(st, waterfallStateColor(st))
			}
			for _, reason := range waitReasons {
				lbl := "Waiting"
				if reason != "" {
					lbl = "Waiting: " + reason
				}
				l.legendPill(lbl, waitReasonColor(reason))
			}
		})

		// Transport controls
		ui.Row().Style(s.Of(s.Width(s.Fill), s.Gap(8), s.Align(s.Center), s.Wrap(true))).Children(func() {
			ui.ButtonBase().Label("Previous recorded event").
				OnClick(func() { l.stepPlayback(-1) }).
				Style(s.Of(
					s.Width(34), s.Height(34), s.Radius(6),
					s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Background(colorMainBg),
					s.Hover(s.Background(colorNavHover)),
				)).
				Children(func() { ui.Icon(iconArrowLeft).Style(s.Of(s.Width(14), s.Height(14))) })

			ui.ButtonBase().Label("Play or pause timeline").
				OnClick(func() { l.togglePlayback(ui.Current()) }).
				Style(s.Of(
					s.Padding(7, 12), s.Height(34), s.Radius(6), s.Gap(6),
					s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Background(colorMainBg),
					s.Hover(s.Background(colorNavHover)),
				)).
				Children(func() {
					ui.Icon(func() *ui.SVG {
						if l.playing.Get() {
							return iconPause
						}
						return iconPlay
					}).Style(s.Of(s.Width(13), s.Height(13)))
					ui.Text(func() string {
						if l.playing.Get() {
							return "Pause"
						}
						if l.progress.Get() >= 100 {
							return "Replay"
						}
						return "Play"
					}).Style(s.Of(s.FontSize(12), s.FontWeight(s.Medium)))
				})

			ui.ButtonBase().Label("Next recorded event").
				OnClick(func() { l.stepPlayback(1) }).
				Style(s.Of(
					s.Width(34), s.Height(34), s.Radius(6),
					s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Background(colorMainBg),
					s.Hover(s.Background(colorNavHover)),
				)).
				Children(func() { ui.Icon(iconArrowRight).Style(s.Of(s.Width(14), s.Height(14))) })

			ui.Spacer()

			ui.Text(func() string {
				curNS := int64(float64(tr.Duration) * l.progress.Get() / 100.0)
				return fmt.Sprintf("%.2f µs of %s", float64(curNS)/1000.0, formatNS(tr.Duration))
			}).Style(s.Of(s.FontSize(11), s.Font("monospace"), s.TextColor(colorNavText)))
		})

		ui.ProgressBar(func() float64 { return l.progress.Get() / 100.0 }).
			Style(s.Of(s.Width(s.Fill), s.Height(4)))
	})
}

func (l *labWindow) legendPill(label string, col s.Color) {
	ui.Row().Style(s.Of(
		s.Padding(3, 9), s.Radius(999), s.Gap(6), s.Align(s.Center),
		s.Background(colorBannerBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
	)).Children(func() {
		ui.Box().Style(s.Of(s.Width(7), s.Height(7), s.Radius(2), s.Background(col)))
		ui.Text(label).Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
	})
}

func (l *labWindow) timelineSummaryGrid(tr *analysis.Trace) {
	ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(8))).Children(func() {
		ui.Row().Style(s.Of(s.Width(s.Fill), s.Gap(8))).Children(func() {
			l.metricCard("Goroutines", fmt.Sprintf("%d", len(tr.Goroutines)))
			l.metricCard("Trace duration", formatNS(tr.Duration))
		})
		ui.Row().Style(s.Of(s.Width(s.Fill), s.Gap(8))).Children(func() {
			l.metricCard("Events", fmt.Sprintf("%d", len(tr.Events)))
			l.metricCard("Total waiting", formatNS(waitingTimeNS(tr)))
		})
	})
}

func (l *labWindow) metricCard(label, value string) {
	ui.Column().Style(s.Of(
		s.Grow(1), s.Padding(14, 16), s.Radius(10), s.Gap(4), s.Background(colorBannerBg),
	)).Children(func() {
		ui.Text(label).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
		ui.Text(value).Style(s.Of(s.FontSize(18), s.FontWeight(s.Medium)))
	})
}

func (l *labWindow) gmpTabView() {
	ui.Dynamic(func() {
		tr := l.trace.Get()
		if tr == nil {
			l.emptyStateCard(
				iconBoxes,
				"See how Go schedules goroutines",
				"G means goroutine, M means operating-system thread, and P is the runtime resource a thread needs to execute Go code. Capture a trace to inspect running and waiting times and the thread and processor IDs recorded for each goroutine.",
				"Capture a scheduler trace",
				func() { l.runExperiment(ui.Current(), map[string]string{"mode": "trace"}) },
			)
			return
		}
		procRows := buildProcessorRows(tr)
		ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(14))).Children(func() {
			ui.Column().Style(s.Of(s.Gap(4))).Children(func() {
				ui.Text("Scheduler").Style(s.Of(s.FontSize(18), s.FontWeight(s.Medium)))
				ui.Text("Each row is a runtime processor (P). A bar shows which goroutine ran on it and when. Select a bar or a goroutine below to inspect its recorded events and stack.").
					Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))
			})

			if len(procRows) > 0 {
				ui.Row().Style(s.Of(s.Width(s.Fill), s.Align(s.Center))).Children(func() {
					ui.Textf("%d processors", len(procRows)).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
					ui.Spacer()
					l.zoomControlBar()
				})

				ui.Box().Style(s.Of(
					s.Width(s.Fill), s.MaxHeight(260), s.Radius(10),
					s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Background(colorMainBg),
					s.Overflow(s.Scroll),
				)).Children(func() {
					ui.Column().Style(s.Of(
						s.Dynamic(func() s.Attr {
							z := l.timelineZoom.Get()
							if z <= 1 {
								return s.Width(s.Fill)
							}
							return s.Width(float32(560 * z))
						}),
					)).Children(func() {
						l.waterfallAxisRow("Processor", tr.Duration)

						for _, pr := range procRows {
							row := pr
							l.processorSwimlane(tr, row)
						}
					})
				})
			}

			// Filter + Goroutine table
			ui.Row().Style(s.Of(s.Width(s.Fill), s.Gap(10), s.Align(s.Center))).Children(func() {
				ui.TextInput(l.filter).Placeholder("Find a goroutine…").Label("Filter scheduler goroutines").
					Style(s.Of(s.Grow(1), s.FontSize(13)))
				ui.Text(func() string {
					return fmt.Sprintf("%d goroutines", len(l.schedulerRows.Get()))
				}).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
			})

			l.schedulerTable(tr)

			// Recorded running events
			coEvents := ui.CollapsibleBase(l.runningEventsOpen)
			coEvents.Trigger.Label("Recorded running events").Style(s.Of(s.Padding(4, 2), s.Gap(6), s.Align(s.Center))).Children(func() {
				ui.Icon(iconChevronRight).Style(s.Of(s.Width(13), s.Height(13), s.TextColor(colorNavText)))
				ui.Text("Recorded running events").Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium)))
			})
			coEvents.Panel(func(panel ui.Element) {
				panel.Style(s.Of(s.Width(s.Fill), s.Gap(4)))
				count := 0
				for i := range tr.Events {
					if tr.Events[i].To != "Running" {
						continue
					}
					ev := &tr.Events[i]
					l.eventRowButton(ev)
					count++
					if count >= 24 {
						break
					}
				}
			})

			// Goroutine creation relationships
			coCreation := ui.CollapsibleBase(l.creationOpen)
			coCreation.Trigger.Label("Goroutine creation relationships").Style(s.Of(s.Padding(4, 2), s.Gap(6), s.Align(s.Center))).Children(func() {
				ui.Icon(iconChevronRight).Style(s.Of(s.Width(13), s.Height(13), s.TextColor(colorNavText)))
				ui.Text("Goroutine creation relationships").Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium)))
			})
			coCreation.Panel(func(panel ui.Element) {
				panel.Style(s.Of(s.Width(s.Fill), s.Direction(s.Horizontal), s.Wrap(true), s.Gap(6)))
				for _, g := range tr.Goroutines {
					if g == nil || g.Parent < 0 {
						continue
					}
					gItem := g
					ui.ButtonBase().Label(fmt.Sprintf("G%d to G%d", gItem.Parent, gItem.ID)).
						OnClick(func() {
							for i := range tr.Events {
								if tr.Events[i].G == gItem.ID && tr.Events[i].From == "NotExist" {
									l.selectEvent(&tr.Events[i])
									return
								}
							}
						}).
						Style(s.Of(s.Padding(5, 8), s.Radius(6), s.Gap(4), s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Hover(s.Background(colorNavHover)))).
						Children(func() {
							ui.Textf("G%d", gItem.Parent).Style(s.Of(s.FontSize(12)))
							ui.Icon(iconArrowRight).Style(s.Of(s.Width(12), s.Height(12)))
							ui.Textf("G%d", gItem.ID).Style(s.Of(s.FontSize(12)))
						})
				}
			})
		})
	})
}

func (l *labWindow) processorSwimlane(tr *analysis.Trace, row processorRow) {
	ui.Row().Style(s.Of(
		s.Width(s.Fill), s.Height(28), s.Align(s.Center),
		s.Dynamic(func() s.Attr {
			chosen := l.chosenEvent.Get()
			if chosen != nil && chosen.P == row.p {
				return s.Background(s.LightDark(s.Hex("#eff6ff"), s.RGBA(37, 99, 235, 0.14)))
			}
			return s.Attr{}
		}),
	)).Children(func() {
		ui.Row().Style(s.Of(
			s.Width(108), s.Height(s.Fill), s.Padding(0, 8), s.Gap(6), s.Align(s.Center),
			s.BorderWidth(0, 1, 0, 0), s.BorderColor(colorCardBorder), s.NoShrink(true),
		)).Children(func() {
			ui.Textf("P%d", row.p).Style(s.Of(s.FontSize(11), s.Font("monospace"), s.FontWeight(s.Semibold)))
			ui.Textf("%d goroutines", row.goroutines).Style(s.Of(s.FontSize(10), s.TextColor(colorNavText), s.SingleLine(true)))
		})
		track := ui.Box().Style(s.Of(s.Grow(1), s.Height(s.Fill), s.Margin(0, 8, 0, 0), s.Cursor(s.CursorPointer)))
		var painted []paintedSeg
		track.Draw(func(p *ui.Painter, r ui.Rect) {
			painted = painted[:0]
			paintGridLines(p, r)
			dur := max(float64(tr.Duration), 1)
			chosen := l.chosenEvent.Peek()
			white := s.RGB(255, 255, 255)
			outline := p.Theme().Resolve(s.Palette.Text)
			for _, run := range row.runs {
				x0 := r.X + float32(float64(run.segment.Start)/dur)*r.W
				w := max(float32(float64(run.segment.End-run.segment.Start)/dur)*r.W, 2)
				bar := ui.Rect{X: x0, Y: r.Y + 5, W: w, H: 18}
				painted = append(painted, paintedSeg{x0: x0 - r.X, x1: x0 - r.X + w, eventID: run.segment.Event})
				p.Fill(bar, goroutineLaneColor(run.g), 4)
				if chosen != nil && chosen.ID == run.segment.Event {
					p.Border(ui.Rect{X: bar.X - 1.5, Y: bar.Y - 1.5, W: bar.W + 3, H: bar.H + 3}, outline, 1.5, 4)
				}
				if w > 24 {
					tl := p.ShapeText(fmt.Sprintf("G%d", run.g), s.Of(s.FontSize(10)), 0)
					if tl.Width+6 <= w {
						p.Text(tl, bar.X+3, bar.Y+(bar.H-tl.Height)/2, white)
					}
				}
			}
		})
		track.OnPointer(func(ev ui.PointerEvent) {
			if ev.Kind != ui.PointerPress {
				return
			}
			if eventID := findClosestHitSegment(painted, ev.X); eventID >= 0 {
				if recorded := l.eventByID(eventID); recorded != nil {
					l.selectEvent(recorded)
				}
			}
		})
		ui.Effect(func() {
			_ = l.chosenEvent.Get()
			_ = l.timelineZoom.Get()
			track.Repaint()
		})
	})
}

func (l *labWindow) schedulerTable(tr *analysis.Trace) {
	ui.Column().Style(s.Of(
		s.Width(s.Fill), s.Radius(8), s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Overflow(s.Clip),
	)).Children(func() {
		ui.Row().Style(s.Of(
			s.Width(s.Fill), s.Padding(8, 12), s.Background(colorBannerBg),
			s.BorderWidth(0, 0, 1, 0), s.BorderColor(colorCardBorder),
		)).Children(func() {
			ui.Text("Goroutine").Style(s.Of(s.Width(100), s.FontSize(12), s.FontWeight(s.Medium), s.TextColor(colorNavText)))
			ui.Text("Run · wait").Style(s.Of(s.Grow(1), s.FontSize(12), s.FontWeight(s.Medium), s.TextColor(colorNavText)))
			ui.Text("P").Style(s.Of(s.Width(90), s.FontSize(12), s.FontWeight(s.Medium), s.TextColor(colorNavText), s.TextAlign(s.End)))
		})

		ui.Dynamic(func() {
			rows := l.schedulerRows.Get()
			pages := max(1, (len(rows)+9)/10)
			page := min(l.schedulerPage.Get(), pages-1)
			start := page * 10
			end := min(len(rows), start+10)
			for _, g := range rows[start:end] {
				gItem := g
				var runNS, waitNS int64
				pSeen := map[int64]bool{}
				var pLabels []string
				var firstEv int = -1
				for _, seg := range gItem.Segments {
					if firstEv < 0 && l.eventByID(seg.Event) != nil {
						firstEv = seg.Event
					}
					d := max(0, seg.End-seg.Start)
					switch seg.State {
					case "Running":
						runNS += d
						if seg.P >= 0 && !pSeen[seg.P] {
							pSeen[seg.P] = true
							pLabels = append(pLabels, fmt.Sprintf("P%d", seg.P))
						}
					case "Waiting":
						waitNS += d
					}
				}
				pStr := "—"
				if len(pLabels) > 0 {
					pStr = strings.Join(pLabels, ", ")
				}
				dur := max(float64(tr.Duration), 1)
				runPct := min(100, float32(float64(runNS)/dur*100))
				waitPct := min(100-runPct, float32(float64(waitNS)/dur*100))

				ui.Row().Style(s.Of(
					s.Width(s.Fill), s.Padding(8, 12), s.Align(s.Center),
					s.BorderWidth(0, 0, 1, 0), s.BorderColor(colorCardBorder),
					s.Dynamic(func() s.Attr {
						chosen := l.chosenEvent.Get()
						if chosen != nil && chosen.G == gItem.ID {
							return s.Background(s.LightDark(s.Hex("#eff6ff"), s.RGBA(37, 99, 235, 0.14)))
						}
						return s.Attr{}
					}),
				)).Children(func() {
					ui.ButtonBase().Label(fmt.Sprintf("G%d", gItem.ID)).OnClick(func() {
						if ev := l.eventByID(firstEv); ev != nil {
							l.selectEvent(ev)
						}
					}).Style(s.Of(s.Width(100), s.Gap(6), s.Justify(s.Start), s.Align(s.Center), s.Hover(s.TextColor(colorBrandBlue)))).
						Children(func() {
							ui.Box().Style(s.Of(
								s.Width(5), s.Height(5), s.Radius(999),
								s.Dynamic(func() s.Attr {
									chosen := l.chosenEvent.Get()
									if chosen != nil && chosen.G == gItem.ID {
										return s.Background(colorBrandBlue)
									}
									return s.Background(colorMutedLabel)
								}),
							))
							ui.Textf("G%d", gItem.ID).Style(s.Of(s.FontSize(12), s.Font("monospace")))
						})

					ui.Column().Style(s.Of(s.Grow(1), s.Gap(4))).Children(func() {
						ui.Textf("%s · %s", formatNS(runNS), formatNS(waitNS)).Style(s.Of(s.FontSize(12)))
						ui.Row().Style(s.Of(s.Width(s.Fill), s.Height(4), s.Radius(999), s.Background(colorBannerBg), s.Overflow(s.Clip))).Children(func() {
							if runPct > 0 {
								ui.Box().Style(s.Of(s.Width(s.Percent(runPct)), s.Height(s.Fill), s.Background(waterfallStateColor("Running"))))
							}
							if waitPct > 0 {
								ui.Box().Style(s.Of(s.Width(s.Percent(waitPct)), s.Height(s.Fill), s.Background(waterfallStateColor("Waiting"))))
							}
						})
					})

					ui.Text(pStr).Style(s.Of(s.Width(90), s.FontSize(12), s.TextColor(colorNavText), s.TextAlign(s.End)))
				})
			}
		})
	})

	ui.Row().Style(s.Of(s.Width(s.Fill), s.Align(s.Center), s.Gap(8))).Children(func() {
		ui.Text(func() string {
			pages := max(1, (len(l.schedulerRows.Get())+9)/10)
			cur := min(l.schedulerPage.Get(), pages-1)
			return fmt.Sprintf("Page %d of %d", cur+1, pages)
		}).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
		ui.Spacer()
		ui.ButtonBase().Label("Previous goroutine page").
			Disabled(func() bool { return l.schedulerPage.Get() <= 0 }).
			OnClick(func() { l.schedulerPage.Set(max(0, l.schedulerPage.Peek()-1)) }).
			Style(s.Of(s.Padding(5, 8), s.Radius(6), s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Hover(s.Background(colorNavHover)))).
			Children(func() { ui.Icon(iconArrowLeft).Style(s.Of(s.Width(13), s.Height(13))) })
		ui.ButtonBase().Label("Next goroutine page").
			Disabled(func() bool {
				pages := max(1, (len(l.schedulerRows.Get())+9)/10)
				return l.schedulerPage.Get()+1 >= pages
			}).
			OnClick(func() { l.schedulerPage.Set(l.schedulerPage.Peek() + 1) }).
			Style(s.Of(s.Padding(5, 8), s.Radius(6), s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Hover(s.Background(colorNavHover)))).
			Children(func() { ui.Icon(iconArrowRight).Style(s.Of(s.Width(13), s.Height(13))) })
	})
}

func (l *labWindow) eventRowButton(ev *analysis.Event) {
	target := ev.To
	if target == "" {
		target = ev.Kind
	}
	sub := ev.Reason
	if sub == "" {
		sub = ev.Category
	}
	ui.ButtonBase().Label(fmt.Sprintf("%s G%d %s", formatNS(ev.Time), ev.G, target)).
		OnClick(func() { l.selectEvent(ev) }).
		Style(s.Of(
			s.Width(s.Fill), s.Padding(7, 10), s.Radius(6), s.Gap(10), s.Align(s.Center),
			s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Hover(s.Background(colorNavHover)),
		)).
		Children(func() {
			ui.Text(formatNS(ev.Time)).Style(s.Of(s.Width(76), s.FontSize(11), s.Font("monospace"), s.TextColor(colorNavText)))
			ui.Textf("G%d", ev.G).Style(s.Of(s.Width(42), s.FontSize(12)))
			ui.Text(target).Style(s.Of(s.FontSize(12), s.FontWeight(s.Semibold)))
			ui.Text(sub).Style(s.Of(s.Grow(1), s.FontSize(12), s.TextColor(colorNavText), s.SingleLine(true)))
			ui.Textf("P%d · M%d", ev.P, ev.M).Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
		})
}

func (l *labWindow) memoryTabView() {
	ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(16))).Children(func() {
		ui.Column().Style(s.Of(s.Align(s.Center), s.Gap(6), s.Padding(8, 0))).Children(func() {
			ui.Icon(iconMemoryStick).Style(s.Of(s.Width(28), s.Height(28), s.TextColor(colorBrandBlue)))
			ui.Text("Memory & garbage collection").Style(s.Of(s.FontSize(18), s.FontWeight(s.Medium)))
			ui.Text("Collect profiles to find functions that allocate memory, or run with GC diagnostics to inspect collection activity. Change GOGC and repeat the run to compare results. Use escape analysis to inspect heap-allocation decisions. Profiling adds overhead.").
				Style(s.Of(s.FontSize(13), s.TextColor(colorNavText), s.MaxWidth(540), s.TextAlign(s.Center)))
		})

		ui.Dynamic(func() {
			tr := l.trace.Get()
			if tr == nil {
				return
			}
			h, g := extractMetricSeries(tr)
			if len(h) > 0 || len(g) > 0 {
				l.heapTrendChart(tr)

				// GC Range events list below MemoryTrend matching web EventList
				var gcRanges []*analysis.Event
				for i := range tr.Events {
					ev := &tr.Events[i]
					if strings.Contains(ev.Kind, "Range") && strings.Contains(ev.Detail, "GC") {
						gcRanges = append(gcRanges, ev)
					}
				}
				if len(gcRanges) > 0 {
					ui.Box().Style(s.Of(
						s.Width(s.Fill), s.MaxHeight(240), s.Overflow(s.Scroll),
					)).Children(func() {
						ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(4))).Children(func() {
							for _, ev := range gcRanges {
								l.eventRowButton(ev)
							}
						})
					})
				}
			}
		})

		ui.Dynamic(func() {
			r := l.report.Get()
			if r != nil && len(r.Stats) > 0 {
				co := ui.CollapsibleBase(l.statsOpen)
				co.Trigger.Label("Run statistics").Style(s.Of(s.Padding(4, 2), s.Gap(6), s.Align(s.Center))).Children(func() {
					ui.Icon(iconChevronRight).Style(s.Of(s.Width(13), s.Height(13), s.TextColor(colorNavText)))
					ui.Text("Run statistics").Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
				})
				co.Panel(func(panel ui.Element) {
					panel.Style(s.Of(s.Width(s.Fill), s.Direction(s.Horizontal), s.Wrap(true), s.Gap(8)))
					keys := make([]string, 0, len(r.Stats))
					for k := range r.Stats {
						keys = append(keys, k)
					}
					sort.Strings(keys)
					for _, k := range keys {
						l.metricCard(k, statString(r.Stats[k]))
					}
				})
			}
		})

		// Action buttons matching web Memory & GC view
		ui.Row().Style(s.Of(s.Gap(8), s.Wrap(true), s.Align(s.Center))).Children(func() {
			l.compactActionButton("Collect memory profiles", iconLayers, func() {
				l.runExperiment(ui.Current(), map[string]string{"mode": "profile"})
			})
			l.compactActionButton("Run with GC diagnostics", iconActivity, func() {
				l.runExperiment(ui.Current(), map[string]string{"mode": "gc"})
			})
			l.compactActionButton("Inspect escape analysis", iconBraces, func() {
				l.setMode("escape")
				l.activeView.Set(viewCompiler)
			})
		})
	})
}

func (l *labWindow) heapTrendChart(tr *analysis.Trace) {
	heapPts, goalPts := extractMetricSeries(tr)
	maxVal := 1.0
	for _, pt := range heapPts {
		if pt.value > maxVal {
			maxVal = pt.value
		}
	}
	for _, pt := range goalPts {
		if pt.value > maxVal {
			maxVal = pt.value
		}
	}
	maxVal *= 1.1
	maxMiB := maxVal / (1024 * 1024)

	type hoveredMetric struct {
		label string
		color s.Color
		pt    timePoint
		x, y  float32
	}
	var hovered *hoveredMetric

	ui.Column().Style(s.Of(
		s.Width(s.Fill), s.Padding(16), s.Radius(12), s.Gap(10),
		s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Background(colorBannerBg),
	)).Children(func() {
		ui.Text("Heap memory").Style(s.Of(s.FontSize(15), s.FontWeight(s.Medium)))
		ui.Text("Heap in use and the last recorded GC target.").Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))

		// Series summary badges (Heap in use + GC target) matching web
		ui.Row().Style(s.Of(s.Width(s.Fill), s.Gap(24), s.Wrap(true))).Children(func() {
			if len(heapPts) > 0 {
				ui.Column().Style(s.Of(s.Gap(4))).Children(func() {
					ui.Row().Style(s.Of(s.Gap(6), s.Align(s.Center))).Children(func() {
						ui.Box().Style(s.Of(s.Width(9), s.Height(9), s.Radius(3), s.Background(s.Hex("#2563eb"))))
						ui.Text("Heap in use").Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
					})
					ui.Text(formatMiB(heapPts[len(heapPts)-1].value)).Style(s.Of(s.FontSize(18), s.FontWeight(s.Medium)))
				})
			}
			if len(goalPts) > 0 {
				ui.Column().Style(s.Of(s.Gap(4))).Children(func() {
					ui.Row().Style(s.Of(s.Gap(6), s.Align(s.Center))).Children(func() {
						ui.Box().Style(s.Of(s.Width(9), s.Height(9), s.Radius(3), s.BorderWidth(1.5), s.BorderColor(s.Hex("#7c3aed"))))
						ui.Text("GC target").Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
					})
					ui.Text(formatMiB(goalPts[len(goalPts)-1].value)).Style(s.Of(s.FontSize(18), s.FontWeight(s.Medium)))
				})
			}
		})

		// Y-axis + Plot row
		ui.Row().Style(s.Of(s.Width(s.Fill), s.Gap(8), s.Align(s.Stretch))).Children(func() {
			ui.Column().Style(s.Of(s.Width(42), s.Height(160), s.Justify(s.SpaceBetween), s.Align(s.End), s.NoShrink(true))).Children(func() {
				ui.Textf("%.1f", maxMiB).Style(s.Of(s.FontSize(10), s.TextColor(colorMutedLabel)))
				ui.Textf("%.1f", maxMiB/2).Style(s.Of(s.FontSize(10), s.TextColor(colorMutedLabel)))
				ui.Text("0 MiB").Style(s.Of(s.FontSize(10), s.TextColor(colorMutedLabel)))
			})

			plot := ui.Box().Style(s.Of(
				s.Grow(1), s.Height(160), s.Radius(8), s.Background(colorMainBg),
				s.BorderWidth(0, 0, 1, 0), s.BorderColor(colorCardBorder), s.Cursor(s.CursorPointer),
			))
			var plotRect ui.Rect
			plot.Draw(func(p *ui.Painter, r ui.Rect) {
				plotRect = r
				dur := max(float64(tr.Duration), 1)
				chosen := l.chosenEvent.Peek()
				bgCol := p.Theme().Resolve(colorMainBg)
				dotGrid := p.Theme().Resolve(colorCardBorder).Alpha(0.75)

				// Subtle dotted grid across the plot matching web radial-gradient background
				for gx := r.X + 10; gx < r.X+r.W-4; gx += 14 {
					for gy := r.Y + 10; gy < r.Y+r.H-4; gy += 14 {
						p.Fill(ui.Rect{X: gx, Y: gy, W: 1.4, H: 1.4}, dotGrid, 0.7)
					}
				}

				drawSeries := func(pts []timePoint, col s.Color, step, fill, dashed bool) {
					if len(pts) == 0 {
						return
					}
					var line [][2]float32
					var prevY float32
					for i, pt := range pts {
						px := r.X + 8 + float32(float64(pt.time)/dur)*(r.W-16)
						py := r.Y + r.H - 10 - float32(pt.value/maxVal)*(r.H-20)
						if step && i > 0 {
							line = append(line, [2]float32{px, prevY})
						}
						line = append(line, [2]float32{px, py})
						prevY = py
					}
					if step {
						line = append(line, [2]float32{r.X + r.W - 8, prevY})
					}
					if fill && len(line) > 1 {
						var area ui.Path
						area.MoveTo(line[0][0], r.Y+r.H)
						for _, pt := range line {
							area.LineTo(pt[0], pt[1])
						}
						area.LineTo(line[len(line)-1][0], r.Y+r.H)
						area.Close()
						p.FillPath(&area, col.Alpha(0.20))
					}
					if dashed {
						for i := 1; i < len(line); i++ {
							drawDashedLine(p, line[i-1][0], line[i-1][1], line[i][0], line[i][1], 4, 4, 1.3, col)
						}
					} else {
						p.StrokePolyline(line, 1.5, col)
					}
					for _, pt := range pts {
						px := r.X + 8 + float32(float64(pt.time)/dur)*(r.W-16)
						py := r.Y + r.H - 10 - float32(pt.value/maxVal)*(r.H-20)
						selected := chosen != nil && pt.event != nil && chosen.ID == pt.event.ID
						isHov := hovered != nil && hovered.pt.event != nil && pt.event != nil && hovered.pt.event.ID == pt.event.ID
						if selected || isHov {
							p.Border(ui.Rect{X: px - 6, Y: py - 6, W: 12, H: 12}, col, 1.5, 6)
							p.Fill(ui.Rect{X: px - 4, Y: py - 4, W: 8, H: 8}, bgCol, 4)
						}
						p.Fill(ui.Rect{X: px - 3, Y: py - 3, W: 6, H: 6}, col, 3)
					}
				}
				drawSeries(heapPts, s.Hex("#2563eb"), false, true, false)
				drawSeries(goalPts, s.Hex("#7c3aed"), true, false, true)

				if hovered != nil {
					tipTxt := fmt.Sprintf("%s\n%s: %s", formatNS(hovered.pt.time), hovered.label, formatMiB(hovered.pt.value))
					tl := p.ShapeText(tipTxt, s.Of(s.FontSize(11)), 220)
					boxW := tl.Width + 16
					boxH := tl.Height + 12
					bx := min(max(r.X+4, hovered.x+8), r.X+r.W-boxW-4)
					by := max(r.Y+4, hovered.y-boxH-8)
					cardBg := p.Theme().Resolve(colorMainBg)
					cardBdr := p.Theme().Resolve(colorCardBorder)
					txtCol := p.Theme().Resolve(colorNavActiveTxt)
					p.Fill(ui.Rect{X: bx, Y: by, W: boxW, H: boxH}, cardBg, 8)
					p.Border(ui.Rect{X: bx, Y: by, W: boxW, H: boxH}, cardBdr, 1, 8)
					p.Text(tl, bx+8, by+6, txtCol)
				}
			})

			findNearest := func(evX, evY float32, maxD float32) (*hoveredMetric, *analysis.Event) {
				if plotRect.W <= 16 {
					return nil, nil
				}
				dur := max(float64(tr.Duration), 1)
				var bestHov *hoveredMetric
				var bestEv *analysis.Event
				bestDist := float32(1e9)
				checkSeries := func(label string, col s.Color, list []timePoint) {
					for _, pt := range list {
						px := 8 + float32(float64(pt.time)/dur)*(plotRect.W-16)
						py := plotRect.H - 10 - float32(pt.value/maxVal)*(plotRect.H-20)
						dx := evX - px
						dy := evY - py
						d := float32(math.Hypot(float64(dx), float64(dy)))
						if d < bestDist && d <= maxD {
							bestDist = d
							bestEv = pt.event
							bestHov = &hoveredMetric{
								label: label, color: col, pt: pt,
								x: plotRect.X + px, y: plotRect.Y + py,
							}
						}
					}
				}
				checkSeries("Heap in use", s.Hex("#2563eb"), heapPts)
				checkSeries("GC target", s.Hex("#7c3aed"), goalPts)
				return bestHov, bestEv
			}

			plot.OnHover(func(in bool) {
				if !in {
					hovered = nil
					plot.Repaint()
				}
			})
			plot.OnPointer(func(ev ui.PointerEvent) {
				switch ev.Kind {
				case ui.PointerMove:
					h, _ := findNearest(ev.X, ev.Y, 20)
					hovered = h
					plot.Repaint()
				case ui.PointerPress:
					_, best := findNearest(ev.X, ev.Y, 22)
					if best == nil {
						// Fallback: nearest X sample even if Y differs slightly.
						dur := max(float64(tr.Duration), 1)
						bestX := float32(18)
						for _, list := range [][]timePoint{heapPts, goalPts} {
							for _, pt := range list {
								px := 8 + float32(float64(pt.time)/dur)*(plotRect.W-16)
								if d := float32(math.Abs(float64(ev.X - px))); d < bestX {
									bestX = d
									best = pt.event
								}
							}
						}
					}
					if best != nil {
						l.selectEvent(best)
					}
				}
			})
			ui.Effect(func() {
				_ = l.chosenEvent.Get()
				plot.Repaint()
			})
		})

		ui.Row().Style(s.Of(s.Width(s.Fill), s.Padding(0, 0, 0, 50))).Children(func() {
			ui.Text(formatNS(0)).Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
			ui.Spacer()
			ui.Text(formatNS(tr.Duration)).Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
		})

		// Active memory reading footer matching web MemoryTrend
		ui.Box().Style(s.Of(
			s.Width(s.Fill), s.Padding(10, 0, 0, 0),
			s.BorderWidth(1, 0, 0, 0), s.BorderColor(colorCardBorder),
		)).Children(func() {
			ui.Text(func() string {
				ev := l.chosenEvent.Get()
				if ev == nil {
					return "Select a sample to inspect its value and time."
				}
				switch ev.Category {
				case "/memory/classes/heap/objects:bytes":
					return fmt.Sprintf("Heap in use: %s at %s", formatMiB(float64(ev.Value)), formatNS(ev.Time))
				case "/gc/heap/goal:bytes":
					return fmt.Sprintf("GC target: %s at %s", formatMiB(float64(ev.Value)), formatNS(ev.Time))
				default:
					return "Select a sample to inspect its value and time."
				}
			}).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
		})
	})
}

func drawDashedLine(p *ui.Painter, x0, y0, x1, y1, dashLen, gapLen, width float32, col s.Color) {
	dx, dy := x1-x0, y1-y0
	length := float32(math.Hypot(float64(dx), float64(dy)))
	if length <= 0 {
		return
	}
	ux, uy := dx/length, dy/length
	for dist := float32(0); dist < length; dist += dashLen + gapLen {
		end := min(dist+dashLen, length)
		p.Line(x0+ux*dist, y0+uy*dist, x0+ux*end, y0+uy*end, width, col)
	}
}

func (l *labWindow) profilesTabView() {
	ui.Dynamic(func() {
		r := l.report.Get()
		if r == nil || len(r.Profiles) == 0 {
			l.emptyStateCard(
				iconLayers,
				"No profiles collected",
				"Collect CPU and memory profiles to find where your program spends time or allocates memory. Choose a profile and sample type, then filter the function list. You can also import an existing pprof file.",
				"Collect profiles",
				func() { l.runExperiment(ui.Current(), map[string]string{"mode": "profile"}) },
			)
			return
		}
		keys := make([]string, 0, len(r.Profiles))
		for k := range r.Profiles {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		chosenKey := l.profileKey.Get()
		if chosenKey == "" || r.Profiles[chosenKey] == nil {
			chosenKey = keys[0]
		}
		prof := r.Profiles[chosenKey]
		if prof == nil {
			return
		}
		sampleOpts := make([]string, len(prof.Types))
		for i, t := range prof.Types {
			unit := ""
			if i < len(prof.Units) {
				unit = prof.Units[i]
			}
			sampleOpts[i] = t + " · " + unit
		}

		ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(12))).Children(func() {
			ui.Text("Inspect function samples").Style(s.Of(s.FontSize(18), s.FontWeight(s.Medium)))
			ui.Text("Choose a profile and sample type, then filter by function name. Flat values describe samples attributed to the function itself. Cumulative values include functions it calls. Cumulative rows overlap, so adding them together would count some samples more than once.").
				Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))

			ui.Row().Style(s.Of(s.Width(s.Fill), s.Gap(8), s.Wrap(true), s.Align(s.Center))).Children(func() {
				l.compactSelect(l.profileKey, "Profile", keys, func(_ string) {
					l.profileSampleIdx.Set(0)
					l.flameZoomPath.Set("")
					l.flameSelected.Set("")
				})
				if len(sampleOpts) > 0 {
					l.compactSelect(l.profileSampleLabel, "Sample type", sampleOpts, func(chosen string) {
						for i, o := range sampleOpts {
							if o == chosen {
								l.profileSampleIdx.Set(i)
								break
							}
						}
					})
				}
				ui.TextInput(l.profileSearch).Placeholder("Filter functions…").Label("Filter profile functions").
					Style(s.Of(s.Grow(1), s.MinWidth(140), s.FontSize(13)))
			})

			if len(prof.Samples) == 0 {
				l.noticeBanner("No samples were recorded. Short programs may finish before a CPU sample is taken.", false)
			}

			// Interactive Sampled Flamegraph + Package Legend + Frame details
			l.flamegraphView(prof)

			// Function samples table (clickable to inspect in Frame details)
			ui.Dynamic(func() {
				idx := l.profileSampleIdx.Get()
				if idx < 0 || idx >= len(prof.Types) {
					idx = 0
				}
				q := strings.ToLower(strings.TrimSpace(l.profileSearch.Get()))
				rows := make([]*analysis.Function, 0, len(prof.Functions))
				for _, fn := range prof.Functions {
					if q == "" || strings.Contains(strings.ToLower(fn.Name), q) {
						rows = append(rows, fn)
					}
				}
				sort.Slice(rows, func(i, j int) bool {
					return sampleAt(rows[i].Cumulative, idx) > sampleAt(rows[j].Cumulative, idx)
				})
				total := max(sampleAt(prof.Total, idx), 1)

				ui.Column().Style(s.Of(
					s.Width(s.Fill), s.Radius(8), s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Overflow(s.Clip),
				)).Children(func() {
					ui.Row().Style(s.Of(s.Width(s.Fill), s.Padding(8, 12), s.Background(colorBannerBg), s.BorderWidth(0, 0, 1, 0), s.BorderColor(colorCardBorder))).Children(func() {
						ui.Text("Function").Style(s.Of(s.Grow(1), s.FontSize(12), s.FontWeight(s.Medium), s.TextColor(colorNavText)))
						ui.Text("Flat").Style(s.Of(s.Width(80), s.FontSize(12), s.FontWeight(s.Medium), s.TextColor(colorNavText), s.TextAlign(s.End)))
						ui.Text("Cumulative").Style(s.Of(s.Width(96), s.FontSize(12), s.FontWeight(s.Medium), s.TextColor(colorNavText), s.TextAlign(s.End)))
					})
					for _, fn := range rows[:min(50, len(rows))] {
						fnItem := fn
						flat := sampleAt(fnItem.Flat, idx)
						cum := sampleAt(fnItem.Cumulative, idx)
						pct := min(100, max(0, float32(float64(cum)/float64(total)*100)))
						ui.ButtonBase().Label(fnItem.Name).OnClick(func() {
							l.flameSelected.Set(fnItem.Name)
						}).Style(s.Of(
							s.Width(s.Fill), s.Padding(8, 12), s.BorderWidth(0, 0, 1, 0), s.BorderColor(colorCardBorder),
							s.Hover(s.Background(colorNavHover)),
						)).Children(func() {
							ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(4))).Children(func() {
								ui.Row().Style(s.Of(s.Width(s.Fill), s.Align(s.Center))).Children(func() {
									ui.Text(fnItem.Name).Style(s.Of(s.Grow(1), s.FontSize(12), s.Font("monospace"), s.SingleLine(true)))
									ui.Textf("%d", flat).Style(s.Of(s.Width(80), s.FontSize(12), s.TextAlign(s.End)))
									ui.Textf("%d", cum).Style(s.Of(s.Width(96), s.FontSize(12), s.TextAlign(s.End)))
								})
								if pct > 0 {
									ui.Box().Style(s.Of(s.Width(s.Percent(pct)), s.Height(3), s.Radius(2), s.Background(packageColor(fnItem.Name, 58))))
								}
							})
						})
					}
				})
			})

			// Sampled call stacks section matching web ProfileView
			ui.Dynamic(func() {
				idx := l.profileSampleIdx.Get()
				if idx < 0 || idx >= len(prof.Types) {
					idx = 0
				}
				unit := ""
				if idx < len(prof.Units) {
					unit = prof.Units[idx]
				}
				ui.Text("Sampled call stacks").Style(s.Of(s.Padding(6, 0, 0, 0), s.FontSize(14), s.FontWeight(s.Semibold)))
				limit := min(100, len(prof.Samples))
				if limit == 0 {
					ui.Text("No sampled call stacks in this profile.").Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
					return
				}
				ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(4))).Children(func() {
					for i := 0; i < limit; i++ {
						smp := prof.Samples[i]
						topFn := "unresolved"
						if len(smp.Stack) > 0 && smp.Stack[0] != "" {
							topFn = smp.Stack[0]
						}
						summary := fmt.Sprintf("%d %s · %s", sampleAt(smp.Values, idx), unit, topFn)
						open := ui.NewSignal(false)
						co := ui.CollapsibleBase(open)
						co.Trigger.Label(summary).Style(s.Of(
							s.Width(s.Fill), s.Padding(6, 10), s.Radius(6), s.Gap(8), s.Align(s.Center),
							s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Hover(s.Background(colorNavHover)),
						)).Children(func() {
							ui.Icon(func() *ui.SVG {
								if open.Get() {
									return iconChevronDown
								}
								return iconChevronRight
							}).Style(s.Of(s.Width(13), s.Height(13), s.TextColor(colorNavText)))
							ui.Text(summary).Style(s.Of(s.Grow(1), s.FontSize(12), s.Font("monospace"), s.SingleLine(true)))
						})
						co.Panel(func(panel ui.Element) {
							panel.Style(s.Of(s.Width(s.Fill), s.Padding(6, 12, 8, 20), s.Gap(3)))
							for j, frame := range smp.Stack {
								ui.Text(frame).Style(s.Of(s.Padding(0, 0, 0, float32(j*8)), s.FontSize(11), s.Font("monospace"), s.TextColor(colorNavText))).Selectable()
							}
						})
					}
				})
				if len(prof.Samples) > 100 {
					ui.Textf("Showing 100 of %d stacks. All samples remain in the exported artifact.", len(prof.Samples)).
						Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
				}
			})
		})
	})
}

func sampleAt(vals []int64, idx int) int64 {
	if idx < 0 || idx >= len(vals) {
		return 0
	}
	return vals[idx]
}

type flameRect struct {
	box  ui.Rect
	node *flameNode
}

func (l *labWindow) flamegraphView(prof *analysis.Profile) {
	ui.Dynamic(func() {
		idx := l.profileSampleIdx.Get()
		if idx < 0 || idx >= len(prof.Types) {
			idx = 0
		}
		unit := ""
		if idx < len(prof.Units) {
			unit = prof.Units[idx]
		}
		sampleType := ""
		if idx < len(prof.Types) {
			sampleType = strings.ReplaceAll(prof.Types[idx], "_", " ")
		}
		root := buildProfileTree(prof, idx)
		if root.value <= 0 {
			return
		}
		query := strings.TrimSpace(l.profileSearch.Get())
		zoomName := l.flameZoomPath.Get()
		blocks, maxDepth := layoutFlameBlocks(root, zoomName)
		pkgs := topProfilePackages(prof, idx)

		canvasH := max(float32(180), float32(maxDepth+1)*30+12)

		ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(8), s.Padding(4, 0))).Children(func() {
			// Header: Sampled flamegraph + metric total
			ui.Row().Style(s.Of(s.Width(s.Fill), s.Align(s.Center))).Children(func() {
				ui.Text("Sampled flamegraph").Style(s.Of(s.FontSize(14), s.FontWeight(s.Semibold)))
				ui.Spacer()
				ui.Textf("%s · %s", sampleType, formatProfileWeight(root.value, unit)).
					Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
			})

			// Subtitle + search match summary
			subtitle := "Width shows sample weight, not elapsed time. Select a frame to inspect it; double-click to zoom into it."
			if query != "" {
				matched := flameMatchWeight(prof, idx, query)
				pct := float64(matched) / float64(max(root.value, 1)) * 100
				subtitle += fmt.Sprintf(" Frames matching %q appear in %.1f%% of samples.", query, pct)
			}
			ui.Text(subtitle).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))

			ui.Show(func() bool { return zoomName != "" }, func() {
				ui.Row().Style(s.Of(s.Width(s.Fill))).Children(func() {
					ui.Button("Reset zoom").OnClick(func() { l.flameZoomPath.Set("") })
				})
			})

			// Package legend row
			if len(pkgs) > 0 {
				ui.Row().Style(s.Of(s.Width(s.Fill), s.Wrap(true), s.Gap(10), s.Align(s.Center))).Children(func() {
					ui.Text("Colour shows the package:").Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
					for _, pkg := range pkgs {
						ui.Row().Style(s.Of(s.Gap(4), s.Align(s.Center))).Children(func() {
							ui.Box().Style(s.Of(s.Width(8), s.Height(8), s.Radius(2), s.Background(packageTileColor(pkg.name))))
							ui.Text(pkg.name).Style(s.Of(s.FontSize(11), s.Font("monospace"), s.TextColor(colorNavText)))
						})
					}
				})
			}

			// Scrollable flamegraph canvas
			ui.ScrollView().Style(s.Of(
				s.Width(s.Fill), s.MaxHeight(360), s.Radius(8),
				s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Background(colorBannerBg),
			)).Children(func() {
				canvas := ui.Box().Style(s.Of(
					s.Width(s.Fill), s.Height(canvasH), s.Cursor(s.CursorPointer),
				))
				var boxes []flameRect
				var canvasRect ui.Rect
				var hovered *flameRect

				canvas.Draw(func(p *ui.Painter, r ui.Rect) {
					canvasRect = r
					boxes = boxes[:0]
					selName := l.flameSelected.Peek()
					qLow := strings.ToLower(query)
					textCol := p.Theme().Resolve(s.LightDark(s.RGB(18, 18, 22), s.RGB(245, 247, 250)))
					shareCol := p.Theme().Resolve(s.LightDark(s.RGBA(18, 18, 22, 0.72), s.RGBA(245, 247, 250, 0.76)))
					white := s.RGB(255, 255, 255)
					borderSoft := p.Theme().Resolve(s.LightDark(s.RGBA(255, 255, 255, 0.55), s.RGBA(255, 255, 255, 0.14)))
					selOutline := p.Theme().Resolve(s.Hex("#2563eb"))
					matchOutline := p.Theme().Resolve(s.Hex("#d97706"))

					const rowH = float32(28)
					for _, b := range blocks {
						y := r.Y + r.H - float32(b.depth+1)*(rowH+2) - 4
						x := r.X + 4 + b.xFrac*(r.W-8)
						w := max(b.wFrac*(r.W-8)-1, 1.5)
						rect := ui.Rect{X: x, Y: y, W: w, H: rowH}
						boxes = append(boxes, flameRect{box: rect, node: b.node})

						matched := qLow != "" && strings.Contains(strings.ToLower(b.node.name), qLow)
						dimmed := qLow != "" && b.depth > 0 && !matched

						var col s.Color
						var txtCol, sCol s.Color
						if b.depth == 0 {
							col = colorBrandBlue
							txtCol = white
							sCol = s.RGBA(255, 255, 255, 0.85)
						} else {
							col = p.Theme().Resolve(packageTileColor(b.node.name))
							txtCol = textCol
							sCol = shareCol
						}
						if dimmed {
							col = col.Alpha(0.30)
							txtCol = txtCol.Alpha(0.35)
							sCol = sCol.Alpha(0.35)
						}
						p.Fill(rect, col, 4)
						p.Border(rect, borderSoft, 1, 4)

						if selName != "" && b.node.name == selName {
							p.Border(rect, selOutline, 2, 4)
						} else if matched {
							p.Border(rect, matchOutline, 1.5, 4)
						}

						if w > 52 {
							pctStr := fmt.Sprintf("%.1f%%", float64(b.node.value)/float64(max(root.value, 1))*100)
							shareW := float32(0)
							if w > 170 {
								shareTL := p.ShapeText(pctStr, s.Of(s.FontSize(10)), 0)
								shareW = shareTL.Width + 10
								p.Text(shareTL, rect.X+rect.W-shareTL.Width-6, rect.Y+(rect.H-shareTL.Height)/2, sCol)
							}
							nameTL := p.ShapeText(shortGoroutineName(b.node.name), s.Of(s.FontSize(11), s.Font("monospace")), max(w-12-shareW, 8))
							p.Text(nameTL, rect.X+6, rect.Y+(rect.H-nameTL.Height)/2, txtCol)
						}
					}

					if hovered != nil {
						pctStr := fmt.Sprintf("%.1f%% of total", float64(hovered.node.value)/float64(max(root.value, 1))*100)
						tipText := fmt.Sprintf("%s\n%s\nIncluding callees: %s · Self: %s",
							hovered.node.name,
							pctStr,
							formatProfileWeight(hovered.node.value, unit),
							formatProfileWeight(flameNodeSelf(hovered.node), unit),
						)
						tl := p.ShapeText(tipText, s.Of(s.FontSize(11)), 320)
						boxW := tl.Width + 18
						boxH := tl.Height + 14
						bx := min(max(r.X+6, hovered.box.X), r.X+r.W-boxW-6)
						by := hovered.box.Y - boxH - 6
						if by < r.Y+4 {
							by = hovered.box.Y + hovered.box.H + 6
						}
						cardBg := p.Theme().Resolve(colorMainBg)
						cardBdr := p.Theme().Resolve(colorCardBorder)
						tipTxt := p.Theme().Resolve(colorNavActiveTxt)
						p.Fill(ui.Rect{X: bx, Y: by, W: boxW, H: boxH}, cardBg, 8)
						p.Border(ui.Rect{X: bx, Y: by, W: boxW, H: boxH}, cardBdr, 1, 8)
						p.Text(tl, bx+9, by+7, tipTxt)
					}
				})

				hitFlameBox := func(evX, evY float32) *flameRect {
					if canvasRect.W <= 0 {
						return nil
					}
					wx, wy := canvasRect.X+evX, canvasRect.Y+evY
					for i := len(boxes) - 1; i >= 0; i-- {
						b := boxes[i].box
						if wx >= b.X && wx <= b.X+b.W && wy >= b.Y && wy <= b.Y+b.H {
							cp := boxes[i]
							return &cp
						}
					}
					return nil
				}

				canvas.OnHover(func(in bool) {
					if !in {
						hovered = nil
						canvas.Repaint()
					}
				})
				canvas.OnPointer(func(ev ui.PointerEvent) {
					switch ev.Kind {
					case ui.PointerMove:
						hovered = hitFlameBox(ev.X, ev.Y)
						canvas.Repaint()
					case ui.PointerPress:
						hit := hitFlameBox(ev.X, ev.Y)
						if hit == nil {
							return
						}
						if ev.Clicks >= 2 {
							if hit.node.name == "All samples" {
								l.flameZoomPath.Set("")
							} else {
								l.flameZoomPath.Set(hit.node.name)
							}
						}
						l.flameSelected.Set(hit.node.name)
					}
				})
				ui.Effect(func() {
					_ = l.flameSelected.Get()
					canvas.Repaint()
				})
			})

			// Frame details + Called from / Calls inspector below Flamegraph
			ui.Dynamic(func() {
				selName := l.flameSelected.Get()
				var selNode *flameNode
				if selName != "" {
					selNode = findFlameNode(root, selName)
				}

				ui.Column().Style(s.Of(
					s.Width(s.Fill), s.Padding(12, 0, 4, 0), s.Gap(8),
					s.BorderWidth(1, 0, 0, 0), s.BorderColor(colorCardBorder),
				)).Children(func() {
					hdr := "Frame details"
					title := "Select a function to inspect its samples"
					if selNode != nil {
						hdr = "Selected frame"
						title = selNode.name
					}
					ui.Text(hdr).Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
					ui.Text(title).Style(s.Of(s.FontSize(12), s.Font("monospace"), s.FontWeight(s.Medium))).Selectable()

					if selNode != nil {
						pct := float64(selNode.value) / float64(max(root.value, 1)) * 100
						ui.Row().Style(s.Of(s.Width(s.Fill))).Children(func() {
							ui.Text("Including callees").Style(s.Of(s.Grow(1), s.FontSize(12), s.TextColor(colorNavText)))
							ui.Textf("%s · %.1f%%", formatProfileWeight(selNode.value, unit), pct).Style(s.Of(s.FontSize(12)))
						})
						ui.Row().Style(s.Of(s.Width(s.Fill))).Children(func() {
							ui.Text("Self").Style(s.Of(s.Grow(1), s.FontSize(12), s.TextColor(colorNavText)))
							ui.Text(formatProfileWeight(flameNodeSelf(selNode), unit)).Style(s.Of(s.FontSize(12)))
						})
						ui.Text("Self excludes samples attributed to called functions.").
							Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))

						if selNode != root {
							ui.Row().Style(s.Of(s.Width(s.Fill))).Children(func() {
								ui.Button("Zoom to this frame").OnClick(func() {
									l.flameZoomPath.Set(selNode.name)
								})
							})
						}

						callers, callees := flameNeighbours(root, selNode.name)
						if len(callers) > 0 || len(callees) > 0 {
							ui.Row().Style(s.Of(s.Width(s.Fill), s.Padding(6, 0, 0, 0), s.Gap(16), s.Align(s.Start))).Children(func() {
								l.flameNeighbourCol("Called from", callers, unit)
								l.flameNeighbourCol("Calls", callees, unit)
							})
						}
					} else {
						ui.Text("Hover or focus for a preview. Select to keep the details here.").
							Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
					}
				})
			})
		})
	})
}

func (l *labWindow) flameNeighbourCol(title string, list []namedWeight, unit string) {
	ui.Column().Style(s.Of(s.Grow(1), s.Gap(4))).Children(func() {
		ui.Text(title).Style(s.Of(s.FontSize(11), s.FontWeight(s.Medium), s.TextColor(colorNavText)))
		if len(list) == 0 {
			ui.Text("None recorded").Style(s.Of(s.FontSize(11), s.TextColor(colorMutedLabel)))
			return
		}
		for _, entry := range list {
			item := entry
			ui.ButtonBase().Label(item.name).OnClick(func() {
				l.flameSelected.Set(item.name)
			}).Style(s.Of(
				s.Width(s.Fill), s.Padding(3, 6), s.Radius(6), s.Gap(8), s.Align(s.Center),
				s.Hover(s.Background(colorNavHover)),
			)).Children(func() {
				ui.Text(shortGoroutineName(item.name)).Style(s.Of(s.Grow(1), s.FontSize(12), s.Font("monospace"), s.SingleLine(true)))
				ui.Text(formatProfileWeight(item.value, unit)).Style(s.Of(s.FontSize(11), s.TextColor(colorNavText), s.NoShrink(true)))
			})
		}
	})
}

func (l *labWindow) compactActionButton(label string, icon *ui.SVG, onClick func()) {
	ui.ButtonBase().Label(label).OnClick(onClick).
		Style(s.Of(
			s.Padding(6, 12), s.Radius(6), s.Gap(6),
			s.Background(colorBannerBtnBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
			s.Hover(s.Background(colorNavHover)),
		)).
		Children(func() {
			ui.Icon(icon).Style(s.Of(s.Width(14), s.Height(14), s.TextColor(colorNavText)))
			ui.Text(label).Style(s.Of(s.FontSize(12), s.FontWeight(s.Medium)))
		})
}

func (l *labWindow) eventInspectorSection() {
	ui.Column().Style(s.Of(
		s.Width(s.Fill), s.Padding(12), s.Radius(10), s.Gap(10),
		s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Background(colorBannerBg),
	)).Children(func() {
		co := ui.CollapsibleBase(l.inspectorOpen)
		co.Trigger.Label("Event details").Style(s.Of(s.Width(s.Fill), s.Align(s.Center), s.Gap(8))).Children(func() {
			ui.Icon(iconSearch).Style(s.Of(s.Width(13), s.Height(13), s.TextColor(colorNavText)))
			ui.Text("Event details").Style(s.Of(s.FontSize(12), s.FontWeight(s.Semibold)))
			ui.Spacer()
			ui.Icon(func() *ui.SVG {
				if l.inspectorOpen.Get() {
					return iconChevronDown
				}
				return iconChevronRight
			}).Style(s.Of(s.Width(14), s.Height(14), s.TextColor(colorNavText)))
		})
		co.Panel(func(panel ui.Element) {
			panel.Style(s.Of(s.Width(s.Fill), s.Gap(10), s.Padding(6, 0, 0, 0)))
			ui.Dynamic(func() {
				ev := l.chosenEvent.Get()
				if ev == nil {
					return
				}
				state := ev.To
				if state == "" {
					state = ev.Kind
				}
				stateCol := waterfallStateColor(state)
				ui.Row().Style(s.Of(s.Width(s.Fill), s.Align(s.Center), s.Gap(8))).Children(func() {
					ui.Box().Style(s.Of(s.Padding(2, 8), s.Radius(999), s.Background(stateCol.Alpha(0.14)))).Children(func() {
						ui.Text(state).Style(s.Of(s.FontSize(11), s.FontWeight(s.Semibold), s.TextColor(stateCol)))
					})
					title := fmt.Sprintf("G%d", ev.G)
					if ev.Reason != "" {
						title += " · " + ev.Reason
					}
					ui.Text(title).Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium)))
					ui.Spacer()
					ui.Text(formatNS(ev.Time)).Style(s.Of(s.FontSize(11), s.Font("monospace"), s.TextColor(colorNavText)))
				})

				ui.Column().Style(s.Of(
					s.Width(s.Fill), s.Padding(8, 0), s.Gap(6),
					s.BorderWidth(1, 0, 1, 0), s.BorderColor(colorCardBorder),
				)).Children(func() {
					l.contextChip("Goroutine", "G", ev.G)
					l.contextChip("Processor", "P", ev.P)
					l.contextChip("OS thread", "M", ev.M)
				})

				if ev.Explanation != "" {
					ui.Text(ev.Explanation).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
				}

				stack := ev.ResourceStack
				if len(stack) == 0 {
					stack = ev.Stack
				}
				ui.Row().Style(s.Of(s.Width(s.Fill), s.Align(s.Center))).Children(func() {
					ui.Text("Call stack").Style(s.Of(s.FontSize(12), s.FontWeight(s.Semibold)))
					ui.Spacer()
					ui.Textf("%d frames", len(stack)).Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
				})
				if len(stack) == 0 {
					ui.Text("No stack recorded for this event.").Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
				}
				for i, f := range stack {
					ui.Column().Style(s.Of(
						s.Width(s.Fill), s.Padding(6, 8), s.Radius(6),
						s.Background(colorMainBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
					)).Children(func() {
						ui.Row().Style(s.Of(s.Width(s.Fill), s.Gap(8), s.Align(s.Center))).Children(func() {
							ui.Textf("%d", i+1).Style(s.Of(s.Width(18), s.FontSize(11), s.TextColor(colorNavText)))
							ui.Text(f.Function).Style(s.Of(s.Grow(1), s.FontSize(12), s.Font("monospace"), s.SingleLine(true)))
							ui.Textf("%s:%d", filepath.Base(f.File), f.Line).Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
						})
					})
				}

				if ev.Detail != "" {
					rawOpen := ui.NewSignal(false)
					coRaw := ui.CollapsibleBase(rawOpen)
					coRaw.Trigger.Label("Raw event evidence").Style(s.Of(s.Padding(2, 0), s.Gap(6), s.Align(s.Center))).Children(func() {
						ui.Icon(iconChevronRight).Style(s.Of(s.Width(12), s.Height(12), s.TextColor(colorNavText)))
						ui.Text("Raw event evidence").Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
					})
					coRaw.Panel(func(panel ui.Element) {
						ui.Text(ev.Detail).Style(s.Of(s.FontSize(11), s.Font("monospace"))).Selectable()
					})
				}
			})
		})
	})
}

func (l *labWindow) contextChip(label, prefix string, id int64) {
	val := "Not recorded"
	if id >= 0 {
		val = fmt.Sprintf("%s%d", prefix, id)
	}
	var fg, bg s.Color
	switch prefix {
	case "P":
		fg = s.LightDark(s.Hex("#7c3aed"), s.Hex("#c4b5fd"))
		bg = s.LightDark(s.Hex("#f3e8ff"), s.RGBA(124, 58, 237, 0.18))
	case "M":
		fg = s.LightDark(s.Hex("#0f766e"), s.Hex("#5eead4"))
		bg = s.LightDark(s.Hex("#ccfbf1"), s.RGBA(15, 118, 110, 0.18))
	default:
		fg = s.LightDark(s.Hex("#2563eb"), s.Hex("#93c5fd"))
		bg = s.LightDark(s.Hex("#dbeafe"), s.RGBA(37, 99, 235, 0.18))
	}
	ui.Row().Style(s.Of(s.Width(s.Fill), s.Align(s.Center), s.Gap(8))).Children(func() {
		ui.Box().Style(s.Of(
			s.Width(22), s.Height(22), s.Radius(5), s.Background(bg),
			s.Align(s.Center), s.Justify(s.Center), s.NoShrink(true),
		)).Children(func() {
			ui.Text(prefix).Style(s.Of(s.FontSize(11), s.Font("monospace"), s.FontWeight(s.Medium), s.TextColor(fg)))
		})
		ui.Text(label).Style(s.Of(s.Grow(1), s.FontSize(11), s.TextColor(colorNavText)))
		ui.Text(val).Style(s.Of(s.FontSize(12), s.Font("monospace"), s.FontWeight(s.Medium)))
	})
}

func (l *labWindow) selectedSegmentPosition() (int64, int, int) {
	ev := l.chosenEvent.Get()
	tr := l.trace.Get()
	if ev == nil || tr == nil {
		return 0, -1, 0
	}
	for _, g := range tr.Goroutines {
		if g == nil || g.ID != ev.G {
			continue
		}
		var valid []analysis.Segment
		for _, seg := range g.Segments {
			if seg.End > seg.Start && seg.State != "NotExist" && l.eventByID(seg.Event) != nil {
				valid = append(valid, seg)
			}
		}
		for i, seg := range valid {
			if seg.Event == ev.ID {
				return g.ID, i, len(valid)
			}
		}
	}
	return ev.G, -1, 0
}

func (l *labWindow) stepSelectedInterval(delta int) {
	ev := l.chosenEvent.Peek()
	tr := l.trace.Peek()
	if ev == nil || tr == nil {
		return
	}
	for _, g := range tr.Goroutines {
		if g == nil || g.ID != ev.G {
			continue
		}
		var valid []analysis.Segment
		for _, seg := range g.Segments {
			if seg.End > seg.Start && seg.State != "NotExist" && l.eventByID(seg.Event) != nil {
				valid = append(valid, seg)
			}
		}
		for i, seg := range valid {
			if seg.Event == ev.ID {
				next := i + delta
				if next >= 0 && next < len(valid) {
					if target := l.eventByID(valid[next].Event); target != nil {
						l.playing.Set(false)
						l.selectEvent(target)
					}
				}
				return
			}
		}
	}
}

func (l *labWindow) stepPlayback(delta int) {
	tr := l.trace.Peek()
	if tr == nil || len(tr.Events) == 0 {
		return
	}
	curTime := int64(float64(tr.Duration) * l.progress.Peek() / 100.0)
	sorted := make([]*analysis.Event, len(tr.Events))
	for i := range tr.Events {
		sorted[i] = &tr.Events[i]
	}
	sort.Slice(sorted, func(i, j int) bool { return sorted[i].Time < sorted[j].Time })
	var target *analysis.Event
	if delta < 0 {
		for _, ev := range sorted {
			if ev.Time < curTime {
				target = ev
			}
		}
	} else {
		for _, ev := range sorted {
			if ev.Time > curTime {
				target = ev
				break
			}
		}
	}
	if target == nil {
		return
	}
	l.playing.Set(false)
	l.selectEvent(target)
	l.progress.Set(min(100, float64(target.Time)/max(float64(tr.Duration), 1)*100))
}

func (l *labWindow) togglePlayback(c *ui.Context) {
	if l.playing.Peek() {
		l.playing.Set(false)
		return
	}
	if l.progress.Peek() >= 100 {
		l.progress.Set(0)
	}
	l.playing.Set(true)
	if c == nil {
		return
	}
	go func() {
		ticker := time.NewTicker(50 * time.Millisecond)
		defer ticker.Stop()
		for range ticker.C {
			if !l.playing.Peek() {
				return
			}
			done := false
			c.Post(func() {
				if !l.playing.Peek() {
					done = true
					return
				}
				next := l.progress.Peek() + 1.5
				if next >= 100 {
					l.progress.Set(100)
					l.playing.Set(false)
					done = true
					return
				}
				l.progress.Set(next)
			})
			if done {
				return
			}
		}
	}()
}

// Secondary views inside "More views": Compiler, Learn/Interview, Compare, Repository, Distributed, Challenges, Tools.

func (l *labWindow) compilerTabView() {
	ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(12))).Children(func() {
		ui.Text("Inspect compiler output").Style(s.Of(s.FontSize(18), s.FontWeight(s.Medium)))
		ui.Text("Use escape analysis to see which values move to the heap and which functions Go can inline. View assembly for generated instructions, or enter a function name to inspect SSA. Results depend on your Go version and build flags.").
			Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))

		ui.Row().Style(s.Of(s.Gap(8), s.Wrap(true), s.Align(s.Center))).Children(func() {
			l.compactActionButton("Escape + inlining", iconBraces, func() {
				l.runExperiment(ui.Current(), map[string]string{"mode": "escape"})
			})
			l.compactActionButton("Assembly", iconBraces, func() {
				l.runExperiment(ui.Current(), map[string]string{"mode": "asm"})
			})
			l.compactActionButton("SSA", iconBraces, func() {
				l.runExperiment(ui.Current(), map[string]string{"mode": "ssa", "function": l.ssaFn.Peek()})
			})
			ui.Text("SSA function").Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
			ui.TextInput(l.ssaFn).Placeholder("main").Label("SSA function").Style(s.Of(s.Width(140), s.FontSize(12)))
		})

		ui.Box().Style(s.Of(
			s.Width(s.Fill), s.MinHeight(140), s.MaxHeight(340), s.Padding(12), s.Radius(8),
			s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Background(colorBannerBg), s.Overflow(s.Scroll),
		)).Children(func() {
			ui.Text(func() string {
				if r := l.report.Get(); r != nil && r.Output != "" {
					return r.Output
				}
				return "Run a compiler tool to inspect its output."
			}).Style(s.Of(s.Font("monospace"), s.FontSize(11))).Selectable()
		})

		ui.Dynamic(func() {
			r := l.report.Get()
			if r == nil {
				return
			}
			ssaHTML := r.Artifacts["ssa.html"]
			if len(ssaHTML) == 0 {
				return
			}
			l.compactActionButton("Download compiler SSA document", iconDownload, func() {
				l.saveArtifact("ssa.html", ssaHTML)
			})
		})
	})
}

func (l *labWindow) learnTabView() {
	ui.Show(func() bool { return l.selectedLab.Get() == "" }, func() {
		l.emptyStateCard(
			iconBookOpen,
			"Try a concurrency pattern",
			"Choose a concurrency pattern to read its Go code and explanation. Run the suggested experiments, change the example, and compare the trace. Use the questions to explain what happened and check your understanding.",
			"Open the first example",
			func() {
				if len(l.catalog) > 0 {
					l.chooseLab(l.catalog[0])
				}
			},
		)
	}, func() {
		ui.Dynamic(func() {
			item, ok := l.currentLab()
			if !ok {
				return
			}
			ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(12))).Children(func() {
				ui.Column().Style(s.Of(s.Width(s.Fill), s.Align(s.Center), s.Gap(8))).Children(func() {
					ui.Box().Style(s.Of(s.Padding(2, 10), s.Radius(999), s.Background(colorBannerBg))).Children(func() {
						ui.Text(item.Category).Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
					})
					ui.Text(func() string {
						if l.activeView.Get() == viewInterview && item.Question != "" {
							return item.Question
						}
						return item.Title
					}).Style(s.Of(s.FontSize(18), s.FontWeight(s.Medium), s.TextAlign(s.Center), s.MaxWidth(640)))
					ui.Text(item.Description).
						Style(s.Of(s.FontSize(14), s.TextColor(colorNavText), s.TextAlign(s.Center), s.MaxWidth(640)))
				})

				if item.Diagram != "" {
					ui.Row().Style(s.Of(
						s.Width(s.Fill), s.Padding(10, 12), s.Radius(8), s.Gap(10),
						s.Background(colorBannerBg), s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Align(s.Center),
					)).Children(func() {
						ui.Icon(iconGitBranch).Style(s.Of(s.Width(18), s.Height(18), s.TextColor(colorBrandBlue), s.NoShrink(true)))
						ui.Column().Style(s.Of(s.Grow(1), s.Gap(2))).Children(func() {
							ui.Text(item.Diagram).Style(s.Of(s.FontSize(12), s.Font("monospace")))
							ui.Text("Conceptual structure, not a runtime observation").
								Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
						})
					})
				}

				ui.Show(func() bool {
					return l.variant.Get() == "production" && item.ProductionNote != ""
				}, func() {
					ui.Box().Style(s.Of(
						s.Width(s.Fill), s.Padding(10, 12), s.Radius(8),
						s.Background(colorBannerBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
					)).Children(func() {
						ui.Text(item.ProductionNote).Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))
					})
				})

				if len(item.Experiments) > 0 {
					ui.Text("Try an experiment").Style(s.Of(s.FontSize(15), s.FontWeight(s.Semibold)))
					for i, ex := range item.Experiments {
						ui.Textf("%d. %s", i+1, ex).Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))
					}
				}

				if item.Exercise != "" {
					ui.Text("Explain what you observed").Style(s.Of(s.FontSize(15), s.FontWeight(s.Semibold)))
					ui.Text(item.Exercise).Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))
				}

				ui.TextArea(l.prediction).
					Placeholder("Your reasoning, evidence, and remaining uncertainty…").
					Lines(3, 6).
					Label("Interview answer").
					Style(s.Of(s.Width(s.Fill), s.FontSize(14)))

				ui.ButtonBase().Label(func() string {
					if l.showAnswer.Get() {
						return "Hide explanation"
					}
					return "Reveal explanation"
				}).OnClick(func() {
					l.showAnswer.Set(!l.showAnswer.Peek())
				}).Style(s.Of(
					s.Padding(7, 12), s.Radius(6), s.Gap(6),
					s.Background(colorBannerBtnBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
					s.Hover(s.Background(colorNavHover)),
				)).Children(func() {
					ui.Text(func() string {
						if l.showAnswer.Get() {
							return "Hide explanation"
						}
						return "Reveal explanation"
					}).Style(s.Of(s.FontSize(12), s.FontWeight(s.Medium)))
					ui.Icon(iconChevronDown).Style(s.Of(s.Width(14), s.Height(14), s.TextColor(colorNavText)))
				})

				ui.Show(l.showAnswer, func() {
					ui.Box().Style(s.Of(
						s.Width(s.Fill), s.Padding(12), s.Radius(8),
						s.Background(colorBannerBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
					)).Children(func() {
						ui.Text(item.Answer).Style(s.Of(s.FontSize(13)))
					})
				})

				ui.Text("Break this pattern").Style(s.Of(s.Padding(4, 0, 0, 0), s.FontSize(15), s.FontWeight(s.Semibold)))
				l.compactActionButton("Load the broken variant", iconArrowUpRight, func() {
					l.switchVariant("broken")
				})

				ui.Text("Prerequisites").Style(s.Of(s.Padding(4, 0, 0, 0), s.FontSize(15), s.FontWeight(s.Semibold)))
				if len(item.Prerequisites) > 0 {
					ui.Row().Style(s.Of(s.Width(s.Fill), s.Wrap(true), s.Gap(8))).Children(func() {
						for _, prereqID := range item.Prerequisites {
							pid := prereqID
							title := pid
							prereqLab, found := l.findLab(pid)
							if found {
								title = prereqLab.Title
							}
							ui.ButtonBase().Label(title).OnClick(func() {
								if found {
									l.chooseLab(prereqLab)
								}
							}).Style(s.Of(
								s.MinHeight(38), s.Padding(6, 12), s.Radius(8), s.Gap(8), s.Align(s.Center),
								s.Background(colorBannerBtnBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
								s.Hover(s.Background(colorNavHover)),
							)).Children(func() {
								ui.Icon(iconBookOpen).Style(s.Of(s.Width(14), s.Height(14), s.TextColor(colorBrandBlue)))
								ui.Text(title).Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium)))
							})
						}
					})
				}

				ui.Text("Primary references").Style(s.Of(s.Padding(4, 0, 0, 0), s.FontSize(15), s.FontWeight(s.Semibold)))
				if len(item.References) > 0 {
					ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(6), s.Align(s.Start))).Children(func() {
						for _, rawURL := range item.References {
							refURL := rawURL
							label := formatReferenceLabel(refURL)
							ui.ButtonBase().Label(label).OnClick(func() {
								if c := ui.Current(); c != nil {
									c.OpenURL(refURL)
								}
							}).Style(s.Of(
								s.Padding(6, 10), s.Radius(6), s.Gap(6), s.Align(s.Center),
								s.Background(colorBannerBg), s.Hover(s.Background(colorNavHover)),
							)).Children(func() {
								ui.Text(label).Style(s.Of(s.FontSize(12), s.TextColor(colorBrandBlue)))
								ui.Icon(iconArrowUpRight).Style(s.Of(s.Width(12), s.Height(12), s.TextColor(colorBrandBlue)))
							})
						}
					})
				}
			})
		})
	})
}

func formatReferenceLabel(raw string) string {
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return raw
	}
	return u.Hostname() + u.Path
}

func (l *labWindow) compareTabView() {
	ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(12))).Children(func() {
		ui.Text("Compare experiment results").Style(s.Of(s.FontSize(18), s.FontWeight(s.Medium)))
		ui.Text("Run an experiment twice or import a second report to compare durations and goroutine counts. Change the processor count to test parallelism. Timing includes instrumentation overhead, and waiting time sums across goroutines. These results are not a controlled benchmark.").
			Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))

		ui.Dynamic(func() {
			prev, cur := l.previousReport.Get(), l.report.Get()
			if prev == nil || cur == nil {
				l.noticeBanner("Run at least two experiments or import a second report.", false)
				return
			}
			rows := [][3]string{
				{"Wall time", fmt.Sprintf("%.1f ms", prev.DurationMS), fmt.Sprintf("%.1f ms", cur.DurationMS)},
				{"Trace duration", formatNS(traceDuration(prev.Trace)), formatNS(traceDuration(cur.Trace))},
				{"Goroutines", traceGoroutinesOrNA(prev.Trace), traceGoroutinesOrNA(cur.Trace)},
				{"Waiting sum", formatNS(waitingTimeNS(prev.Trace)), formatNS(waitingTimeNS(cur.Trace))},
				{"Allocations", statOrNA(prev.Stats, "allocObjects"), statOrNA(cur.Stats, "allocObjects")},
				{"GC cycles", statOrNA(prev.Stats, "gcCycles"), statOrNA(cur.Stats, "gcCycles")},
			}
			ui.Column().Style(s.Of(s.Width(s.Fill), s.Radius(8), s.BorderWidth(1), s.BorderColor(colorCardBorder))).Children(func() {
				ui.Row().Style(s.Of(s.Width(s.Fill), s.Padding(8, 12), s.Background(colorBannerBg))).Children(func() {
					ui.Text("Measurement").Style(s.Of(s.Grow(1), s.FontSize(12), s.FontWeight(s.Medium)))
					ui.Text("Previous").Style(s.Of(s.Width(100), s.FontSize(12), s.FontWeight(s.Medium)))
					ui.Text("Current").Style(s.Of(s.Width(100), s.FontSize(12), s.FontWeight(s.Medium)))
				})
				for _, r := range rows {
					ui.Row().Style(s.Of(s.Width(s.Fill), s.Padding(8, 12), s.BorderWidth(1, 0, 0, 0), s.BorderColor(colorCardBorder))).Children(func() {
						ui.Text(r[0]).Style(s.Of(s.Grow(1), s.FontSize(12)))
						ui.Text(r[1]).Style(s.Of(s.Width(100), s.FontSize(12), s.TextColor(colorNavText)))
						ui.Text(r[2]).Style(s.Of(s.Width(100), s.FontSize(12)))
					})
				}
			})
		})

		ui.Row().Style(s.Of(s.Gap(8), s.Wrap(true))).Children(func() {
			for _, p := range []int{1, 2, 4, 8} {
				procs := p
				ui.ButtonBase().Label(fmt.Sprintf("Run with P=%d", procs)).
					Disabled(l.busy).
					OnClick(func() {
						l.procsLabel.Set(strconv.Itoa(procs))
						l.runExperiment(ui.Current(), map[string]string{"gomaxprocs": strconv.Itoa(procs)})
					}).
					Style(s.Of(
						s.Padding(6, 12), s.Radius(6), s.Gap(6),
						s.Background(colorBannerBtnBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
						s.Hover(s.Background(colorNavHover)),
					)).
					Children(func() {
						ui.Icon(iconPlay).Style(s.Of(s.Width(14), s.Height(14), s.TextColor(colorNavText)))
						ui.Textf("Run with P=%d", procs).Style(s.Of(s.FontSize(12), s.FontWeight(s.Medium)))
					})
			}
		})

		ui.Text("Session captures").Style(s.Of(s.Padding(6, 0, 0, 0), s.FontSize(14), s.FontWeight(s.Semibold)))
		ui.Dynamic(func() {
			runs := l.runs.Get()
			if len(runs) == 0 {
				ui.Text("No captures in this session yet.").Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
				return
			}
			ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(6))).Children(func() {
				for idx, run := range runs {
					item := run
					status := "completed"
					if item.report.Error != "" {
						status = "failed"
					}
					ui.ButtonBase().Label(fmt.Sprintf("#%d · %s", idx+1, item.report.Mode)).
						OnClick(func() {
							l.applyReport(item.report)
						}).
						Style(s.Of(
							s.Width(s.Fill), s.Padding(8, 12), s.Radius(8), s.Gap(8), s.Align(s.Center),
							s.Background(colorMainBg), s.BorderWidth(1), s.BorderColor(colorCardBorder),
							s.Hover(s.Background(colorNavHover)),
						)).
						Children(func() {
							ui.Icon(iconActivity).Style(s.Of(s.Width(14), s.Height(14), s.TextColor(colorBrandBlue)))
							ui.Textf("#%d · %s", idx+1, item.report.Mode).Style(s.Of(s.Grow(1), s.FontSize(12), s.FontWeight(s.Medium)))
							ui.Textf("%.1f ms · %s", item.report.DurationMS, status).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
						})
				}
			})
		})
	})
}

func traceDuration(t *analysis.Trace) int64 {
	if t == nil {
		return 0
	}
	return t.Duration
}

func traceGoroutinesOrNA(t *analysis.Trace) string {
	if t == nil {
		return "n/a"
	}
	return fmt.Sprintf("%d", len(t.Goroutines))
}

func statOrNA(stats map[string]any, key string) string {
	if stats == nil {
		return "n/a"
	}
	v, ok := stats[key]
	if !ok || v == nil {
		return "n/a"
	}
	return statString(v)
}

func (l *labWindow) repositoryTabView() {
	ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(12))).Children(func() {
		ui.Text("Run a local Go project").Style(s.Of(s.FontSize(18), s.FontWeight(s.Medium)))
		ui.Text("Enter your repository path and main package entry to trace or profile local Go code directly on your machine.").
			Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))
		ui.Row().Style(s.Of(s.Width(s.Fill), s.Gap(8), s.Align(s.Center))).Children(func() {
			ui.TextInput(l.repoDir).Placeholder("D:\\path\\to\\repo").Label("Repository directory").Style(s.Of(s.Grow(1)))
			ui.Button("Browse…").OnClick(func() { l.browseRepository(ui.Current()) })
		})
		ui.TextInput(l.repoEntry).Placeholder(".").Label("Package entry").Style(s.Of(s.Width(220)))
		ui.TextInput(l.repoCommand).Placeholder(`["go","test","."]`).Label("Command JSON").Style(s.Of(s.Width(s.Fill)))
		l.compactActionButton("Run repository experiment", iconPlay, func() {
			l.runRepositoryExperiment(ui.Current())
		})
	})
}

type requestAnnotation struct {
	process string
	index   int
	event   *analysis.Event
}

func (l *labWindow) distributedTabView() {
	ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(12))).Children(func() {
		ui.Text("Compare traces across processes").Style(s.Of(s.FontSize(18), s.FontWeight(s.Medium)))
		ui.Text("Import one trace or report per process. Matching runtime/trace.Log(ctx, \"request\", requestID) annotations link events with the same request ID. Select a process capture to inspect its timeline. Add these annotations in your code before recording. The viewer does not align clocks across processes.").
			Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))
		l.compactActionButton("Add process capture", iconPlus, func() { l.importDistributed(ui.Current()) })
		ui.Dynamic(func() {
			procs := l.distributed.Get()
			if len(procs) > 0 {
				ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(6))).Children(func() {
					for _, proc := range procs {
						item := proc
						evCount := 0
						if item.report.Trace != nil {
							evCount = len(item.report.Trace.Events)
						}
						ui.Row().Style(s.Of(
							s.Width(s.Fill), s.Padding(8, 12), s.Radius(8), s.Gap(10),
							s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Align(s.Center),
						)).Children(func() {
							ui.Icon(iconFileCode2).Style(s.Of(s.Width(16), s.Height(16), s.TextColor(colorNavText)))
							ui.Text(item.name).Style(s.Of(s.Grow(1), s.FontSize(13)))
							ui.Textf("%d events", evCount).Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
							ui.ButtonBase().Label("Open "+item.name+" capture").
								OnClick(func() {
									l.applyReport(item.report)
									l.activeView.Set(viewTimeline)
								}).
								Style(s.Of(s.Width(28), s.Height(28), s.Radius(6), s.Hover(s.Background(colorNavHover)))).
								Children(func() {
									ui.Icon(iconArrowUpRight).Style(s.Of(s.Width(15), s.Height(15), s.TextColor(colorNavText)))
								})
						})
					}
				})
			}

			// Collect request annotations across process captures in deterministic order.
			var anns []requestAnnotation
			var reqIDs []string
			seenIDs := map[string]bool{}
			for idx, proc := range procs {
				if proc.report == nil || proc.report.Trace == nil {
					continue
				}
				for i := range proc.report.Trace.Events {
					ev := &proc.report.Trace.Events[i]
					if ev.Category == "request" {
						anns = append(anns, requestAnnotation{process: proc.name, index: idx, event: ev})
						if !seenIDs[ev.Message] {
							seenIDs[ev.Message] = true
							reqIDs = append(reqIDs, ev.Message)
						}
					}
				}
			}

			for _, id := range reqIDs {
				reqID := id
				ui.Column().Style(s.Of(
					s.Width(s.Fill), s.Padding(12), s.Radius(8), s.Gap(8),
					s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Background(colorMainBg),
				)).Children(func() {
					ui.Text("Request " + reqID).Style(s.Of(s.FontSize(14), s.FontWeight(s.Semibold)))
					for _, a := range anns {
						if a.event.Message != reqID {
							continue
						}
						ann := a
						targetReport := procs[ann.index].report
						label := fmt.Sprintf("%s G%d at %s", ann.process, ann.event.G, formatNS(ann.event.Time))
						ui.ButtonBase().Label(label).
							OnClick(func() {
								l.applyReport(targetReport)
								l.selectEvent(ann.event)
							}).
							Style(s.Of(
								s.Width(s.Fill), s.Padding(6, 10), s.Radius(6), s.Gap(8), s.Align(s.Center),
								s.Background(colorBannerBg), s.Hover(s.Background(colorNavHover)),
							)).
							Children(func() {
								ui.Text(ann.process).Style(s.Of(s.FontSize(12), s.FontWeight(s.Medium)))
								ui.Icon(iconArrowRight).Style(s.Of(s.Width(13), s.Height(13), s.TextColor(colorNavText)))
								ui.Textf("G%d at %s", ann.event.G, formatNS(ann.event.Time)).
									Style(s.Of(s.FontSize(12), s.TextColor(colorNavText)))
							})
					}
					ui.Text("Correlation by application-provided ID. Temporal order and causality across processes are not inferred.").
						Style(s.Of(s.FontSize(11), s.TextColor(colorNavText)))
				})
			}
		})
	})
}

func (l *labWindow) toolsTabView() {
	ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(12))).Children(func() {
		ui.Text("Go engineering tools").Style(s.Of(s.FontSize(18), s.FontWeight(s.Medium)))
		ui.Text("Choose a Go tool, read its command description, then run it against the editor or a local repository. Inspect the output and any generated artifacts below. Available tools depend on the connected runner and its Go version.").
			Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))

		ui.Row().Style(s.Of(s.Width(s.Fill), s.Wrap(true), s.Gap(6))).Children(func() {
			for _, m := range allToolModes {
				modeName := m
				ui.ButtonBase().Label(modeName).OnClick(func() { l.setMode(modeName) }).
					Style(s.Of(
						s.Padding(6, 12), s.Radius(8), s.Gap(6),
						s.Dynamic(func() s.Attr {
							if l.mode.Get() == modeName {
								return s.Of(s.Background(colorBrandBlue), s.TextColor(s.Hex("#ffffff")))
							}
							return s.Of(s.Background(colorBannerBtnBg), s.BorderWidth(1), s.BorderColor(colorCardBorder), s.Hover(s.Background(colorNavHover)))
						}),
					)).
					Children(func() {
						ui.Icon(iconSettings2).Style(s.Of(
							s.Width(14), s.Height(14),
							s.Dynamic(func() s.Attr {
								if l.mode.Get() == modeName {
									return s.TextColor(s.Hex("#ffffff"))
								}
								return s.TextColor(colorNavText)
							}),
						))
						ui.Text(modeName).Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium)))
					})
			}
		})

		ui.Box().Style(s.Of(s.Width(s.Fill), s.Padding(10, 12), s.Radius(8), s.Background(colorBannerBg))).Children(func() {
			ui.Text(func() string {
				if desc, ok := toolHelpText[l.mode.Get()]; ok {
					return desc
				}
				return ""
			}).Style(s.Of(s.FontSize(13), s.TextColor(colorNavText)))
		})

		// Local repository / command / target options matching web Tools form-stack
		ui.Column().Style(s.Of(s.Width(s.Fill), s.Gap(10))).Children(func() {
			ui.Text("Repository directory · leave empty to use the editor").
				Style(s.Of(s.FontSize(12), s.FontWeight(s.Medium)))
			ui.Row().Style(s.Of(s.Width(s.Fill), s.Gap(8), s.Align(s.Center))).Children(func() {
				ui.TextInput(l.repoDir).
					Placeholder("D:\\path\\to\\repository").
					Label("Repository directory").
					Style(s.Of(s.Grow(1), s.FontSize(13)))
				ui.Button("Browse…").OnClick(func() { l.browseRepository(ui.Current()) })
			})

			ui.Text("Package entry").Style(s.Of(s.FontSize(12), s.FontWeight(s.Medium)))
			ui.TextInput(l.repoEntry).
				Placeholder(".").
				Label("Package entry").
				Style(s.Of(s.Width(220), s.FontSize(13)))

			ui.Show(func() bool { return l.mode.Get() == "tool" }, func() {
				ui.Text("Explicit go tool command · JSON argument array").
					Style(s.Of(s.FontSize(12), s.FontWeight(s.Medium)))
				ui.TextInput(l.repoCommand).
					Placeholder(`["go","tool","pprof","-top","cpu.pprof"]`).
					Label("Explicit go tool command").
					Style(s.Of(s.Width(s.Fill), s.FontSize(13)))
			})

			ui.Show(func() bool {
				m := l.mode.Get()
				return m == "fuzz" || m == "ssa"
			}, func() {
				ui.Text(func() string {
					if l.mode.Get() == "fuzz" {
						return "Fuzz target"
					}
					return "SSA function"
				}).Style(s.Of(s.FontSize(12), s.FontWeight(s.Medium)))
				ui.TextInput(l.ssaFn).
					Placeholder("main").
					Label("Tool target function").
					Style(s.Of(s.Width(240), s.FontSize(13)))
			})
		})

		ui.ButtonBase().Label("Run tool").Disabled(l.busy).
			OnClick(func() { l.runExperiment(ui.Current(), nil) }).
			Style(s.Of(
				s.Padding(8, 16), s.Radius(8), s.Gap(8),
				s.Background(colorBrandBlue), s.TextColor(s.Hex("#ffffff")),
				s.Hover(s.Background(colorBrandBlueHov)),
			)).
			Children(func() {
				ui.Icon(iconPlay).Style(s.Of(s.Width(14), s.Height(14), s.TextColor(s.Hex("#ffffff"))))
				ui.Text(func() string { return "Run " + l.mode.Get() }).
					Style(s.Of(s.FontSize(13), s.FontWeight(s.Medium), s.TextColor(s.Hex("#ffffff"))))
			})

		l.toolEvidenceView()
	})
}
