"""Builds docs/diagrams/erd/edulaunch-erd.drawio from the database as it is in the code (25 Nov 2026).

Usage: python3 docs/diagrams/scripts/gen_db_drawio.py [--preview DIR]

Pages:
  1 Core ERD            the tables the system is about (the lecturer's entities and what joins them), key columns only
  2 Full ERD            every table (31), grouped by the service that owns it
  3-7 <service>         one page per service database: its tables in full, plus the other services' tables it
                        points to (grey, dashed) so links can be followed

Sources of truth: services/*/src/infrastructure/db/schema.ts (Drizzle) and services/content/migrations/*.sql.
Each service owns its schema. A link between services holds the other table's id with no foreign key: it is drawn
dashed. Keys are shown as <table>_id so a foreign key reads the same on both sides (the database column is `id`).
"""
import os
import sys
from xml.sax.saxutils import escape

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'erd', 'edulaunch-erd.drawio')

# ---- Services (schema, colours) --------------------------------------------------------------------------------
SERVICES = {
    'profile': ('Profile service · schema profile', '#dae8fc', '#6c8ebf'),
    'catalogue': ('Catalogue service · schema catalogue', '#d5e8d4', '#82b366'),
    'recommendation': ('Recommendation service · schema recommendation', '#fff2cc', '#d6b656'),
    'engagement': ('Engagement service · schema engagement', '#f8cecc', '#b85450'),
    'content': ('Content service (Python) · schema content', '#e1d5e7', '#9673a6'),
}

# ---- Tables: name -> (service, [(column, key)]) ------------------------------------------------------------------
T = {
    # profile
    'ACCOUNT': ('profile', [('account_id', 'PK'), ('full_name', ''), ('role', ''), ('account_status', ''), ('created_at', '')]),
    'STUDENT': ('profile', [('student_id', 'PK'), ('account_id', 'FK'), ('stream_program_id', 'FK'), ('education_level', ''), ('form_year', ''),
                            ('higher_qualification', ''), ('school_name', ''), ('date_of_birth', ''), ('parent_consent_at', ''), ('riasec_scores', ''),
                            ('interest_test_at', ''), ('interest_progress', ''), ('notification_prefs', '')]),
    'ACADEMIC_RECORD': ('profile', [('record_id', 'PK'), ('student_id', 'FK'), ('field_id', 'FK'), ('diploma_program_id', 'FK'), ('qualification', ''),
                                    ('record_kind', ''), ('exam_year', ''), ('form_level', ''), ('cgpa', ''), ('muet_band', ''), ('semester_gpas', ''),
                                    ('stream / qualification_level', ''), ('programme_name / custom_field_name', ''), ('entry_source', ''),
                                    ('record_status', ''), ('confirmed_at', '')]),
    'RECORD_SUBJECT': ('profile', [('record_id', 'PK, FK'), ('subject_id', 'PK, FK'), ('grade', ''), ('custom_name', ''), ('ocr_confidence', ''), ('review_note', '')]),
    'QUESTION': ('profile', [('question_id', 'PK'), ('question_text', ''), ('question_text_en', ''), ('riasec_type', ''), ('test_version', ''), ('display_order', ''), ('is_active', '')]),
    'ASSESSMENT': ('profile', [('student_id', 'PK, FK'), ('question_id', 'PK, FK'), ('answer', ''), ('answered_at', '')]),
    'ACTIVITY_ATTEMPT': ('profile', [('student_id', 'PK, FK'), ('activity_id', 'PK, FK'), ('enjoyment_rating', ''), ('reflection', ''), ('completed_at', '')]),
    'SAVED_PROGRAM': ('profile', [('student_id', 'PK, FK'), ('program_id', 'PK, FK'), ('in_comparison', ''), ('note', ''), ('saved_at', '')]),
    'ROADMAP_STEP': ('profile', [('step_id', 'PK'), ('student_id', 'FK'), ('program_id', 'FK'), ('career_id', 'FK'), ('step_order', ''), ('step_type', ''), ('step_label', '')]),
    # catalogue
    'INSTITUTION': ('catalogue', [('institution_id', 'PK'), ('institution_name', ''), ('short_name', ''), ('institution_type', ''), ('state', ''), ('website_url', ''),
                                  ('epanduan_code', ''), ('deletion_requested_by', 'FK'), ('deletion_requested_at', '')]),
    'INSTITUTION_SOURCE': ('catalogue', [('source_id', 'PK'), ('institution_id', 'FK'), ('kind', ''), ('url', ''), ('label', '')]),
    'FIELD': ('catalogue', [('field_id', 'PK'), ('parent_field_id', 'FK'), ('field_name', ''), ('field_name_en', ''), ('riasec_weights', '')]),
    'SUBJECT': ('catalogue', [('subject_id', 'PK'), ('subject_name', ''), ('subject_name_en', ''), ('aliases', ''), ('category', ''), ('qualification', ''), ('is_mandatory', '')]),
    'NEC_FIELD': ('catalogue', [('nec_code', 'PK'), ('field_id', 'FK'), ('name', '')]),
    'PROGRAM': ('catalogue', [('program_id', 'PK'), ('institution_id', 'FK'), ('nec_code', 'FK'), ('program_code', ''), ('program_name', ''), ('study_level', ''),
                              ('duration_semesters', ''), ('faculty / study_mode', ''), ('campuses', ''), ('careers / fees', ''), ('is_stem / is_tvet', ''),
                              ('has_interview / bumiputera_only', ''), ('joint_degree / feeder', ''), ('source_url', ''), ('publish_status', ''),
                              ('pending_changes', ''), ('prepared_by', 'FK'), ('approved_by', 'FK')]),
    'PROGRAM_FIELD': ('catalogue', [('program_id', 'PK, FK'), ('field_id', 'PK, FK')]),
    'PROGRAM_PATHWAY': ('catalogue', [('from_program_id', 'PK, FK'), ('to_program_id', 'PK, FK'), ('condition_text', ''), ('min_cgpa', '')]),
    'PROGRAM_ENTRY_ROUTE': ('catalogue', [('entry_route_id', 'PK'), ('program_id', 'FK'), ('entry_route', ''), ('source_category', '')]),
    'ENTRY_REQUIREMENT': ('catalogue', [('requirement_id', 'PK'), ('program_id', 'FK'), ('entry_route', ''), ('source_category', ''), ('source_url', ''), ('version_no', ''),
                                        ('review_status', ''), ('effective_from', ''), ('prepared_by', 'FK'), ('approved_by', 'FK')]),
    'REQUIREMENT_CONDITION': ('catalogue', [('condition_id', 'PK'), ('requirement_id', 'FK'), ('field_id', 'FK'), ('part / section', ''), ('position', ''), ('or_group', ''),
                                            ('condition_type', ''), ('min_grade', ''), ('min_value', ''), ('min_count', ''), ('official_text', '')]),
    'CONDITION_SUBJECT': ('catalogue', [('condition_id', 'PK, FK'), ('subject_id', 'PK, FK'), ('position', '')]),
    'ADMISSION_STAT': ('catalogue', [('stat_id', 'PK'), ('program_id', 'FK'), ('intake_year', ''), ('lowest_merit', ''), ('average_merit', ''), ('applicants', ''), ('places', '')]),
    'CAREER': ('catalogue', [('career_id', 'PK'), ('field_id', 'FK'), ('career_title', ''), ('description', ''), ('min_study_level', ''), ('outlook_note', '')]),
    'ACTIVITY': ('catalogue', [('activity_id', 'PK'), ('field_id', 'FK'), ('activity_title', ''), ('activity_type', '')]),
    # recommendation
    'RECOMMENDATION': ('recommendation', [('student_id', 'PK, FK'), ('program_id', 'PK, FK'), ('program_name', ''), ('eligibility', ''), ('score', ''), ('offer_chance', ''),
                                          ('offer_margin', ''), ('is_top_match', ''), ('is_target_based', ''), ('reasons / missing', ''), ('details', ''),
                                          ('scoring_version', ''), ('generated_at', '')]),
    # engagement
    'SUPPORT_TICKET': ('engagement', [('ticket_id', 'PK'), ('user_id', 'FK'), ('assigned_admin_id', 'FK'), ('program_id', 'FK'), ('category', ''), ('message', ''),
                                      ('admin_reply', ''), ('ticket_status', ''), ('created_at', ''), ('closed_at', '')]),
    'NOTIFICATION': ('engagement', [('notification_id', 'PK'), ('user_id', 'FK'), ('program_id', 'FK'), ('notification_type', ''), ('message', ''), ('read_at', ''), ('created_at', '')]),
    'CONTACT_MESSAGE': ('engagement', [('message_id', 'PK'), ('handled_by', 'FK'), ('name', ''), ('email', ''), ('category', ''), ('message', ''), ('created_at', ''), ('handled_at', '')]),
    # content
    'IMPORT_RUN': ('content', [('run_id', 'PK'), ('requested_by', 'FK'), ('institution_code', ''), ('status', ''), ('current_category', ''), ('pages_read', ''),
                               ('found', ''), ('error', ''), ('started_at', ''), ('finished_at', '')]),
    'IMPORT_PROGRAM': ('content', [('run_id', 'PK, FK'), ('code', 'PK'), ('data', '')]),
    'IMPORT_REQUIREMENT': ('content', [('code', 'PK'), ('category', 'PK'), ('jenprog', ''), ('status', ''), ('special_text', ''), ('error', ''), ('requested_at', ''), ('read_at', '')]),
}

# Columns shown on the core page (keys first, then what the table is about).
CORE_COLS = {
    'ACCOUNT': ['account_id', 'full_name', 'role'],
    'STUDENT': ['student_id', 'account_id', 'education_level', 'riasec_scores'],
    'QUESTION': ['question_id', 'question_text', 'riasec_type'],
    'ASSESSMENT': ['student_id', 'question_id', 'answer'],
    'ACADEMIC_RECORD': ['record_id', 'student_id', 'qualification', 'record_kind', 'cgpa'],
    'RECORD_SUBJECT': ['record_id', 'subject_id', 'grade'],
    'SUBJECT': ['subject_id', 'subject_name', 'qualification'],
    'INSTITUTION': ['institution_id', 'institution_name', 'institution_type'],
    'PROGRAM': ['program_id', 'institution_id', 'program_code', 'program_name', 'study_level', 'publish_status'],
    'ENTRY_REQUIREMENT': ['requirement_id', 'program_id', 'entry_route', 'review_status'],
    'REQUIREMENT_CONDITION': ['condition_id', 'requirement_id', 'condition_type', 'min_grade', 'official_text'],
    'CONDITION_SUBJECT': ['condition_id', 'subject_id'],
    'ADMISSION_STAT': ['stat_id', 'program_id', 'intake_year', 'average_merit'],
    'RECOMMENDATION': ['student_id', 'program_id', 'eligibility', 'score', 'offer_chance'],
}

# ---- Relationships: (parent, crow's foot, child, label). Child holds the key. Cross-service links are dashed. ------
R = [
    ('ACCOUNT', '||--o|', 'STUDENT', 'is a'),
    ('STUDENT', '||--o{', 'ASSESSMENT', 'answers'),
    ('QUESTION', '||--o{', 'ASSESSMENT', 'answered in'),
    ('STUDENT', '||--o{', 'ACADEMIC_RECORD', 'owns'),
    ('ACADEMIC_RECORD', '||--|{', 'RECORD_SUBJECT', 'contains'),
    ('SUBJECT', '||--o{', 'RECORD_SUBJECT', 'graded in'),
    ('FIELD', '|o--o{', 'ACADEMIC_RECORD', 'diploma field'),
    ('STUDENT', '||--o{', 'SAVED_PROGRAM', 'saves'),
    ('PROGRAM', '||--o{', 'SAVED_PROGRAM', 'saved in'),
    ('STUDENT', '||--o{', 'ACTIVITY_ATTEMPT', 'attempts'),
    ('ACTIVITY', '||--o{', 'ACTIVITY_ATTEMPT', 'attempted in'),
    ('STUDENT', '||--o{', 'ROADMAP_STEP', 'plans'),
    ('PROGRAM', '|o--o{', 'ROADMAP_STEP', 'target'),
    ('CAREER', '|o--o{', 'ROADMAP_STEP', 'career goal'),
    ('PROGRAM', '|o--o{', 'STUDENT', 'Form 4 stream'),
    ('INSTITUTION', '|o--o{', 'PROGRAM', 'offers'),
    ('INSTITUTION', '||--o{', 'INSTITUTION_SOURCE', 'lists'),
    ('PROGRAM', '||--o{', 'PROGRAM_FIELD', 'belongs to'),
    ('FIELD', '||--o{', 'PROGRAM_FIELD', 'covers'),
    ('FIELD', '|o--o{', 'FIELD', 'sub-field'),
    ('FIELD', '|o--o{', 'NEC_FIELD', 'suggested by'),
    ('NEC_FIELD', '|o--o{', 'PROGRAM', 'classifies'),
    ('PROGRAM', '||--o{', 'PROGRAM_ENTRY_ROUTE', 'accepts'),
    ('PROGRAM', '||--o{', 'PROGRAM_PATHWAY', 'from / to'),
    ('PROGRAM', '||--o{', 'ADMISSION_STAT', 'has history'),
    ('PROGRAM', '||--o{', 'ENTRY_REQUIREMENT', 'requires'),
    ('ENTRY_REQUIREMENT', '||--|{', 'REQUIREMENT_CONDITION', 'consists of'),
    ('REQUIREMENT_CONDITION', '||--o{', 'CONDITION_SUBJECT', 'names'),
    ('SUBJECT', '||--o{', 'CONDITION_SUBJECT', 'required in'),
    ('FIELD', '|o--o{', 'REQUIREMENT_CONDITION', 'related field'),
    ('FIELD', '||--o{', 'CAREER', 'leads to'),
    ('FIELD', '||--o{', 'ACTIVITY', 'tried through'),
    ('ACCOUNT', '|o--o{', 'PROGRAM', 'prepares / approves'),
    ('ACCOUNT', '|o--o{', 'ENTRY_REQUIREMENT', 'prepares / approves'),
    ('STUDENT', '||--o{', 'RECOMMENDATION', 'receives'),
    ('PROGRAM', '||--o{', 'RECOMMENDATION', 'recommended in'),
    ('ACCOUNT', '||--o{', 'SUPPORT_TICKET', 'opens / handles'),
    ('PROGRAM', '|o--o{', 'SUPPORT_TICKET', 'reported in'),
    ('ACCOUNT', '||--o{', 'NOTIFICATION', 'receives'),
    ('PROGRAM', '|o--o{', 'NOTIFICATION', 'about'),
    ('ACCOUNT', '|o--o{', 'CONTACT_MESSAGE', 'answers'),
    ('ACCOUNT', '|o--o{', 'IMPORT_RUN', 'starts'),
    ('INSTITUTION', '|o--o{', 'IMPORT_RUN', 'by ePanduan code'),
    ('IMPORT_RUN', '||--o{', 'IMPORT_PROGRAM', 'finds'),
    ('PROGRAM', '|o--o{', 'IMPORT_PROGRAM', 'by programme code'),
    ('PROGRAM', '|o--o{', 'IMPORT_REQUIREMENT', 'by programme code'),
]

# Identifying relationships: the parent's key is part of the child's primary key (drawn solid). Every other
# relationship is non-identifying (drawn dashed). A child of an identifying relationship is a dependent (weak)
# entity: it cannot exist without its parent, and is drawn with rounded corners (IDEF1X).
IDENT = {
    ('STUDENT', 'ASSESSMENT'), ('QUESTION', 'ASSESSMENT'),
    ('ACADEMIC_RECORD', 'RECORD_SUBJECT'), ('SUBJECT', 'RECORD_SUBJECT'),
    ('STUDENT', 'SAVED_PROGRAM'), ('PROGRAM', 'SAVED_PROGRAM'),
    ('STUDENT', 'ACTIVITY_ATTEMPT'), ('ACTIVITY', 'ACTIVITY_ATTEMPT'),
    ('PROGRAM', 'PROGRAM_FIELD'), ('FIELD', 'PROGRAM_FIELD'),
    ('PROGRAM', 'PROGRAM_PATHWAY'),
    ('REQUIREMENT_CONDITION', 'CONDITION_SUBJECT'), ('SUBJECT', 'CONDITION_SUBJECT'),
    ('STUDENT', 'RECOMMENDATION'), ('PROGRAM', 'RECOMMENDATION'),
    ('IMPORT_RUN', 'IMPORT_PROGRAM'),
}
DEPENDENT = {child for _, child in IDENT}
assert all(any(r[0] == a and r[2] == b for r in R) for a, b in IDENT), 'every identifying pair must be a relationship'

# ---- draw.io pieces ---------------------------------------------------------------------------------------------
KW, NW, HH, RH = 64, 210, 32, 26
TW = KW + NW
GX, GY = 120, 90  # gaps between grid cells
LEFT = {'||': 'ERmandOne', '|o': 'ERzeroToOne'}
RIGHT = {'||': 'ERmandOne', 'o|': 'ERzeroToOne', '|{': 'ERoneToMany', 'o{': 'ERzeroToMany'}


def cols_of(name, mode):
    cols = T[name][1]
    if mode == 'core':
        keep = CORE_COLS[name]
        return [c for c in cols if c[0] in keep]
    if mode == 'ref':
        return [c for c in cols if c[1].startswith('PK')]
    return cols


def height(name, mode):
    return HH + RH * len(cols_of(name, mode))


def table_xml(cid, name, mode, x, y, parent='1'):
    service = T[name][0]
    _, fill, stroke = SERVICES[service]
    cols = cols_of(name, mode)
    title = name
    extra = ''
    if mode == 'ref':
        fill, stroke, extra = '#ffffff', '#9e9e9e', 'dashed=1;fontColor=#666666;'
        title = f'{name} ({service})'
    if name in DEPENDENT:
        extra += 'rounded=1;arcSize=6;'
    h = HH + RH * len(cols)
    out = [f'<mxCell id="{cid}" value="{escape(title)}" style="shape=table;startSize={HH};container=1;collapsible=0;childLayout=tableLayout;fixedRows=1;rowLines=1;fontStyle=1;align=center;resizeLast=1;html=1;fillColor={fill};strokeColor={stroke};{extra}" vertex="1" parent="{parent}"><mxGeometry x="{x}" y="{y}" width="{TW}" height="{h}" as="geometry"/></mxCell>']
    for i, (c, k) in enumerate(cols):
        rid = f'{cid}_r{i}'
        bottom = 0 if i == len(cols) - 1 else 1
        out.append(f'<mxCell id="{rid}" value="" style="shape=tableRow;horizontal=0;startSize=0;swimlaneHead=0;swimlaneBody=0;fillColor=none;collapsible=0;dropTarget=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;top=0;left=0;right=0;bottom={bottom};strokeColor={stroke};" vertex="1" parent="{cid}"><mxGeometry y="{HH + RH * i}" width="{TW}" height="{RH}" as="geometry"/></mxCell>')
        kstyle = 'fontStyle=1;' if k else ''
        out.append(f'<mxCell id="{rid}_k" value="{escape(k.replace(", ", ","))}" style="shape=partialRectangle;connectable=0;fillColor=none;top=0;left=0;bottom=0;right=0;{kstyle}overflow=hidden;whiteSpace=wrap;html=1;align=center;{extra}" vertex="1" parent="{rid}"><mxGeometry width="{KW}" height="{RH}" as="geometry"><mxRectangle width="{KW}" height="{RH}" as="alternateBounds"/></mxGeometry></mxCell>')
        nstyle = 'fontStyle=4;' if 'PK' in k else ''
        out.append(f'<mxCell id="{rid}_n" value="{escape(c)}" style="shape=partialRectangle;connectable=0;fillColor=none;top=0;left=1;bottom=0;right=0;align=left;spacingLeft=8;{nstyle}overflow=hidden;whiteSpace=wrap;html=1;strokeColor={stroke};{extra}" vertex="1" parent="{rid}"><mxGeometry x="{KW}" width="{NW}" height="{RH}" as="geometry"><mxRectangle width="{NW}" height="{RH}" as="alternateBounds"/></mxGeometry></mxCell>')
    return out


def edge_xml(eid, src, card, dst, label, cross, ident):
    a, b = card[:2], card[-2:]
    if src == dst:
        style = 'edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;exitX=1;exitY=0.2;entryX=1;entryY=0.6;'
    else:
        style = 'edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;'
    style += f'startArrow={LEFT[a]};endArrow={RIGHT[b]};startFill=0;endFill=0;fontSize=11;labelBackgroundColor=#ffffff;endSize=12;startSize=12;'
    if not ident:
        style += 'dashed=1;dashPattern=8 4;'
    style += 'strokeColor=#8a8a8a;fontColor=#555555;' if cross else 'strokeColor=#333333;'
    return f'<mxCell id="{eid}" value="{escape(label)}" style="{style}" edge="1" parent="1" source="{src}" target="{dst}"><mxGeometry relative="1" as="geometry"/></mxCell>'


def text_xml(cid, value, x, y, w, h, size=14, bold=False, extra=''):
    style = f'text;html=1;whiteSpace=wrap;align=left;verticalAlign=top;fontSize={size};' + ('fontStyle=1;' if bold else '') + extra
    return f'<mxCell id="{cid}" value="{escape(value)}" style="{style}" vertex="1" parent="1"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>'


def legend_xml(pid, x, y, services):
    cells = [text_xml(f'{pid}_lg_t', 'Legend', x, y, 300, 24, 14, True)]
    yy = y + 30
    for s in services:
        title, fill, stroke = SERVICES[s]
        cells.append(f'<mxCell id="{pid}_lg_{s}" value="{escape(title)}" style="rounded=0;html=1;whiteSpace=wrap;align=left;spacingLeft=8;fontSize=12;fillColor={fill};strokeColor={stroke};" vertex="1" parent="1"><mxGeometry x="{x}" y="{yy}" width="320" height="26" as="geometry"/></mxCell>')
        yy += 32
    notes = [
        'Solid line: identifying relationship (the parent key is part of the child primary key)',
        'Dashed line: non-identifying relationship (the foreign key is an ordinary column)',
        'Rounded table: dependent (weak) entity, it cannot exist without its parent',
        'Dark line: foreign key in the database · grey line: link across services (id only, no database foreign key)',
        'Grey dashed table: owned by another service',
        'Crow\'s foot: |o zero or one, || exactly one, o{ zero or many, |{ one or many',
        'Keys are shown as <table>_id; the column is id',
    ]
    cells.append(text_xml(f'{pid}_lg_n', '<br>'.join(escape(n) for n in notes), x, yy + 4, 560, 150, 12))
    return cells


def grid_positions(grid, mode, x0=0, y0=0):
    """grid: {name: (col, row[, dy])} -> {name: (x, y)}; rows take the height of their tallest table. dy stacks a
    second small table in a cell beside a tall one."""
    cell = {n: (v[0], v[1], v[2] if len(v) > 2 else 0) for n, v in grid.items()}
    m = lambda n: mode if not isinstance(mode, dict) else mode.get(n, 'full')
    rows = sorted({r for _, r, _ in cell.values()})
    row_h = {r: max(dy + height(n, m(n)) for n, (_, rr, dy) in cell.items() if rr == r) for r in rows}
    ys, y = {}, y0
    for r in range(0, max(rows) + 1):
        ys[r] = y
        y += row_h.get(r, 0) + GY
    return {n: (x0 + c * (TW + GX), ys[r] + dy) for n, (c, r, dy) in cell.items()}


def diagram(pid, title, cells):
    body = '<mxCell id="0"/><mxCell id="1" parent="0"/>' + ''.join(cells)
    return f'<diagram id="{pid}" name="{escape(title)}"><mxGraphModel dx="1400" dy="900" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" pageScale="1" math="0" shadow="0"><root>{body}</root></mxGraphModel></diagram>'


PREVIEW = []  # (page id, boxes [(name, x, y, w, h, fill, stroke, dashed)], edges [(a, b, dashed)])


def build_page(pid, title, heading, grid, modes, rels, legend_services, x0=0):
    pos = grid_positions(grid, modes, x0, 110)
    cells = [text_xml(f'{pid}_h', title, x0, 0, 1400, 34, 22, True), text_xml(f'{pid}_s', heading, x0, 38, 1600, 60, 13, False, 'fontColor=#555555;')]
    boxes = []
    for n, (x, y) in pos.items():
        mode = modes.get(n, 'full')
        cells += table_xml(f'{pid}_{n}', n, mode, x, y)
        _, fill, stroke = SERVICES[T[n][0]]
        boxes.append((n, x, y, TW, height(n, mode), '#ffffff' if mode == 'ref' else fill, stroke, mode == 'ref'))
    edges = []
    for i, (a, card, b, label) in enumerate(rels):
        if a in pos and b in pos:
            cross = T[a][0] != T[b][0]
            cells.append(edge_xml(f'{pid}_e{i}', f'{pid}_{a}', card, f'{pid}_{b}', label, cross, (a, b) in IDENT))
            edges.append((a, b, cross))
    right = max(x for x, _ in pos.values()) + TW + 140
    cells += legend_xml(pid, right, 110, legend_services)
    PREVIEW.append((pid, boxes, edges, pos))
    return diagram(pid, title, cells)


def service_page(pid, title, service, grid, heading):
    owned = {n for n in grid if T[n][0] == service}
    modes = {n: ('full' if n in owned else 'ref') for n in grid}
    # A relation is drawn on the page of the service that holds the key (the child table).
    rels = [r for r in R if r[2] in owned and r[0] in grid]
    services = [service] + sorted({T[n][0] for n in grid if n not in owned})
    return build_page(pid, title, heading, grid, modes, rels, services)


pages = []

# 1 Core ERD
core_grid = {
    'QUESTION': (0, 0), 'ASSESSMENT': (1, 0), 'STUDENT': (2, 0), 'ACCOUNT': (3, 0),
    'ACADEMIC_RECORD': (2, 1), 'RECOMMENDATION': (3, 1),
    'RECORD_SUBJECT': (2, 2), 'PROGRAM': (3, 2), 'INSTITUTION': (4, 2),
    'SUBJECT': (2, 3), 'ENTRY_REQUIREMENT': (3, 3), 'ADMISSION_STAT': (4, 3),
    'CONDITION_SUBJECT': (2, 4), 'REQUIREMENT_CONDITION': (3, 4),
}
core_rels = [r for r in R if r[0] in core_grid and r[2] in core_grid and r[3] not in ('prepares / approves', 'Form 4 stream')]
pages.append(build_page('core', '1 Core ERD', 'The tables EduLaunch is about: a student, their results and interests, the programmes and their entry requirements, and the recommendations that join them. Key columns only; every column is on the service pages.',
                        core_grid, {n: 'core' for n in core_grid}, core_rels, ['profile', 'catalogue', 'recommendation']))

# Service grids (also used, without the grey tables, inside the full ERD)
PROFILE = {
    'QUESTION': (0, 0), 'ASSESSMENT': (1, 0), 'ACCOUNT': (2, 0),
    'ACTIVITY': (0, 1), 'ACTIVITY_ATTEMPT': (1, 1), 'STUDENT': (2, 1), 'SAVED_PROGRAM': (3, 1), 'PROGRAM': (4, 1),
    'RECORD_SUBJECT': (0, 2), 'ACADEMIC_RECORD': (1, 2), 'ROADMAP_STEP': (3, 2), 'CAREER': (4, 2),
    'SUBJECT': (0, 3), 'FIELD': (1, 3),
}
CATALOGUE = {
    'INSTITUTION_SOURCE': (0, 0), 'INSTITUTION': (1, 0), 'ACCOUNT': (2, 0),
    'ADMISSION_STAT': (0, 1), 'PROGRAM_PATHWAY': (0, 1, 260), 'PROGRAM': (1, 1), 'ENTRY_REQUIREMENT': (2, 1),
    'PROGRAM_ENTRY_ROUTE': (0, 2), 'PROGRAM_FIELD': (1, 2), 'REQUIREMENT_CONDITION': (2, 2),
    'NEC_FIELD': (0, 3), 'FIELD': (1, 3), 'CONDITION_SUBJECT': (2, 3), 'SUBJECT': (3, 3),
    'CAREER': (0, 4), 'ACTIVITY': (1, 4),
}
RECOMMEND = {'STUDENT': (0, 0), 'RECOMMENDATION': (1, 0), 'PROGRAM': (2, 0)}
ENGAGE = {'SUPPORT_TICKET': (1, 0), 'PROGRAM': (2, 0), 'ACCOUNT': (0, 1), 'NOTIFICATION': (1, 1), 'CONTACT_MESSAGE': (1, 2)}
CONTENT = {'ACCOUNT': (0, 0), 'IMPORT_RUN': (1, 0), 'INSTITUTION': (2, 0), 'IMPORT_PROGRAM': (1, 1), 'PROGRAM': (2, 1), 'IMPORT_REQUIREMENT': (3, 1)}


# 2 Full ERD: one container per service
def full_page():
    pid = 'full'
    owned = lambda g, svc: {n: p for n, p in g.items() if T[n][0] == svc}
    cells = [text_xml(f'{pid}_h', '2 Full ERD', 0, 0, 1400, 34, 22, True),
             text_xml(f'{pid}_s', 'All 31 tables in the five service databases, each in its service box, with every relationship: inside a service (dark, a database foreign key) and across services (grey, the id only). Solid: identifying; dashed: non-identifying; rounded tables are dependent (weak) entities.', 0, 38, 1800, 40, 13, False, 'fontColor=#555555;')]
    boxes, pos, size = [], {}, {}

    def container(svc, grid, cx, cy):
        cols = sorted({v[0] for v in grid.values()}); rows = sorted({v[1] for v in grid.values()})
        cmap = {c: i for i, c in enumerate(cols)}; rmap = {r: i for i, r in enumerate(rows)}
        packed = {n: (cmap[v[0]], rmap[v[1]], v[2] if len(v) > 2 else 0) for n, v in grid.items()}
        inner = grid_positions(packed, 'full', 30, 56)
        w = max(x for x, _ in inner.values()) + TW + 30
        h = max(y + height(n, 'full') for n, (_, y) in inner.items()) + 30
        title, fill, stroke = SERVICES[svc]
        cid = f'{pid}_box_{svc}'
        cells.append(f'<mxCell id="{cid}" value="{escape(title)}" style="swimlane;html=1;startSize=36;fontStyle=1;fontSize=14;fillColor={fill};strokeColor={stroke};swimlaneFillColor=#ffffff;rounded=1;arcSize=2;" vertex="1" parent="1"><mxGeometry x="{cx}" y="{cy}" width="{w}" height="{h}" as="geometry"/></mxCell>')
        for n, (x, y) in inner.items():
            cells.extend(table_xml(f'{pid}_{n}', n, 'full', x, y, parent=cid))
            pos[n] = (cx + x, cy + y)
            boxes.append((n, cx + x, cy + y, TW, height(n, 'full'), fill, stroke, False))
        size[svc] = (w, h)

    # Profile on the left, the catalogue on the right, and the three services that point at both (recommendation,
    # engagement, content) stacked in the middle, so most links across services are short.
    GAP = 160
    # In the full ERD the profile tables that point at the catalogue sit on the right of their box, facing it.
    full_profile = {'QUESTION': (0, 0), 'ASSESSMENT': (1, 0), 'ACCOUNT': (2, 0), 'ROADMAP_STEP': (3, 0),
                    'ACTIVITY_ATTEMPT': (1, 1), 'STUDENT': (2, 1), 'SAVED_PROGRAM': (3, 1),
                    'ACADEMIC_RECORD': (2, 2), 'RECORD_SUBJECT': (3, 2)}
    container('profile', full_profile, 0, 110)
    mid = size['profile'][0] + GAP
    container('recommendation', {'RECOMMENDATION': (0, 0)}, mid, 110)
    y = 110 + size['recommendation'][1] + GAP
    container('engagement', {'SUPPORT_TICKET': (0, 0), 'NOTIFICATION': (0, 1), 'CONTACT_MESSAGE': (0, 2)}, mid, y)
    y += size['engagement'][1] + GAP
    container('content', {'IMPORT_RUN': (0, 0), 'IMPORT_PROGRAM': (0, 1), 'IMPORT_REQUIREMENT': (0, 2)}, mid, y)
    x = mid + size['engagement'][0] + GAP
    container('catalogue', owned(CATALOGUE, 'catalogue'), x, 110)
    edges = []
    for i, (a, card, b, label) in enumerate(R):
        cross = T[a][0] != T[b][0]
        cells.append(edge_xml(f'{pid}_e{i}', f'{pid}_{a}', card, f'{pid}_{b}', label, cross, (a, b) in IDENT))
        edges.append((a, b, cross))
    cells += legend_xml(pid, x + size['catalogue'][0] + GAP, 110, list(SERVICES))
    PREVIEW.append((pid, boxes, edges, pos))
    return diagram(pid, '2 Full ERD', cells)


pages.append(full_page())
pages.append(service_page('svc_profile', '3 profile', 'profile', PROFILE,
                          'Profile service: accounts and students, results (with slip readings), the interest test, saved programmes and the study plan. account_id is the Supabase Auth user id.'))
pages.append(service_page('svc_catalogue', '4 catalogue', 'catalogue', CATALOGUE,
                          'Catalogue service: institutions, programmes, entry requirements (Syarat Am and Syarat Khas, line by line), merit history, fields, subjects and careers. An admin prepares, another admin approves (prepared_by / approved_by).'))
pages.append(service_page('svc_recommendation', '5 recommendation', 'recommendation', RECOMMEND,
                          'Recommendation service: one cached row per student and programme, worked out from the profile and the catalogue (read through their APIs) and refreshed when results, interests or requirements change.'))
pages.append(service_page('svc_engagement', '6 engagement', 'engagement', ENGAGE,
                          'Engagement service: notices to students, their questions to the team, and messages from the public contact form (deleted 90 days after they are answered).'))
pages.append(service_page('svc_content', '7 content', 'content', CONTENT,
                          'Content service (Python): ePanduan import runs, the programmes each run found, and the Syarat Khas text read for accepted programmes. Matched to the catalogue by programme code.'))

doc = '<mxfile host="app.diagrams.net" pages="%d">' % len(pages) + ''.join(pages) + '</mxfile>'
open(OUT, 'w', encoding='utf-8').write(doc)
print('wrote', os.path.relpath(OUT), len(pages), 'pages,', len(T), 'tables,', len(R), 'relationships')

# ---- PNG preview for checking the layout (boxes and straight lines only) ------------------------------------------
if '--preview' in sys.argv:
    from PIL import Image, ImageDraw
    out_dir = sys.argv[sys.argv.index('--preview') + 1]
    os.makedirs(out_dir, exist_ok=True)
    for pid, boxes, edges, pos in PREVIEW:
        W = max(x + w for _, x, _, w, _, _, _, _ in boxes) + 40
        H = max(y + h for _, _, y, _, h, _, _, _ in boxes) + 40
        img = Image.new('RGB', (int(W), int(H)), 'white')
        d = ImageDraw.Draw(img)
        centre = {n: (x + w / 2, y + h / 2) for n, x, y, w, h, *_ in boxes}
        for a, b, cross in edges:
            d.line([centre[a], centre[b]], fill=(150, 150, 150) if cross else (40, 40, 40), width=2)
        for n, x, y, w, h, fill, stroke, dashed in boxes:
            d.rectangle([x, y, x + w, y + h], fill=fill, outline=stroke, width=2)
            d.text((x + 8, y + 8), n, fill='black')
        img.save(os.path.join(out_dir, f'{pid}.png'))
    print('previews in', out_dir)
