import { TaskNodeConfig } from '../types';

/**
 * DAG 拓扑排序器
 * 基于 Kahn 算法（BFS），将节点按依赖关系排成可执行的层级序列。
 *
 * 返回值是一个二维数组：
 *   - 外层的每个元素是一个"层级"（同一层级内的节点可以并行执行）
 *   - 内层是该层级中的节点 ID 列表
 *
 * 例如: [["A"], ["B", "C"], ["D"]]
 *   表示先执行 A，然后 B 和 C 可以并行，最后执行 D
 */
export class TopologySorter {

  sort(nodes: TaskNodeConfig[]): string[][] {
    const nodeMap = new Map(nodes.map(n => [n.id, n]));

    // 1. 构建入度表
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

    // 2. Kahn BFS — 逐层剥离入度为 0 的节点
    const levels: string[][] = [];
    const visited = new Set<string>();

    while (visited.size < nodes.length) {
      // 找出当前所有入度为 0 的节点（即所有依赖都已完成的节点）
      const currentLevel: string[] = [];
      for (const [id, degree] of inDegree) {
        if (degree === 0 && !visited.has(id)) {
          currentLevel.push(id);
        }
      }

      if (currentLevel.length === 0) {
        // 还有节点没被访问，但找不到入度为 0 的 → 存在循环依赖
        const remaining = nodes.filter(n => !visited.has(n.id)).map(n => n.id);
        throw new Error(`检测到循环依赖! 涉及节点: [${remaining.join(', ')}]`);
      }

      // 将本层节点标记为已访问，并将它们的下游节点入度减 1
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
}
