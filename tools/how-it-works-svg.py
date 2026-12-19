"""Generate docs/img/how-it-works.svg: a looping, CSS-only animation of a Ludus run.

Pure SVG + CSS keyframes so it animates inside a GitHub README (<img> strips JS).
Everything shares one 16 s cycle; each element gets its own keyframes in % of it.
With prefers-reduced-motion, animations are off and the base styles show a
finished run (linked, chart drawn, run saved).

    python3 tools/how-it-works-svg.py            # writes docs/img/how-it-works.svg
    python3 tools/how-it-works-svg.py out.svg    # or anywhere else

To scrub the animation while editing, open the SVG in a browser and run in the console:
    document.getAnimations().forEach(a => { a.pause(); a.currentTime = 0.62 * 16000 })
"""
import math, os, sys

T = 16  # seconds per loop
GOLD, GOLD_D, SILVER, RED, GREEN = "#C9A227", "#8a7220", "#b9b9b9", "#8B1A1A", "#3ddc84"
css, body, kf_id = [], [], [0]


def kf(frames, base=""):
    """Register keyframes [(pct, 'decls'), ...]; return a class name."""
    kf_id[0] += 1
    n = f"a{kf_id[0]}"
    steps = "".join(f"{p:g}%{{{d}}}" for p, d in frames)
    css.append(f"@keyframes {n}{{{steps}}}.{n}{{animation:{n} {T}s linear infinite both;{base}}}")
    return n


def vis(on, off, fade=1.5, base_on=True, lo=0, hi=1):
    """Opacity window: lo until `on`, hi from on+fade to `off`, lo after off+fade."""
    f = [(0, f"opacity:{lo}"), (on, f"opacity:{lo}"), (on + fade, f"opacity:{hi}"),
         (off, f"opacity:{hi}"), (min(off + fade, 100), f"opacity:{lo}"), (100, f"opacity:{lo}")]
    return kf(f, f"opacity:{hi if base_on else lo}")


def move(x0, y0, x1, y1, t0, t1, on_pad=0.8, base_on=False):
    """Translate from (x0,y0) to (x1,y1) during t0..t1, visible only while moving."""
    f = [(0, f"opacity:0;transform:translate({x0}px,{y0}px)"),
         (t0, f"opacity:0;transform:translate({x0}px,{y0}px)"),
         (t0 + on_pad, f"opacity:1;transform:translate({x0 + (x1 - x0) * on_pad / (t1 - t0):.1f}px,{y0 + (y1 - y0) * on_pad / (t1 - t0):.1f}px)"),
         (t1 - on_pad, "opacity:1"),
         (t1, f"opacity:0;transform:translate({x1}px,{y1}px)"),
         (100, f"opacity:0;transform:translate({x1}px,{y1}px)")]
    return kf(f, f"opacity:{1 if base_on else 0}")


def add(s):
    body.append(s)


# ---------------------------------------------------------------- timeline (% of T)
PRESS, FIND0, FIND1, HERE0, HERE1, LINK = 5, 11, 21, 23, 32, 32
REC0, REC1 = 37, 74
STOP, SAVE, FILE, END = 76, 83, 86, 96

W, H = 960, 520

# ---------------------------------------------------------------- frame + header
add(f'<rect x="1" y="1" width="{W-2}" height="{H-2}" rx="18" fill="#0e0e0e" stroke="{GOLD}" stroke-opacity=".45" stroke-width="2"/>')
add(f'<rect x="10" y="10" width="{W-20}" height="{H-20}" rx="12" fill="none" stroke="{GOLD}" stroke-opacity=".12"/>')
add(f'<text x="36" y="46" class="cap" fill="{GOLD}">HOW A LUDUS RUN WORKS</text>')

phases = [("INIT · DRIVER PRESSES △", 0, FIND0 - 1),
          ("ROBOT LOOKS FOR THE LAPTOP", FIND0, HERE1 - 1),
          ("LINKED", HERE1, REC0 - 1),
          ("START · EVERY LOOP IS RECORDED", REC0, STOP - 1),
          ("STOP · THE RUN IS KEPT", STOP, END - 2)]
for i, (label, a, b) in enumerate(phases):
    c = vis(max(a, 0.01), b, fade=1, base_on=(i == len(phases) - 1))
    add(f'<text x="{W-36}" y="46" text-anchor="end" class="cap {c}" fill="#e8e8e8">{label}</text>')
add(f'<line x1="36" x2="{W-36}" y1="62" y2="62" stroke="{GOLD}" stroke-opacity=".25"/>')

# ---------------------------------------------------------------- robot (top-down)
RX, RY = 100, 96  # chassis origin
hubx, huby = RX + 80, RY + 70
for i in range(3):  # discovery ripples from the hub
    d = 1.6 * i
    c = kf([(0, "opacity:0;transform:scale(.1)"), (FIND0 + d, "opacity:0;transform:scale(.1)"),
            (FIND0 + d + .5, "opacity:.7;transform:scale(.15)"), (FIND0 + d + 9, "opacity:0;transform:scale(1)"),
            (100, "opacity:0;transform:scale(1)")], "opacity:0")
    add(f'<circle cx="{hubx}" cy="{huby}" r="300" fill="none" stroke="{GOLD}" stroke-width="2.5" vector-effect="non-scaling-stroke" class="ctr {c}"/>')

add(f'<g>')
for wx, wy in [(-14, 8), (148, 8), (-14, 92), (148, 92)]:  # mecanum wheels
    add(f'<rect x="{RX+wx}" y="{RY+wy}" width="26" height="42" rx="5" fill="#262626" stroke="#555"/>')
    for k in range(5):
        y = RY + wy + 6 + k * 8
        add(f'<line x1="{RX+wx+4}" y1="{y+5}" x2="{RX+wx+22}" y2="{y}" stroke="#4a4a4a" stroke-width="2"/>')
add(f'<rect x="{RX}" y="{RY}" width="160" height="142" rx="12" fill="#191919" stroke="{SILVER}" stroke-opacity=".55" stroke-width="2"/>')
add(f'<path d="M{RX+60} {RY} l20 -12 l20 12" fill="none" stroke="{GOLD}" stroke-opacity=".6" stroke-width="2"/>')  # front marker
add(f'<rect x="{RX+44}" y="{RY+44}" width="72" height="52" rx="6" fill="#222" stroke="#666"/>')
add(f'<text x="{hubx}" y="{RY+86}" text-anchor="middle" class="tiny" fill="#8f8f8f">CONTROL HUB</text>')
add(f'<circle cx="{hubx}" cy="{RY+62}" r="6" fill="#444"/>')
c = vis(PRESS + 2, END, fade=1)
add(f'<circle cx="{hubx}" cy="{RY+62}" r="6" fill="{GOLD}" class="{c}"/>')
c = vis(PRESS + 2, END, fade=1, hi=.35)
add(f'<circle cx="{hubx}" cy="{RY+62}" r="13" fill="{GOLD}" class="{c}"/>')
add('</g>')
add(f'<text x="{hubx}" y="{RY+172}" text-anchor="middle" class="label" fill="#e8e8e8">ROBOT</text>')

# code card
cx0, cy0 = 54, 290
add(f'<rect x="{cx0}" y="{cy0}" width="252" height="82" rx="8" fill="#151515" stroke="#333"/>')
code = [("LudusLink", ".update(gamepad1);", None),
        ("log", ".channel(\"rpm\", rpm);", None),
        ("log", ".flush();", "// once per loop")]
for i, (a, b, cmt) in enumerate(code):
    y = cy0 + 24 + i * 22
    hl = None
    if i == 0:
        hl = vis(PRESS - 1, FIND0, fade=1, base_on=False, hi=1)
    elif i == 2:
        hl = kf([(0, "opacity:0"), (REC0, "opacity:0"), (REC0 + 1, "opacity:1"),
                 *[(REC0 + 2 + k * 3, f"opacity:{.25 if k % 2 else 1}") for k in range(12)],
                 (STOP, "opacity:0"), (100, "opacity:0")], "opacity:0")
    if hl:
        add(f'<rect x="{cx0+6}" y="{y-14}" width="240" height="20" rx="4" fill="{GOLD}" fill-opacity=".14" class="{hl}"/>')
    add(f'<text x="{cx0+14}" y="{y}" class="mono"><tspan fill="{GOLD}">{a}</tspan><tspan fill="#d8d8d8">{b}</tspan>'
        + (f'<tspan fill="#6c6c6c"> {cmt}</tspan>' if cmt else "") + '</text>')

# gamepad
gx, gy = 180, 432
add(f'<path d="M{gx-62} {gy-16} q-28 0 -34 30 q-6 30 12 34 q14 4 26 -16 l116 0 q12 20 26 16 q18 -4 12 -34 q-6 -30 -34 -30 z" '
    f'fill="#1d1d1d" stroke="{SILVER}" stroke-opacity=".5" stroke-width="2"/>')
add(f'<path d="M{gx-62} {gy+2} h18 M{gx-53} {gy-7} v18" stroke="#777" stroke-width="5" stroke-linecap="round"/>')
for dx, dy in [(0, 12), (-11, 0), (11, 0)]:
    add(f'<circle cx="{gx+52+dx}" cy="{gy+dy}" r="5.5" fill="#333"/>')
tri_x, tri_y = gx + 52, gy - 12
add(f'<circle cx="{tri_x}" cy="{tri_y}" r="7" fill="#333"/>')
press = kf([(0, "transform:scale(1)"), (PRESS, "transform:scale(1)"), (PRESS + 1, "transform:scale(.7)"),
            (PRESS + 2.5, "transform:scale(1)"), (100, "transform:scale(1)")])
add(f'<path d="M{tri_x} {tri_y-4.5} l4.5 7.5 h-9 z" fill="none" stroke="{GOLD}" stroke-width="1.8" class="ctr {press}"/>')
c = kf([(0, "opacity:0;transform:scale(.6)"), (PRESS, "opacity:0;transform:scale(.6)"), (PRESS + 1, "opacity:.9;transform:scale(1)"),
        (PRESS + 6, "opacity:0;transform:scale(2.4)"), (100, "opacity:0;transform:scale(2.4)")], "opacity:0")
add(f'<circle cx="{tri_x}" cy="{tri_y}" r="10" fill="none" stroke="{GOLD}" stroke-width="2" class="ctr {c}"/>')
add(f'<text x="{gx}" y="{gy-28}" text-anchor="middle" class="tiny" fill="#8f8f8f">GAMEPAD 1 · PRESS △ IN INIT</text>')

# ---------------------------------------------------------------- the link between them
L0, L1 = 318, 612
UDP_Y, TCP_Y = 150, 330
add(f'<text x="{(L0+L1)/2}" y="{UDP_Y-34}" text-anchor="middle" class="tiny" fill="#8f8f8f">ROBOT WIFI · UDP 8091 · DISCOVERY</text>')
add(f'<line x1="{L0}" x2="{L1}" y1="{UDP_Y}" y2="{UDP_Y}" stroke="#3a3a3a" stroke-width="2" stroke-dasharray="4 7"/>')
add(f'<line x1="{L0}" x2="{L1}" y1="{UDP_Y+28}" y2="{UDP_Y+28}" stroke="#3a3a3a" stroke-width="2" stroke-dasharray="4 7"/>')
add(f'<text x="{(L0+L1)/2}" y="{TCP_Y-30}" text-anchor="middle" class="tiny" fill="#8f8f8f">TCP 8080 · ONE FRAME PER LOOP</text>')
add(f'<line x1="{L0}" x2="{L1}" y1="{TCP_Y-5}" y2="{TCP_Y-5}" stroke="#2e2e2e" stroke-width="2"/>')
add(f'<line x1="{L0}" x2="{L1}" y1="{TCP_Y+5}" y2="{TCP_Y+5}" stroke="#2e2e2e" stroke-width="2"/>')
c = vis(LINK, END, fade=2, hi=.9)
add(f'<line x1="{L0}" x2="{L1}" y1="{TCP_Y-5}" y2="{TCP_Y-5}" stroke="{GOLD_D}" stroke-width="2" class="{c}"/>')
add(f'<line x1="{L0}" x2="{L1}" y1="{TCP_Y+5}" y2="{TCP_Y+5}" stroke="{GOLD_D}" stroke-width="2" class="{c}"/>')


def pill(text, fill, tcol, cls, y, w=86):
    add(f'<g class="{cls}"><rect x="0" y="{y-13}" width="{w}" height="26" rx="13" fill="{fill}"/>'
        f'<text x="{w/2}" y="{y+5}" text-anchor="middle" class="mono b" fill="{tcol}">{text}</text></g>')


pill("find?", GOLD, "#111", move(L0, 0, L1 - 86, 0, FIND0, FIND1), UDP_Y)
pill("here!", GREEN, "#0b1f12", move(L1 - 86, 0, L0, 0, HERE0, HERE1), UDP_Y + 28)

# frames: one small packet per "loop", staggered across the recording window
n = 22
for i in range(n):
    t0 = REC0 + i * (REC1 - REC0 - 3.2) / (n - 1)
    c = move(L0, 0, L1 - 18, 0, t0, t0 + 3.2, on_pad=.4)
    big = i % 6 == 3
    col = RED if big else GOLD
    add(f'<rect class="{c}" x="0" y="{TCP_Y-6}" width="{18 if not big else 22}" height="12" rx="3" fill="{col}"/>')

# ---------------------------------------------------------------- laptop + Collector app
SX, SY, SW, SH = 632, 84, 296, 262
add(f'<rect x="{SX-8}" y="{SY-8}" width="{SW+16}" height="{SH+16}" rx="14" fill="#1a1a1a" stroke="{SILVER}" stroke-opacity=".55" stroke-width="2"/>')
add(f'<path d="M{SX-30} {SY+SH+8} h{SW+60} l14 18 q2 6 -6 6 h{-(SW+76)} q-8 0 -6 -6 z" fill="#202020" stroke="{SILVER}" stroke-opacity=".45" stroke-width="2"/>')
add(f'<rect x="{SX+SW/2-30}" y="{SY+SH+8}" width="60" height="5" rx="2" fill="#333"/>')
add(f'<rect x="{SX}" y="{SY}" width="{SW}" height="{SH}" rx="6" fill="#121212"/>')
add(f'<text x="{SX+SW/2}" y="{SY+SH+62}" text-anchor="middle" class="label" fill="#e8e8e8">LAPTOP · LUDUS COLLECTOR</text>')

# title bar + link light
add(f'<rect x="{SX}" y="{SY}" width="{SW}" height="26" rx="6" fill="#1c1c1c"/>')
for k, col in enumerate(["#5a5a5a"] * 3):
    add(f'<circle cx="{SX+14+k*13}" cy="{SY+13}" r="4" fill="{col}"/>')
add(f'<text x="{SX+60}" y="{SY+17}" class="tiny" fill="#bdbdbd">Ludus Collector</text>')
lx = SX + SW - 16
add(f'<circle cx="{lx}" cy="{SY+13}" r="5" fill="#4a4a4a"/>')
add(f'<text x="{lx-12}" y="{SY+17}" text-anchor="end" class="tiny" fill="#666">waiting</text>')
c = vis(LINK - 1, END, fade=1)
add(f'<g class="{c}"><rect x="{lx-62}" y="{SY+5}" width="54" height="16" fill="#1c1c1c"/>'
    f'<text x="{lx-12}" y="{SY+17}" text-anchor="end" class="tiny" fill="{GREEN}">linked</text>'
    f'<circle cx="{lx}" cy="{SY+13}" r="9" fill="{GREEN}" fill-opacity=".25"/><circle cx="{lx}" cy="{SY+13}" r="5" fill="{GREEN}"/></g>')

# chart
CX0, CX1, CY0, CY1 = SX + 14, SX + SW - 14, SY + 40, SY + 128
add(f'<rect x="{CX0}" y="{CY0}" width="{CX1-CX0}" height="{CY1-CY0}" rx="4" fill="#161616" stroke="#262626"/>')
for k in range(1, 4):
    y = CY0 + k * (CY1 - CY0) / 4
    add(f'<line x1="{CX0}" x2="{CX1}" y1="{y}" y2="{y}" stroke="#232323"/>')
draw = kf([(0, "stroke-dashoffset:1;opacity:1"), (REC0, "stroke-dashoffset:1;opacity:1"), (REC1, "stroke-dashoffset:0;opacity:1"),
           (END, "stroke-dashoffset:0;opacity:1"), (END + 2, "stroke-dashoffset:0;opacity:0"), (100, "stroke-dashoffset:1;opacity:0")],
          "stroke-dashoffset:0")


def series(fn, col, w=2):
    pts = []
    for k in range(61):
        u = k / 60
        pts.append(f"{CX0 + 4 + u * (CX1 - CX0 - 8):.1f},{CY1 - 6 - fn(u) * (CY1 - CY0 - 12):.1f}")
    add(f'<polyline points="{" ".join(pts)}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linejoin="round" '
        f'stroke-linecap="round" pathLength="1" stroke-dasharray="1 1" class="{draw}"/>')


# shooter RPM: spins up for each shot, dips when the ball leaves
def rpm(u):
    if u < .3:
        return .12
    v = min(.82, .12 + (u - .3) * 9)
    for s in (.42, .62, .82):
        if s <= u < s + .06:
            v = .52 + (u - s) / .06 * .3
    return v


series(lambda u: .55 + .25 * math.sin(u * 7) * math.exp(-u * 1.2) - u * .2, SILVER, 1.6)  # pose
series(lambda u: .25 + .12 * math.sin(u * 23) * (1 - u), "#6f8fb3", 1.4)                  # drive power
series(rpm, GOLD, 2.2)

# events (shot_fired) appear as the chart reaches them
for s in (.42, .62, .82):
    x = CX0 + 4 + s * (CX1 - CX0 - 8)
    t = REC0 + s * (REC1 - REC0)
    c = vis(t, END, fade=.8)
    add(f'<g class="{c}"><line x1="{x}" x2="{x}" y1="{CY0+4}" y2="{CY1-2}" stroke="{RED}" stroke-width="1.6" stroke-dasharray="3 3"/>'
        f'<circle cx="{x}" cy="{CY0+8}" r="3.5" fill="{RED}"/></g>')
xs = CX0 + 4 + .62 * (CX1 - CX0 - 8)
c = vis(REC0 + .62 * (REC1 - REC0), END, fade=.8)
add(f'<text x="{xs+6}" y="{CY0+12}" class="tiny {c}" fill="#e07070">shot_fired</text>')

# segments
segs = [(0, .3, "drive", "#3b3b3b"), (.3, .88, "shoot ×3", "#4d3f12"), (.88, 1, "park", "#3b3b3b")]
for a, b, name, col in segs:
    x0 = CX0 + a * (CX1 - CX0)
    w = (b - a) * (CX1 - CX0) - 2
    t0, t1 = REC0 + a * (REC1 - REC0), REC0 + b * (REC1 - REC0)
    c = kf([(0, "transform:scaleX(0);opacity:1"), (t0, "transform:scaleX(0);opacity:1"), (t1, "transform:scaleX(1);opacity:1"),
            (END, "transform:scaleX(1);opacity:1"), (END + 2, "transform:scaleX(1);opacity:0"), (100, "transform:scaleX(0);opacity:0")])
    add(f'<rect x="{x0}" y="{CY1+6}" width="{w}" height="14" rx="3" fill="{col}" class="lft {c}"/>')
    c = vis(t0 + 1, END, fade=1)
    add(f'<text x="{x0+5}" y="{CY1+16.5}" class="tiny {c}" fill="#d8d8d8">{name}</text>')

# frame counter
fy = CY1 + 40
add(f'<text x="{CX0}" y="{fy}" class="tiny" fill="#8f8f8f">FRAMES</text>')
counts = ["0", "318", "802", "1,377", "1,960", "2,541", "3,108", "3,722", "4,512"]
for i, v in enumerate(counts):
    a = REC0 + i * (REC1 - REC0) / (len(counts) - 1)
    b = a + (REC1 - REC0) / (len(counts) - 1) if i < len(counts) - 1 else END
    if i == 0:
        c = kf([(0, "opacity:1"), (a + (REC1 - REC0) / 8, "opacity:1"), (a + (REC1 - REC0) / 8 + .01, "opacity:0"),
                (END + 2, "opacity:0"), (END + 2.01, "opacity:1"), (100, "opacity:1")], "opacity:0")
    else:
        c = kf([(0, "opacity:0"), (a, "opacity:0"), (a + .01, "opacity:1"), (b, "opacity:1"), (b + .01, "opacity:0"), (100, "opacity:0")],
               "opacity:" + ("1" if i == len(counts) - 1 else "0"))
    add(f'<text x="{CX0+52}" y="{fy}" class="mono b {c}" fill="{GOLD if i == len(counts)-1 else "#e8e8e8"}">{v}</text>')
c = kf([(0, "opacity:0"), (REC0, "opacity:0"), (REC0 + .5, "opacity:1"), (STOP, "opacity:1"), (STOP + .5, "opacity:0"), (100, "opacity:0")], "opacity:0")
add(f'<g class="{c}"><circle cx="{CX0+130}" cy="{fy-4}" r="4" fill="{RED}"/><text x="{CX0+139}" y="{fy}" class="tiny" fill="#e07070">REC</text></g>')

# Save As button
bx, by = CX1 - 74, fy - 15
add(f'<rect x="{bx}" y="{by}" width="74" height="20" rx="5" fill="#1e1e1e" stroke="#3a3a3a"/>')
c = vis(SAVE, FILE + 2, fade=.8, base_on=False)
add(f'<rect x="{bx}" y="{by}" width="74" height="20" rx="5" fill="{GOLD}" class="{c}"/>')
add(f'<text x="{bx+37}" y="{by+14}" text-anchor="middle" class="tiny b" fill="#cfcfcf">Save As…</text>')
add(f'<text x="{bx+37}" y="{by+14}" text-anchor="middle" class="tiny b {c}" fill="#111">Save As…</text>')

# run list
ry = fy + 16
add(f'<line x1="{CX0}" x2="{CX1}" y1="{ry}" y2="{ry}" stroke="#262626"/>')
ROW = 21
old = [("Run 13", "2:28", "4,431 frames"), ("Run 12", "2:30", "4,467 frames")]
shift = kf([(0, "transform:translateY(0)"), (STOP, "transform:translateY(0)"), (STOP + 2, f"transform:translateY({ROW}px)"),
            (END, f"transform:translateY({ROW}px)"), (END + 2, "transform:translateY(0)"), (100, "transform:translateY(0)")],
           f"transform:translateY({ROW}px)")
add(f'<g class="{shift}">')
for i, (r, d, f) in enumerate(old):
    y = ry + 16 + i * ROW
    add(f'<text x="{CX0+4}" y="{y}" class="mono s" fill="#7c7c7c">{r}</text><text x="{CX0+74}" y="{y}" class="mono s" fill="#5f5f5f">{d}</text>'
        f'<text x="{CX1-4}" y="{y}" text-anchor="end" class="mono s" fill="#5f5f5f">{f}</text>')
add('</g>')
c = kf([(0, "opacity:0;transform:translateX(30px)"), (STOP + 1, "opacity:0;transform:translateX(30px)"),
        (STOP + 3, "opacity:1;transform:translateX(0)"), (END, "opacity:1"), (END + 2, "opacity:0"), (100, "opacity:0")], "opacity:1")
y = ry + 16
add(f'<g class="{c}"><rect x="{CX0}" y="{y-14}" width="{CX1-CX0}" height="20" rx="4" fill="{GOLD}" fill-opacity=".13" stroke="{GOLD}" stroke-opacity=".5"/>'
    f'<text x="{CX0+4}" y="{y}" class="mono s b" fill="{GOLD}">Run 14</text><text x="{CX0+74}" y="{y}" class="mono s" fill="#d8d8d8">2:31</text>'
    f'<text x="{CX1-4}" y="{y}" text-anchor="end" class="mono s" fill="#d8d8d8">4,512 frames</text></g>')

# the saved file drops out below the laptop
fx, fyy = SX + SW / 2 - 104, 452
c = kf([(0, "opacity:0;transform:translateY(-34px)"), (FILE, "opacity:0;transform:translateY(-34px)"),
        (FILE + 3, "opacity:1;transform:translateY(0)"), (END, "opacity:1;transform:translateY(0)"), (END + 2, "opacity:0"), (100, "opacity:0")],
       "opacity:1")
add(f'<g class="{c}"><path d="M{fx} {fyy-22} h22 l10 10 v32 h-32 z" fill="#1d1d1d" stroke="{GOLD}" stroke-width="1.6"/>'
    f'<path d="M{fx+22} {fyy-22} v10 h10" fill="none" stroke="{GOLD}" stroke-width="1.6"/>'
    f'<text x="{fx+16}" y="{fyy+11}" text-anchor="middle" class="tiny b" fill="{GOLD}">{{ }}</text>'
    f'<text x="{fx+44}" y="{fyy-4}" class="mono b" fill="#e8e8e8">run-14.ludus.json</text>'
    f'<text x="{fx+44}" y="{fyy+13}" class="tiny" fill="#8f8f8f">every frame · events · log — one file</text></g>')

# ---------------------------------------------------------------- footer
add(f'<text x="{W/2}" y="{H-26}" text-anchor="middle" class="tiny" fill="#7a7a7a" letter-spacing="2">'
    f'NO INTERNET  ·  NO SERVER  ·  NOTHING TO SIGN UP FOR  ·  PRACTICE ONLY</text>')

style = f"""
text{{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif}}
.cap{{font-size:14px;font-weight:700;letter-spacing:2.5px}}
.label{{font-size:13px;font-weight:700;letter-spacing:2px}}
.tiny{{font-size:10.5px;letter-spacing:.6px}}
.mono{{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px}}
.mono.s{{font-size:11px}}
.b{{font-weight:700}}
.ctr{{transform-box:fill-box;transform-origin:center}}
.lft{{transform-box:fill-box;transform-origin:left center}}
{"".join(css)}
@media (prefers-reduced-motion:reduce){{*{{animation:none!important}}}}
"""

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" role="img" '
       f'aria-labelledby="t d"><title id="t">How a Ludus run works</title>'
       f'<desc id="d">In INIT the driver presses Triangle; the robot finds the laptop over the robot WiFi (UDP 8091) and the '
       f'Ludus Collector answers and turns green. From START every control loop is streamed over TCP 8080 and recorded as '
       f'channels, events and segments. At STOP the run is kept in the list and Save As writes one .ludus.json file. '
       f'No internet, no server.</desc><style>{style}</style>' + "".join(body) + "</svg>")
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "docs", "img", "how-it-works.svg")
open(out, "w").write(svg)
print(len(svg), "bytes,", kf_id[0], "animations")
