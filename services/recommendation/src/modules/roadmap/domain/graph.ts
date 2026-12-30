import { canProgress, leadsToWork, type Qualification } from './progression.js';

export type NodeType =
  | 'CURRENT_STAGE' | 'EDUCATION_LEVEL' | 'QUALIFICATION' | 'STREAM' | 'COURSE_FIELD' | 'PROGRAMME_TYPE' | 'CAREER' | 'ALTERNATIVE_PATHWAY' | 'IMPROVEMENT_TARGET';
export type EdgeType = 'PROGRESSES_TO' | 'REQUIRES' | 'ALTERNATIVE_TO' | 'LEADS_TO' | 'PREPARES_FOR';

export interface GraphNode {
  id: string;
  type: NodeType;
  /** The qualification a node stands for, or the one a programme awards. */
  qualification?: Qualification;
  /** The field of study, for a course or a career. */
  field?: string;
}
export interface GraphEdge {
  from: string;
  to: string;
  type: EdgeType;
}
export interface RoadmapGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/** Collects nodes and edges once each: two routes through the same diploma share its node. */
export class GraphBuilder {
  private readonly nodes = new Map<string, GraphNode>();
  private readonly edges = new Map<string, GraphEdge>();

  node(node: GraphNode): string {
    if (!this.nodes.has(node.id)) this.nodes.set(node.id, node);
    return node.id;
  }

  edge(from: string, to: string, type: EdgeType): void {
    this.edges.set(`${from}|${type}|${to}`, { from, to, type });
  }

  build(): RoadmapGraph {
    const graph = { nodes: [...this.nodes.values()], edges: [...this.edges.values()] };
    const problems = graphProblems(graph);
    // A roadmap that breaks the progression rules is a bug here, never something to show a student.
    if (problems.length) throw new Error(`Invalid roadmap: ${problems.join('; ')}`);
    return graph;
  }
}

/** Everything wrong with a graph: unknown or repeated nodes, steps the progression table does not have, loops, work too early. */
export function graphProblems({ nodes, edges }: RoadmapGraph): string[] {
  const problems: string[] = [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  if (byId.size !== nodes.length) problems.push('the same node twice');
  const forward = new Map<string, string[]>();
  for (const e of edges) {
    const [from, to] = [byId.get(e.from), byId.get(e.to)];
    if (!from || !to) {
      problems.push(`${e.from} → ${e.to} names a missing node`);
      continue;
    }
    if (e.type === 'PROGRESSES_TO' && (!from.qualification || !to.qualification || !canProgress(from.qualification, to.qualification))) problems.push(`${from.id} cannot progress to ${to.id}`);
    if (e.type === 'LEADS_TO' && (to.type !== 'CAREER' || !from.qualification || !leadsToWork(from.qualification))) problems.push(`${from.id} does not lead to work`);
    if (e.type === 'PROGRESSES_TO' || e.type === 'LEADS_TO') forward.set(e.from, [...(forward.get(e.from) ?? []), e.to]);
  }
  for (const n of nodes) if (n.type === 'CAREER' && !edges.some((e) => e.to === n.id && e.type === 'LEADS_TO')) problems.push(`${n.id} has no qualification before it`);

  const state = new Map<string, 'open' | 'done'>();
  const loops = (id: string): boolean => {
    if (state.get(id) === 'open') return true;
    if (state.get(id) === 'done') return false;
    state.set(id, 'open');
    const found = (forward.get(id) ?? []).some(loops);
    state.set(id, 'done');
    return found;
  };
  if (nodes.some((n) => loops(n.id))) problems.push('a loop');
  return problems;
}
