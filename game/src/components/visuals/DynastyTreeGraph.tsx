import React, { useState } from 'react';
import type { DynastyMemberNode } from '../../types/game';
import { PixelPortrait } from './PixelPortrait';

interface DynastyTreeGraphProps {
  tree: DynastyMemberNode[];
  activeMemberId?: string;
  theme?: 'light' | 'dark';
  onSelectMember?: (node: DynastyMemberNode) => void;
}

export const DynastyTreeGraph: React.FC<DynastyTreeGraphProps> = ({
  tree,
  activeMemberId,
  theme = 'light',
  onSelectMember,
}) => {
  const [selectedNode, setSelectedNode] = useState<DynastyMemberNode | null>(null);

  // Group nodes by generation
  const generationsMap = new Map<number, DynastyMemberNode[]>();
  for (const node of tree) {
    const list = generationsMap.get(node.generation) || [];
    list.push(node);
    generationsMap.set(node.generation, list);
  }

  const sortedGens = Array.from(generationsMap.keys()).sort((a, b) => a - b);

  const handleNodeClick = (node: DynastyMemberNode) => {
    setSelectedNode(node);
    if (onSelectMember) onSelectMember(node);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Genealogy Tree Timeline Canvas */}
      <div
        className="dynasty-tree-container"
        style={{
          position: 'relative',
          padding: '16px 12px',
          background: 'var(--paper, #FAF6EE)',
          borderRadius: 'var(--radius-sm, 10px)',
          border: '1px solid var(--rule, #E2D9C8)',
          overflowX: 'auto',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24, minWidth: 420 }}>
          {sortedGens.map((genNum, genIdx) => {
            const members = generationsMap.get(genNum) || [];
            return (
              <div key={genNum} style={{ position: 'relative' }}>
                {/* Generation Header Pill */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <span
                    className="tag tag--honey"
                    style={{ fontWeight: 800, fontSize: '0.8rem', padding: '3px 10px' }}
                  >
                    第 {genNum} 代 · 血脉长卷
                  </span>
                  <div
                    style={{
                      flex: 1,
                      height: 1,
                      background: 'var(--rule, #E2D9C8)',
                    }}
                  />
                </div>

                {/* Nodes Row */}
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 14,
                    paddingLeft: 10,
                  }}
                >
                  {members.map((member) => {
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
                          borderRadius: 'var(--radius-xs, 8px)',
                          background: isSelected
                            ? 'var(--paper-elevated, #FFFDF9)'
                            : isCurrent
                              ? 'var(--paper-warm, #F4EFE6)'
                              : 'var(--paper-elevated, #FFFDF9)',
                          border: isCurrent
                            ? '2px solid var(--forest, #2E5A4C)'
                            : isSelected
                              ? '2px solid var(--terracotta, #D46A43)'
                              : '1px solid var(--rule, #E2D9C8)',
                          boxShadow: isCurrent || isSelected ? '0 3px 10px rgba(0,0,0,0.06)' : 'none',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                          minWidth: 260,
                        }}
                      >
                        {/* Member Pixel Portrait */}
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: '50%',
                            overflow: 'hidden',
                            border: '1px solid var(--rule)',
                            background: 'var(--paper)',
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
                            size={44}
                            theme={theme}
                          />
                        </div>

                        {/* Member Info */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 6,
                            }}
                          >
                            <strong
                              style={{
                                fontSize: '0.94rem',
                                color: 'var(--ink, #1F1B18)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {member.name}
                            </strong>
                            <span style={{ fontSize: '0.78rem' }}>{member.countryFlag}</span>
                          </div>

                          <div
                            style={{
                              fontSize: '0.76rem',
                              color: 'var(--muted, #666)',
                              marginTop: 2,
                            }}
                          >
                            {member.birthYear} — {member.deathYear || '今'} ·{' '}
                            {member.deathAge !== undefined ? `享年 ${member.deathAge} 岁` : '在世'}
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              marginTop: 4,
                              fontSize: '0.74rem',
                            }}
                          >
                            <span className="tag tag--pine" style={{ padding: '1px 6px' }}>
                              {member.occupation}
                            </span>
                            {member.grainTitle && (
                              <span
                                style={{
                                  color: 'var(--terracotta)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {member.grainTitle}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Downward Trunk Connector to Next Gen */}
                {genIdx < sortedGens.length - 1 && (
                  <div
                    style={{
                      width: 2,
                      height: 16,
                      background: 'var(--terracotta, #D46A43)',
                      margin: '10px 0 0 28px',
                      opacity: 0.6,
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Member Detail Card */}
      {selectedNode && (
        <div
          style={{
            padding: '14px 16px',
            borderRadius: 'var(--radius-sm, 10px)',
            background: 'var(--paper-elevated, #FFFDF9)',
            border: '1px solid var(--rule, #E2D9C8)',
            borderLeft: '4px solid var(--terracotta, #D46A43)',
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: '1.2rem' }}>{selectedNode.countryFlag}</span>
              <strong style={{ fontSize: '1rem' }}>{selectedNode.name}</strong>
              <span className="tag tag--honey">第 {selectedNode.generation} 代先祖</span>
            </div>
            <button
              type="button"
              className="btn btn--ghost btn--xs"
              onClick={() => setSelectedNode(null)}
            >
              关闭 ✕
            </button>
          </div>

          <p style={{ fontSize: '0.86rem', color: 'var(--ink-soft)', lineHeight: 1.6, margin: '6px 0' }}>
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
            <span>子嗣：{selectedNode.childrenCount} 人</span>
            {selectedNode.finalWealth > 0 && <span>留存家业：${selectedNode.finalWealth.toLocaleString('en-US')}</span>}
          </div>
        </div>
      )}
    </div>
  );
};
