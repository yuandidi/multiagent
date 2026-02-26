import { TaskNodeConfig } from '../types';

/**
 * DAG 拓扑排序（纯函数）
 * 基于 Kahn 算法（BFS），将节点按依赖关系排成可并行执行的层级序列。
 *
 * 返回二维数组：外层每个元素是一个"层级"（同层可并行），内层是节点 ID 列表
 * 例: [["A"], ["B", "C"], ["D"]] → 先 A，然后 B/C 并行，最后 D
 */
export function sortTopology(nodes: TaskNodeConfig[]): string[][] {
  const nodeMap = new Map(nodes.map(n => [n.id, n]));

  // 构建入度表
  const inDegree = new Map<string, number>();
  for (const node of nodes) {
    if (!inDegree.has(node.id)) inDegree.set(node.id, 0);
    for (const dep of node.dependencies) {
      if (!nodeMap.has(dep)) {
        throw new Error(`节点 "${node.id}" 依赖了不存在的节点 "${dep}"`);
      }
    }
    inDegree.set(node.id, node.dependencies.length);
  }

  // Kahn BFS — 逐层剥离入度为 0 的节点
  const levels: string[][] = [];
  const visited = new Set<string>();

  while (visited.size < nodes.length) {
    const currentLevel: string[] = [];
    for (const [id, degree] of inDegree) {
      if (degree === 0 && !visited.has(id)) {
        currentLevel.push(id);
      }
    }

    if (currentLevel.length === 0) {
      const remaining = nodes.filter(n => !visited.has(n.id)).map(n => n.id);
      throw new Error(`检测到循环依赖! 涉及节点: [${remaining.join(', ')}]`);
    }

    for (const id of currentLevel) {
      visited.add(id);
      for (const node of nodes) {
        if (node.dependencies.includes(id)) {
          inDegree.set(node.id, inDegree.get(node.id)! - 1);
        }
      }
    }

    levels.push(currentLevel);
  }

  return levels;
}
