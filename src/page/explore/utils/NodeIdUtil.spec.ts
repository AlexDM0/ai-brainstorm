import { describe, expect, test } from 'bun:test';
import { NodeIdUtil } from './NodeIdUtil.ts';

/** A press on a balloon is acted on by what its id stands for, so each id may belong to one kind only. */

describe('NodeIdUtil', () => {
  test('reads back what it wrote, as one kind only', () => {
    const cluster = NodeIdUtil.ofCluster('cluster-cost');
    const research = NodeIdUtil.ofResearch('R1');

    expect([cluster, research, 'cost'].map(NodeIdUtil.clusterIdIn)).toEqual(['cluster-cost', null, null]);
    expect([cluster, research, 'cost'].map(NodeIdUtil.researchIdIn)).toEqual([null, 'R1', null]);
    expect([cluster, research, 'cost'].map(NodeIdUtil.ideaIdIn)).toEqual([null, null, 'cost']);
  });
});
