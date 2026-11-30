"""Builds docs/diagrams/decomposition/edulaunch-decomposition.drawio: the functional decomposition of EduLaunch.

Usage: python3 docs/diagrams/scripts/gen_decomposition_drawio.py [--preview DIR]

A hierarchy chart, read top-down: level 0 is the system, level 1 its main functions, level 2 what each is broken
into. Every box is named verb + noun ("Manage Account"), so it says what the system does, not which screen does it.
Kept short on purpose: related steps are one function (logging in and resetting a password are "Authenticate User").
Functions not built yet (25 Nov 2026) have a dashed grey border; see docs/roadmap.md.
"""
import os
import sys
from xml.sax.saxutils import escape

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'decomposition', 'edulaunch-decomposition.drawio')

ROOT = 'EduLaunch Platform'
# (level-1 function, fill, stroke, [level-2 functions]); a level-2 name ending in '*' is planned, not built yet.
TREE = [
    ('Manage Account', '#dae8fc', '#6c8ebf', ['Register Account', 'Authenticate User', 'Update Profile']),
    ('Manage Academic Record', '#d5e8d4', '#82b366', ['Enter Exam Results', 'Upload Result Slip', 'Verify Academic Record']),
    ('Explore Programme', '#fff2cc', '#d6b656', ['Search Programme', 'Save Programme', 'Compare Programme']),
    ('Check Eligibility', '#f8cecc', '#b85450', ['Evaluate Entry Requirement', 'Calculate Merit Score', 'Estimate Offer Chance']),
    ('Discover Interest', '#e1d5e7', '#9673a6', ['Take Interest Test', 'Match Study Field', 'Try Field Activity*']),
    ('Recommend Programme', '#d0efef', '#4a9e9e', ['Rank Programme', 'Explain Recommendation', 'Answer Sourced Question*']),
    ('Plan Study Roadmap', '#ffe6cc', '#d79b00', ['Generate Study Path', 'Set Study Target', 'Show Career Option']),
    ('Manage Catalogue', '#fce4ec', '#c2185b', ['Maintain Institution', 'Import Programme Data', 'Define Entry Requirement', 'Approve Catalogue Change']),
    ('Provide Support', '#eeeeee', '#777777', ['Send Notification', 'Handle Support Question', 'Handle Contact Message']),
]

W1, H1 = 200, 48   # level-1 box
W2, H2 = 180, 40   # level-2 box
GAP1 = 24          # between level-1 columns
INDENT = 20        # level-2 boxes sit right of their parent's spine
GAP2 = 18          # between level-2 boxes
Y0, Y1 = 80, 210   # root and level-1 tops
Y2 = Y1 + H1 + 26
RW, RH = 260, 56   # root box

N = len(TREE)
total_w = N * W1 + (N - 1) * GAP1
cells = ['<mxCell id="0"/>', '<mxCell id="1" parent="0"/>']
boxes = []


def box(cid, text, x, y, w, h, fill, stroke, size, bold=False, dashed=False, font='#1a1a1a', align='center'):
    style = (f'rounded=1;arcSize=10;whiteSpace=wrap;html=1;fillColor={fill};strokeColor={stroke};fontSize={size};fontColor={font};align={align};spacingLeft=8;spacingRight=6;'
             + ('fontStyle=1;' if bold else '') + ('dashed=1;dashPattern=6 4;' if dashed else ''))
    value = escape(text, {'"': '&quot;'})
    cells.append(f'<mxCell id="{cid}" value="{value}" style="{style}" vertex="1" parent="1"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')
    boxes.append((x, y, w, h, fill, stroke, dashed))


def link(eid, src, dst, style, colour):
    cells.append(f'<mxCell id="{eid}" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=none;strokeColor={colour};strokeWidth=1.5;{style}" edge="1" parent="1" source="{src}" target="{dst}"><mxGeometry relative="1" as="geometry"/></mxCell>')


box('root', ROOT, total_w / 2 - RW / 2, Y0, RW, RH, '#142747', '#142747', 16, True, font='#ffffff')
tallest = 0
for i, (name, fill, stroke, children) in enumerate(TREE, start=1):
    x1 = (i - 1) * (W1 + GAP1)
    cid = f'f{i}'
    box(cid, f'{i}.0 {name}', x1, Y1, W1, H1, fill, stroke, 13, True)
    # All level-1 boxes share one top edge, so the root's elbows meet in a single horizontal line (the bus).
    link(f'e{i}', 'root', cid, 'exitX=0.5;exitY=1;entryX=0.5;entryY=0;', '#142747')
    for j, child in enumerate(children, start=1):
        planned = child.endswith('*')
        y2 = Y2 + (j - 1) * (H2 + GAP2)
        sid = f'f{i}_{j}'
        box(sid, f'{i}.{j} {child.rstrip("*")}', x1 + INDENT, y2, W2, H2, '#ffffff', '#9e9e9e' if planned else stroke, 12, dashed=planned,
            font='#757575' if planned else '#1a1a1a', align='left')
        # A spine down the parent's left side, a short arm into each child.
        link(f'e{i}_{j}', cid, sid, 'exitX=0.05;exitY=1;entryX=0;entryY=0.5;', stroke)
        tallest = max(tallest, y2 + H2)

# Note under the chart: what the levels are, and what a dashed box means.
note = 'Level 0: the system · Level 1: main functions · Level 2: sub-functions · every function is named verb + noun · dashed box: planned, not built yet'
cells.append(f'<mxCell id="note" value="{escape(note)}" style="text;html=1;fontSize=12;fontColor=#666666;align=left;verticalAlign=top;" vertex="1" parent="1"><mxGeometry x="0" y="{tallest + 36}" width="{total_w}" height="24" as="geometry"/></mxCell>')

doc = ('<mxfile host="app.diagrams.net" pages="1"><diagram id="decomposition" name="Decomposition">'
       '<mxGraphModel dx="1400" dy="900" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" pageScale="1" math="0" shadow="0"><root>'
       + ''.join(cells) + '</root></mxGraphModel></diagram></mxfile>')
open(OUT, 'w', encoding='utf-8').write(doc)
print('wrote', os.path.relpath(OUT), N, 'functions,', sum(len(c) for *_, c in TREE), 'sub-functions')

if '--preview' in sys.argv:
    from PIL import Image, ImageDraw
    out_dir = sys.argv[sys.argv.index('--preview') + 1]
    os.makedirs(out_dir, exist_ok=True)
    W = int(max(x + w for x, _, w, _, *_ in boxes)) + 20
    H = int(max(y + h for _, y, _, h, *_ in boxes)) + 20
    img = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(img)
    bus = Y0 + RH + (Y1 - Y0 - RH) / 2
    d.line([(W1 / 2, bus), ((N - 1) * (W1 + GAP1) + W1 / 2, bus)], fill='#142747', width=2)
    for x, y, w, h, fill, stroke, dashed in boxes:
        d.rectangle([x, y, x + w, y + h], fill=fill, outline=stroke, width=2)
    img.save(os.path.join(out_dir, 'decomposition.png'))
