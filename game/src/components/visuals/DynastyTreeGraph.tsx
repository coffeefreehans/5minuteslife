import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { DynastyMemberNode } from '../../types/game';
import { PixelPortrait } from './PixelPortrait';

interface DynastyTreeGraphProps {
  tree: DynastyMemberNode[];
  activeMemberId?: string;
  theme?: 'light' | 'dark';
  onSelectMember?: (node: DynastyMemberNode) => void;
}

interface NodeLayoutPos {
  x: number;
  y: number;
  node: DynastyMemberNode;
  isRoot: boolean;
  isDirectLineage: boolean;
  branchOrder: number;
  subtreeWidth: number;
}

const CARD_W = 216;
const CARD_H = 118;
const GAP_X = 40;
const LEVEL_H = 196;
const TOP_OFFSET = 112;

export const DynastyTreeGraph: React.FC<DynastyTreeGraphProps> = ({
  tree,
  activeMemberId,
  theme = 'light',
  onSelectMember,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [selectedNode, setSelectedNode] = useState<DynastyMemberNode | null>(null);
  const [viewMode, setViewMode] = useState<'branch' | 'scroll'>('branch');
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [containerWidth, setContainerWidth] = useState<number>(760);

  // Track container width dynamically for perfect viewport centering
  useEffect(() => {
    if (!containerRef.current) return;
    const updateWidth = () => {
      if (containerRef.current && containerRef.current.clientWidth > 0) {
        setContainerWidth(containerRef.current.clientWidth);
      }
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  // 1. Build index maps and lineage path
  const { nodeMap, childrenMap, roots, activeLineageIds, maxGen } = useMemo(() => {
    const nMap = new Map<string, DynastyMemberNode>();
    const cMap = new Map<string, DynastyMemberNode[]>();
    let mGen = 1;

    for (const node of tree) {
      nMap.set(node.id, node);
      if (node.generation > mGen) mGen = node.generation;
    }

    // Connect children to parents
    const rootList: DynastyMemberNode[] = [];
    for (const node of tree) {
      if (node.generation === 1 || !node.parentId || !nMap.has(node.parentId)) {
        rootList.push(node);
      } else {
        const siblings = cMap.get(node.parentId) || [];
        siblings.push(node);
        cMap.set(node.parentId, siblings);
      }
    }

    // Sort siblings by birthYear
    cMap.forEach((children) => {
      children.sort((a, b) => a.birthYear - b.birthYear);
    });

    // Identify active direct lineage path (from active member or latest player up to founder)
    const lineage = new Set<string>();
    let curr = (activeMemberId ? nMap.get(activeMemberId) : undefined) ||
      [...tree].reverse().find((n) => n.isPlayerPlayed);

    while (curr) {
      lineage.add(curr.id);
      if (!curr.parentId) break;
      curr = nMap.get(curr.parentId);
    }

    return {
      nodeMap: nMap,
      childrenMap: cMap,
      roots: rootList.sort((a, b) => a.birthYear - b.birthYear),
      activeLineageIds: lineage,
      maxGen: mGen,
    };
  }, [tree, activeMemberId]);

  // 2. Compute tree layout coordinates (X, Y for each node)
  const { positions, canvasWidth, canvasHeight, connections, rootCenterX } = useMemo(() => {
    // Helper to calculate subtree width
    const subtreeWidthMemo = new Map<string, number>();
    const getSubtreeWidth = (nodeId: string): number => {
      if (subtreeWidthMemo.has(nodeId)) return subtreeWidthMemo.get(nodeId)!;
      const children = childrenMap.get(nodeId) || [];
      if (children.length === 0) {
        subtreeWidthMemo.set(nodeId, CARD_W + GAP_X);
        return CARD_W + GAP_X;
      }
      let sum = 0;
      for (const child of children) {
        sum += getSubtreeWidth(child.id);
      }
      const finalW = Math.max(CARD_W + GAP_X, sum);
      subtreeWidthMemo.set(nodeId, finalW);
      return finalW;
    };

    const totalTreeWidth = roots.reduce((acc, r) => acc + getSubtreeWidth(r.id), 0);
    // Dynamically match canvas width to modal container so the tree is centered with zero unnecessary scrollbar
    const calculatedWidth = Math.max(containerWidth || 760, totalTreeWidth + 80);
    // STRICT HORIZONTAL CENTERING of the tree in the canvas
    const startX = Math.max(30, (calculatedWidth - totalTreeWidth) / 2);

    const posMap = new Map<string, NodeLayoutPos>();

    // Recursive position assigner
    const assignPositions = (
      nodeId: string,
      leftX: number,
      genIdx: number,
      isRoot: boolean,
      order: number
    ) => {
      const node = nodeMap.get(nodeId)!;
      const children = childrenMap.get(nodeId) || [];
      const subWidth = getSubtreeWidth(nodeId);
      const y = TOP_OFFSET + (node.generation - 1) * LEVEL_H;
      const isDirect = activeLineageIds.has(node.id);

      if (children.length === 0) {
        const x = leftX + subWidth / 2;
        posMap.set(nodeId, {
          x,
          y,
          node,
          isRoot,
          isDirectLineage: isDirect,
          branchOrder: order,
          subtreeWidth: subWidth,
        });
      } else {
        let curLeft = leftX;
        for (let i = 0; i < children.length; i++) {
          const child = children[i];
          const childSubW = getSubtreeWidth(child.id);
          assignPositions(child.id, curLeft, genIdx + 1, false, i);
          curLeft += childSubW;
        }

        // Center parent directly above the span of its children
        const firstChildPos = posMap.get(children[0].id)!;
        const lastChildPos = posMap.get(children[children.length - 1].id)!;
        const x = (firstChildPos.x + lastChildPos.x) / 2;
        posMap.set(nodeId, {
          x,
          y,
          node,
          isRoot,
          isDirectLineage: isDirect,
          branchOrder: order,
          subtreeWidth: subWidth,
        });
      }
    };

    // Lay out all root trees starting from startX
    let currentX = startX;
    roots.forEach((root, idx) => {
      const rootW = getSubtreeWidth(root.id);
      assignPositions(root.id, currentX, 1, true, idx);
      currentX += rootW;
    });

    const calculatedHeight = Math.max(540, TOP_OFFSET + maxGen * LEVEL_H + 50);

    // Build branch connections (parent -> child)
    const conns: {
      parentPos: NodeLayoutPos;
      childPos: NodeLayoutPos;
      isDirectLineage: boolean;
      branchIndex: number;
      totalSiblings: number;
    }[] = [];

    posMap.forEach((parentPos) => {
      const children = childrenMap.get(parentPos.node.id) || [];
      children.forEach((childNode, childIdx) => {
        const childPos = posMap.get(childNode.id);
        if (childPos) {
          const isDirect = parentPos.isDirectLineage && childPos.isDirectLineage;
          conns.push({
            parentPos,
            childPos,
            isDirectLineage: isDirect,
            branchIndex: childIdx,
            totalSiblings: children.length,
          });
        }
      });
    });

    // Center X of all root positions (used to perfectly center the top emblem)
    const rootPositions = roots.map((r) => posMap.get(r.id)).filter(Boolean) as NodeLayoutPos[];
    const firstRootX = rootPositions[0]?.x ?? calculatedWidth / 2;
    const lastRootX = rootPositions[rootPositions.length - 1]?.x ?? calculatedWidth / 2;
    const rCenterX = (firstRootX + lastRootX) / 2;

    return {
      positions: posMap,
      canvasWidth: calculatedWidth,
      canvasHeight: calculatedHeight,
      connections: conns,
      rootCenterX: rCenterX,
    };
  }, [nodeMap, childrenMap, roots, activeLineageIds, maxGen, containerWidth]);

  // Center scroll container on initial render
  useEffect(() => {
    if (containerRef.current) {
      const container = containerRef.current;
      const targetScroll = (canvasWidth * zoomScale - container.clientWidth) / 2;
      if (targetScroll > 0) {
        container.scrollLeft = targetScroll;
      }
    }
  }, [canvasWidth, zoomScale]);

  const handleNodeClick = (node: DynastyMemberNode) => {
    setSelectedNode(node);
    if (onSelectMember) onSelectMember(node);
  };

  const handleZoom = (delta: number) => {
    setZoomScale((prev) => Math.min(1.4, Math.max(0.6, Math.round((prev + delta) * 10) / 10)));
  };

  // Sort chronological members for scroll view
  const chronologicalMembers = useMemo(() => {
    return [...tree].sort((a, b) => {
      if (a.generation !== b.generation) return a.generation - b.generation;
      return a.birthYear - b.birthYear;
    });
  }, [tree]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Top Controls & Status Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          padding: '8px 14px',
          background: 'var(--paper-warm, #F4EFE6)',
          borderRadius: 'var(--radius-sm, 10px)',
          border: '1px solid var(--rule, #E2D9C8)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="tag tag--pine" style={{ fontWeight: 700 }}>
            🌲 宗脉世系之树
          </span>
          <span style={{ fontSize: '0.84rem', color: 'var(--ink-soft)' }}>
            绵延 <strong>{maxGen}</strong> 代 · 共 <strong>{tree.length}</strong> 位宗亲 · 从上往下开枝散叶
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* View Mode Switcher */}
          <div
            style={{
              display: 'inline-flex',
              background: 'var(--paper)',
              borderRadius: 6,
              border: '1px solid var(--rule)',
              padding: 2,
            }}
          >
            <button
              type="button"
              className={`btn btn--xs ${viewMode === 'branch' ? 'btn--primary' : 'btn--ghost'}`}
              style={{ padding: '3px 10px', fontSize: '0.78rem' }}
              onClick={() => setViewMode('branch')}
            >
              🌲 树枝世系图
            </button>
            <button
              type="button"
              className={`btn btn--xs ${viewMode === 'scroll' ? 'btn--primary' : 'btn--ghost'}`}
              style={{ padding: '3px 10px', fontSize: '0.78rem' }}
              onClick={() => setViewMode('scroll')}
            >
              📜 世代列传轴
            </button>
          </div>

          {/* Zoom Controls (only in branch view) */}
          {viewMode === 'branch' && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                className="btn btn--secondary btn--xs"
                style={{ padding: '3px 8px' }}
                onClick={() => handleZoom(-0.1)}
                title="缩小"
              >
                ➖
              </button>
              <span
                style={{
                  fontSize: '0.76rem',
                  minWidth: 42,
                  textAlign: 'center',
                  fontFamily: 'monospace',
                }}
              >
                {Math.round(zoomScale * 100)}%
              </span>
              <button
                type="button"
                className="btn btn--secondary btn--xs"
                style={{ padding: '3px 8px' }}
                onClick={() => handleZoom(0.1)}
                title="放大"
              >
                ➕
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--xs"
                style={{ padding: '3px 8px', fontSize: '0.74rem' }}
                onClick={() => setZoomScale(1)}
              >
                重置
              </button>
            </div>
          )}
        </div>
      </div>

      {/* VIEW 1: ORGANIC TREE BRANCH VIEW (从上往下如树枝伸展，严格居中对齐) */}
      {viewMode === 'branch' && (
        <div
          ref={containerRef}
          className="dynasty-branch-canvas-container"
          style={{
            position: 'relative',
            width: '100%',
            height: 520,
            overflow: 'auto',
            background: theme === 'dark' ? '#171412' : '#FAF6EE',
            borderRadius: 'var(--radius-sm, 10px)',
            border: '1px solid var(--rule, #E2D9C8)',
            boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.04)',
          }}
        >
          {/* Scaled Wrapper */}
          <div
            style={{
              position: 'relative',
              width: canvasWidth * zoomScale,
              height: canvasHeight * zoomScale,
              transformOrigin: 'top left',
              transition: 'width 0.15s ease, height 0.15s ease',
            }}
          >
            <div
              style={{
                position: 'relative',
                width: canvasWidth,
                height: canvasHeight,
                transform: `scale(${zoomScale})`,
                transformOrigin: 'top left',
              }}
            >
              {/* TOP TREE CROWN & ROOT EMBLEM - STRICTLY ALIGNED WITH ROOT CENTER */}
              <div
                style={{
                  position: 'absolute',
                  top: 14,
                  left: rootCenterX,
                  transform: 'translateX(-50%)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 18px',
                  background: 'var(--paper-warm, #F4EFE6)',
                  border: '1.5px solid #82542B',
                  borderRadius: 20,
                  boxShadow: '0 3px 10px rgba(92,58,33,0.12)',
                  zIndex: 4,
                  whiteSpace: 'nowrap',
                }}
              >
                <span style={{ fontSize: '1.1rem' }}>🌲</span>
                <span
                  style={{
                    fontSize: '0.86rem',
                    fontWeight: 800,
                    letterSpacing: '0.06em',
                    color: '#5A3A1F',
                  }}
                >
                  始祖立宗 · 根深叶茂（从上至下传世系）
                </span>
                <span style={{ fontSize: '0.8rem' }}>🌿</span>
              </div>

              {/* SVG TREE BRANCH NETWORK (枝干、曲木分叉、树节与嫩芽) */}
              <svg
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: canvasWidth,
                  height: canvasHeight,
                  pointerEvents: 'none',
                  zIndex: 2,
                }}
              >
                <defs>
                  {/* Bark drop shadow */}
                  <filter id="branchShadow" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="2" stdDeviation="2" floodOpacity="0.16" />
                  </filter>
                  {/* Glowing active lineage */}
                  <linearGradient id="activeBranchGlow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#D46A43" />
                    <stop offset="100%" stopColor="#E5A83B" />
                  </linearGradient>
                </defs>

                {/* 1. Master Root Trunk descending from Top Header to Generation 1 roots */}
                {roots.map((root) => {
                  const rootPos = positions.get(root.id);
                  if (!rootPos) return null;
                  const topHeaderY = 44;
                  const rootEntryY = rootPos.y - CARD_H / 2;

                  return (
                    <g key={`root-trunk-${root.id}`}>
                      {/* Vertical master trunk strictly on rootPos.x */}
                      <line
                        x1={rootPos.x}
                        y1={topHeaderY}
                        x2={rootPos.x}
                        y2={rootEntryY}
                        stroke="#5A3A1F"
                        strokeWidth="8"
                        strokeLinecap="round"
                        filter="url(#branchShadow)"
                      />
                      <line
                        x1={rootPos.x}
                        y1={topHeaderY}
                        x2={rootPos.x}
                        y2={rootEntryY}
                        stroke="#8E5E35"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                      {/* Brass ring hanger */}
                      <circle
                        cx={rootPos.x}
                        cy={rootEntryY - 4}
                        r="5"
                        fill="none"
                        stroke="#C89B3C"
                        strokeWidth="2.5"
                      />
                      {/* Decorative leaf sprout at root entrance */}
                      <path
                        d={`M ${rootPos.x} ${rootEntryY - 14} Q ${rootPos.x - 12} ${rootEntryY - 22} ${rootPos.x - 14} ${rootEntryY - 10} Q ${rootPos.x - 6} ${rootEntryY - 12} ${rootPos.x} ${rootEntryY - 14}`}
                        fill="#3B6E52"
                      />
                      <path
                        d={`M ${rootPos.x} ${rootEntryY - 14} Q ${rootPos.x + 12} ${rootEntryY - 22} ${rootPos.x + 14} ${rootEntryY - 10} Q ${rootPos.x + 6} ${rootEntryY - 12} ${rootPos.x} ${rootEntryY - 14}`}
                        fill="#4D7C55"
                      />
                    </g>
                  );
                })}

                {/* 2. Generation Branch Connections (Parent -> Children with organic forks) */}
                {connections.map((conn, idx) => {
                  const pX = conn.parentPos.x;
                  const pExitY = conn.parentPos.y + CARD_H / 2;
                  const cX = conn.childPos.x;
                  const cEntryY = conn.childPos.y - CARD_H / 2;

                  // Bifurcation fork knot 28px below parent
                  const forkY = pExitY + 28;
                  const midY = (forkY + cEntryY) / 2;

                  // Branch path from Fork Knot to Child
                  const curvePath = `M ${pX} ${forkY} C ${pX} ${midY}, ${cX} ${midY}, ${cX} ${cEntryY}`;
                  const isPlayerLine = conn.isDirectLineage;

                  // Calculate leaf tangent position at t=0.5
                  const leafX = (pX + cX) / 2;
                  const leafY = midY;
                  const dx = cX - pX;

                  return (
                    <g key={`branch-${conn.parentPos.node.id}-${conn.childPos.node.id}-${idx}`}>
                      {/* Downward stem from parent to fork knot (drawn once per parent) */}
                      {conn.branchIndex === 0 && (
                        <g>
                          <line
                            x1={pX}
                            y1={pExitY}
                            x2={pX}
                            y2={forkY}
                            stroke="#5A3A1F"
                            strokeWidth="7"
                            strokeLinecap="round"
                          />
                          <line
                            x1={pX}
                            y1={pExitY}
                            x2={pX}
                            y2={forkY}
                            stroke="#8E5E35"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                          />
                          {/* Wooden Knurl / Branch Fork Knot */}
                          <circle
                            cx={pX}
                            cy={forkY}
                            r="6"
                            fill="#6A4628"
                            stroke="#3D2314"
                            strokeWidth="2"
                          />
                          <circle cx={pX} cy={forkY} r="2.5" fill="#C89B3C" />
                          {/* Green sprouts on knurl */}
                          <circle cx={pX - 7} cy={forkY - 2} r="2" fill="#3B6E52" />
                          <circle cx={pX + 7} cy={forkY - 2} r="2" fill="#4D7C55" />
                        </g>
                      )}

                      {/* Organic Curved Branch (Outer Bark) */}
                      <path
                        d={curvePath}
                        fill="none"
                        stroke="#5A3A1F"
                        strokeWidth={isPlayerLine ? 6 : 4}
                        strokeLinecap="round"
                        filter="url(#branchShadow)"
                      />

                      {/* Inner Wood Core */}
                      <path
                        d={curvePath}
                        fill="none"
                        stroke={isPlayerLine ? '#A76F3E' : '#8E5E35'}
                        strokeWidth={isPlayerLine ? 3.2 : 2}
                        strokeLinecap="round"
                      />

                      {/* Lineage Golden Amber Highlight for active direct inheritance */}
                      {isPlayerLine && (
                        <path
                          d={curvePath}
                          fill="none"
                          stroke="url(#activeBranchGlow)"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                      )}

                      {/* Sprouting Leaves on Curved Branch */}
                      {Math.abs(dx) > 20 && (
                        <g transform={`translate(${leafX}, ${leafY})`}>
                          <path
                            d={
                              dx > 0
                                ? 'M 0 0 Q 8 -10 12 -4 Q 8 -1 0 0'
                                : 'M 0 0 Q -8 -10 -12 -4 Q -8 -1 0 0'
                            }
                            fill="#3B6E52"
                            opacity="0.85"
                          />
                          <path
                            d={
                              dx > 0
                                ? 'M 0 0 Q 4 8 10 6 Q 6 2 0 0'
                                : 'M 0 0 Q -4 8 -10 6 Q -6 2 0 0'
                            }
                            fill="#4D7C55"
                            opacity="0.9"
                          />
                        </g>
                      )}

                      {/* Brass Hanging Loop at Child Entry Point */}
                      <circle
                        cx={cX}
                        cy={cEntryY - 4}
                        r="4.5"
                        fill="none"
                        stroke="#C89B3C"
                        strokeWidth="2"
                      />
                      <line
                        x1={cX}
                        y1={cEntryY - 8}
                        x2={cX}
                        y2={cEntryY}
                        stroke="#8E5E35"
                        strokeWidth="2"
                      />
                    </g>
                  );
                })}

                {/* 3. Prospective Budding Stem if Founder has no children yet */}
                {tree.length === 1 && roots[0] && (
                  (() => {
                    const rPos = positions.get(roots[0].id);
                    if (!rPos) return null;
                    const stemStartY = rPos.y + CARD_H / 2;
                    const stemEndY = stemStartY + 38;

                    return (
                      <g key="prospective-bud">
                        {/* Downward stem */}
                        <line
                          x1={rPos.x}
                          y1={stemStartY}
                          x2={rPos.x}
                          y2={stemEndY}
                          stroke="#5A3A1F"
                          strokeWidth="5"
                          strokeLinecap="round"
                          strokeDasharray="4 3"
                        />
                        <line
                          x1={rPos.x}
                          y1={stemStartY}
                          x2={rPos.x}
                          y2={stemEndY}
                          stroke="#8E5E35"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />
                        {/* Bud Knot */}
                        <circle cx={rPos.x} cy={stemEndY} r="6" fill="#4D7C55" stroke="#2E5A4C" strokeWidth="1.5" />
                        <circle cx={rPos.x} cy={stemEndY} r="2.5" fill="#E5A83B" />
                        {/* Sprout vector */}
                        <path
                          d={`M ${rPos.x} ${stemEndY} Q ${rPos.x - 8} ${stemEndY - 8} ${rPos.x - 10} ${stemEndY} Q ${rPos.x - 4} ${stemEndY + 2} ${rPos.x} ${stemEndY}`}
                          fill="#3B6E52"
                        />
                        <path
                          d={`M ${rPos.x} ${stemEndY} Q ${rPos.x + 8} ${stemEndY - 8} ${rPos.x + 10} ${stemEndY} Q ${rPos.x + 4} ${stemEndY + 2} ${rPos.x} ${stemEndY}`}
                          fill="#4D7C55"
                        />
                      </g>
                    );
                  })()
                )}
              </svg>

              {/* 4. HTML ANCESTRAL PLAQUES (挂在树枝上的家族名牌) */}
              {Array.from(positions.values()).map((pos) => {
                const member = pos.node;
                const isCurrent = member.id === activeMemberId;
                const isSelected = selectedNode?.id === member.id;
                const isFounder = member.generation === 1;
                const isPlayerAncestor = member.isPlayerPlayed;

                return (
                  <div
                    key={member.id}
                    onClick={() => handleNodeClick(member)}
                    style={{
                      position: 'absolute',
                      left: pos.x - CARD_W / 2,
                      top: pos.y - CARD_H / 2,
                      width: CARD_W,
                      height: CARD_H,
                      boxSizing: 'border-box',
                      padding: '8px 12px 10px',
                      overflow: 'hidden',
                      borderRadius: 'var(--radius-sm, 10px)',
                      background: isSelected
                        ? 'var(--paper-elevated, #FFFDF9)'
                        : isCurrent
                          ? 'var(--paper-elevated, #FFFDF9)'
                          : isPlayerAncestor
                            ? 'var(--paper-elevated, #FFFDF9)'
                            : 'var(--paper, #F7F2E7)',
                      border: isCurrent
                        ? '2px solid var(--forest, #2E5A4C)'
                        : isSelected
                          ? '2px solid var(--terracotta, #D46A43)'
                          : isFounder
                            ? '2px solid #C89B3C'
                            : isPlayerAncestor
                              ? '1.8px solid #82542B'
                              : '1.2px dashed var(--rule, #D1C5B4)',
                      boxShadow: isCurrent
                        ? '0 0 16px rgba(46,90,76,0.35)'
                        : isSelected
                          ? '0 0 14px rgba(212,106,67,0.3)'
                          : isFounder
                            ? '0 4px 12px rgba(200,155,60,0.18)'
                            : '0 2px 6px rgba(0,0,0,0.06)',
                      cursor: 'pointer',
                      transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                      zIndex: isCurrent || isSelected ? 5 : 3,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'scale(1.03)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'scale(1)';
                    }}
                  >
                    {/* Top Row: Generation Badge + Country + Sex */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.74rem',
                      }}
                    >
                      <span
                        className={
                          isFounder
                            ? 'tag tag--honey'
                            : isPlayerAncestor
                              ? 'tag tag--pine'
                              : 'tag tag--ghost'
                        }
                        style={{ padding: '2px 7px', fontSize: '0.7rem', fontWeight: 700 }}
                      >
                        {isFounder
                          ? '始祖 · 第 1 代'
                          : isPlayerAncestor
                            ? `主宗 · 第 ${member.generation} 代`
                            : `支系 · 第 ${member.generation} 代`}
                      </span>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ fontSize: '0.84rem' }}>{member.countryFlag}</span>
                        <span style={{ color: 'var(--muted)', fontSize: '0.76rem', fontWeight: 600 }}>
                          {member.sex === 'M' ? '♂' : '♀'}
                        </span>
                      </div>
                    </div>

                    {/* Middle Row: Avatar (40px) + Name & Status */}
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      {/* Avatar with status border */}
                      <div
                        style={{
                          position: 'relative',
                          width: 40,
                          height: 40,
                          borderRadius: '50%',
                          overflow: 'hidden',
                          border: isCurrent
                            ? '2px solid var(--forest)'
                            : '1.5px solid #82542B',
                          background: 'var(--paper)',
                          flexShrink: 0,
                        }}
                      >
                        <PixelPortrait
                          age={member.deathAge || 28}
                          sex={member.sex}
                          region="eap"
                          q={3}
                          alive={!member.deathYear}
                          seed={member.id}
                          size={40}
                          theme={theme}
                        />
                      </div>

                      {/* Name & Lifespan */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            justifyContent: 'space-between',
                          }}
                        >
                          <strong
                            style={{
                              fontSize: '0.92rem',
                              color: 'var(--ink, #1F1B18)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              lineHeight: 1.2,
                            }}
                          >
                            {member.name}
                          </strong>
                          {isCurrent && <span title="当前执掌宗主">👑</span>}
                          {!isCurrent && isPlayerAncestor && <span title="历代宗主">⭐</span>}
                        </div>

                        {/* Lifespan & Status */}
                        <div
                          style={{
                            fontSize: '0.72rem',
                            color: member.deathYear ? 'var(--muted, #666)' : 'var(--pine, #2E5A4C)',
                            marginTop: 2,
                            fontWeight: member.deathYear ? 400 : 600,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {member.deathYear ? (
                            <span>
                              {member.birthYear} - {member.deathYear} · 享年{member.deathAge}岁
                            </span>
                          ) : (
                            <span>
                              🟢 在世 · {member.birthYear}年生
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Bottom Row: Occupation & Milestone Title */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        overflow: 'hidden',
                        whiteSpace: 'nowrap',
                        fontSize: '0.72rem',
                        marginTop: 'auto',
                        paddingTop: 2,
                      }}
                    >
                      <span
                        className="tag tag--ghost"
                        style={{
                          padding: '1px 6px',
                          fontSize: '0.68rem',
                          maxWidth: '100%',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {member.occupation || '族人'}
                      </span>
                      {member.grainTitle && (
                        <span
                          style={{
                            color: 'var(--terracotta)',
                            fontSize: '0.68rem',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {member.grainTitle}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* 5. Prompt for single-generation founder awaiting descendants */}
              {tree.length === 1 && roots[0] && (
                (() => {
                  const rPos = positions.get(roots[0].id);
                  if (!rPos) return null;
                  const promptY = rPos.y + CARD_H / 2 + 56;

                  return (
                    <div
                      style={{
                        position: 'absolute',
                        left: rPos.x,
                        top: promptY,
                        transform: 'translateX(-50%)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '4px 14px',
                        background: 'var(--paper-warm, #F4EFE6)',
                        border: '1px dashed #4D7C55',
                        borderRadius: 16,
                        color: 'var(--ink-soft)',
                        fontSize: '0.78rem',
                        whiteSpace: 'nowrap',
                        zIndex: 3,
                      }}
                    >
                      <span>🌱</span>
                      <span>开山始祖 · 待繁衍子嗣，世代接棒开枝散叶</span>
                    </div>
                  );
                })()
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: CHRONOLOGICAL SCROLL VIEW (历代列传卷轴模式) */}
      {viewMode === 'scroll' && (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            padding: '14px 12px',
            background: 'var(--paper)',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--rule)',
            maxHeight: 520,
            overflowY: 'auto',
          }}
        >
          {chronologicalMembers.map((member) => {
            const isCurrent = member.id === activeMemberId;
            const isSelected = selectedNode?.id === member.id;
            return (
              <div
                key={member.id}
                onClick={() => handleNodeClick(member)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-xs)',
                  background: isSelected
                    ? 'var(--paper-elevated)'
                    : isCurrent
                      ? 'var(--paper-warm)'
                      : 'var(--paper-elevated)',
                  border: isCurrent
                    ? '2px solid var(--forest)'
                    : isSelected
                      ? '2px solid var(--terracotta)'
                      : '1px solid var(--rule)',
                  cursor: 'pointer',
                }}
              >
                <div
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: '50%',
                    overflow: 'hidden',
                    border: '1px solid var(--rule)',
                    flexShrink: 0,
                  }}
                >
                  <PixelPortrait
                    age={member.deathAge || 30}
                    sex={member.sex}
                    region="eap"
                    q={3}
                    alive={!member.deathYear}
                    seed={member.id}
                    size={42}
                    theme={theme}
                  />
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className="tag tag--honey" style={{ fontSize: '0.72rem' }}>
                      第 {member.generation} 代
                    </span>
                    <strong>{member.name}</strong>
                    <span>{member.countryFlag}</span>
                    {member.isPlayerPlayed && <span className="tag tag--pine">主宗传承</span>}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                    生卒：{member.birthYear} — {member.deathYear || '在世'} ·{' '}
                    {member.deathAge !== undefined ? `享年 ${member.deathAge} 岁` : '现世承业'} · 职业：
                    {member.occupation}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--ink-soft)', marginTop: 3 }}>
                    {member.epitaph}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected Member Biographical Dossier Panel */}
      {selectedNode && (
        <div
          style={{
            padding: '14px 16px',
            borderRadius: 'var(--radius-sm, 10px)',
            background: 'var(--paper-elevated, #FFFDF9)',
            border: '1px solid var(--rule, #E2D9C8)',
            borderLeft: '4px solid var(--forest, #2E5A4C)',
            boxShadow: '0 3px 12px rgba(0,0,0,0.06)',
            animation: 'fadeIn 0.2s ease',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '1.2rem' }}>{selectedNode.countryFlag}</span>
              <strong style={{ fontSize: '1.02rem' }}>{selectedNode.name}</strong>
              <span className="tag tag--honey">第 {selectedNode.generation} 代宗族</span>
              {selectedNode.isPlayerPlayed ? (
                <span className="tag tag--pine">👑 亲掌世系</span>
              ) : (
                <span className="tag tag--ghost">🍃 宗族分枝</span>
              )}
            </div>
            <button
              type="button"
              className="btn btn--ghost btn--xs"
              onClick={() => setSelectedNode(null)}
            >
              关闭 ✕
            </button>
          </div>

          <p
            style={{
              fontSize: '0.86rem',
              color: 'var(--ink-soft)',
              lineHeight: 1.6,
              margin: '6px 0',
            }}
          >
            {selectedNode.epitaph || `在 ${selectedNode.countryName} 度过了波澜壮阔的一生。`}
          </p>

          <div
            style={{
              display: 'flex',
              gap: 14,
              flexWrap: 'wrap',
              fontSize: '0.78rem',
              color: 'var(--muted)',
              marginTop: 8,
              borderTop: '1px dashed var(--rule)',
              paddingTop: 8,
            }}
          >
            <span>生卒：{selectedNode.birthYear} — {selectedNode.deathYear || '在世'}</span>
            <span>终身职业：{selectedNode.occupation}</span>
            <span>最高学识：{selectedNode.highestEdu}</span>
            <span>子嗣香火：{selectedNode.childrenCount} 人</span>
            {selectedNode.finalWealth > 0 && (
              <span>留存家产：${selectedNode.finalWealth.toLocaleString('en-US')}</span>
            )}
            {selectedNode.deathCause && <span>离世因由：{selectedNode.deathCause}</span>}
          </div>
        </div>
      )}
    </div>
  );
};
