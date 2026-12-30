import { describe, expect, it } from 'vitest';
import { graphProblems, type RoadmapGraph } from './graph.js';
import { PROGRESSES_TO, Qualifications, canProgress, leadsToWork, walk } from './progression.js';

const all = () => true;

describe('progression', () => {
  it.each(['foundation', 'matriculation', 'stpm', 'a_level', 'ib', 'stam'] as const)('%s leads to a degree only, never straight to work', (q) => {
    expect(PROGRESSES_TO[q]).toEqual(['degree']);
    expect(leadsToWork(q)).toBe(false);
  });

  it('never goes from SPM, SVM or SKM straight to a degree', () => {
    for (const q of ['spm', 'svm', 'skm', 'certificate', 'igcse', 'o_level', 'upper_secondary', 'lower_secondary'] as const) expect(canProgress(q, 'degree')).toBe(false);
  });

  it('keeps DVM and DKM apart from the diploma', () => {
    expect(PROGRESSES_TO.svm).toContain('dvm');
    expect(PROGRESSES_TO.skm).toContain('dkm');
    expect(canProgress('certificate', 'dvm')).toBe(false);
    expect(canProgress('dvm', 'diploma')).toBe(false);
  });

  it('ends every route in a qualification that leads to work, and repeats none', () => {
    for (const start of Qualifications) {
      for (const path of walk(start, all)) {
        expect(leadsToWork(path[path.length - 1]!)).toBe(true);
        expect(new Set(path).size).toBe(path.length);
        path.slice(1).forEach((q, i) => expect(canProgress(path[i]!, q)).toBe(true));
      }
    }
  });

  it('drops a route that would stop at a pre-university qualification', () => {
    expect([...new Set(walk('spm', (_, to) => to !== 'degree').map((p) => p[1]))]).toEqual(['diploma', 'certificate', 'skm']);
  });
});

describe('graphProblems', () => {
  const graph = (over: Partial<RoadmapGraph>): RoadmapGraph => ({
    nodes: [{ id: 'spm', type: 'CURRENT_STAGE', qualification: 'spm' }, { id: 'foundation', type: 'QUALIFICATION', qualification: 'foundation' }, { id: 'degree', type: 'PROGRAMME_TYPE', qualification: 'degree' }, { id: 'career', type: 'CAREER' }],
    edges: [{ from: 'spm', to: 'foundation', type: 'PROGRESSES_TO' }, { from: 'foundation', to: 'degree', type: 'PROGRESSES_TO' }, { from: 'degree', to: 'career', type: 'LEADS_TO' }],
    ...over,
  });

  it('accepts SPM → foundation → degree → career', () => expect(graphProblems(graph({}))).toEqual([]));
  it('refuses a career straight after a foundation', () => {
    expect(graphProblems(graph({ edges: [{ from: 'spm', to: 'foundation', type: 'PROGRESSES_TO' }, { from: 'foundation', to: 'career', type: 'LEADS_TO' }] }))).toContain('foundation does not lead to work');
  });
  it('refuses SPM straight to a degree', () => {
    expect(graphProblems(graph({ edges: [{ from: 'spm', to: 'degree', type: 'PROGRESSES_TO' }, { from: 'degree', to: 'career', type: 'LEADS_TO' }] }))).toContain('spm cannot progress to degree');
  });
  it('refuses a career nothing leads to, a missing node, a repeated node and a loop', () => {
    expect(graphProblems(graph({ edges: [] }))).toContain('career has no qualification before it');
    expect(graphProblems(graph({ edges: [{ from: 'spm', to: 'x', type: 'PROGRESSES_TO' }, { from: 'degree', to: 'career', type: 'LEADS_TO' }] }))).toContain('spm → x names a missing node');
    const g = graph({});
    expect(graphProblems({ ...g, nodes: [...g.nodes, g.nodes[0]!] })).toContain('the same node twice');
    expect(graphProblems({ ...g, edges: [...g.edges, { from: 'degree', to: 'spm', type: 'PROGRESSES_TO' }] })).toContain('a loop');
  });
});
