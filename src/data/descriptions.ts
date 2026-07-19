/**
 * 全体解説の型定義とヘルパー関数
 * テキストデータは descriptions.json で管理 → DevPanel の解説エディタで編集可能
 */

import rawData from './descriptions.json'
import type { DefensePatternKey, ChancePatternKey, AttackPatternKey } from './patterns'

export type RotationKey = 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6'
export type PhaseKey = 'reception' | 'serve' | 'defense' | 'chance' | 'attack'

export interface RotInfo {
  server: string
  frontRow: string
  backRow: string
  sFront: boolean
  reception: string
  serve: string
  defense: string
  chance: string
  attack: string
}

/** パターン別解説（被スパイク/チャンス/攻撃で共用） */
export interface PatternInfo {
  badge: string
  title: string
  desc: string
}

export interface TelopContent {
  badge: string
  title: string
  desc: string
}

export interface DescriptionsData {
  rotations: Record<RotationKey, RotInfo>
  defensePatterns: Record<DefensePatternKey, PatternInfo>
  chancePatterns: Record<ChancePatternKey, PatternInfo>
  attackPatterns: Record<AttackPatternKey, PatternInfo>
}

/** 現在選択中のパターン（フェーズ別） */
export interface PatternKeys {
  defense: DefensePatternKey
  chance: ChancePatternKey
  attack: AttackPatternKey
}

/** JSON から読み込んだ初期データ */
export const DEFAULT_DESCRIPTIONS: DescriptionsData = rawData as DescriptionsData

/** フェーズ × ローテーション × パターン から全体解説テロップを生成（ストアのデータを使用） */
export function getOverallDescription(
  data: DescriptionsData,
  phase: PhaseKey,
  rotation: RotationKey,
  patterns: PatternKeys,
): TelopContent {
  const info = data.rotations[rotation]
  if (!info) return { badge: '', title: rotation, desc: '' }

  if (phase === 'reception') {
    return {
      badge: '① 相手サーブ時 / レセプション',
      title: `${rotation}: レセプション陣形`,
      desc: info.reception,
    }
  }
  if (phase === 'serve') {
    return {
      badge: '② 自陣サーブ時',
      title: `${rotation}: サーブ陣形 — サーバー: ${info.server}`,
      desc: info.serve,
    }
  }
  if (phase === 'defense') {
    const p = data.defensePatterns[patterns.defense]
    return {
      badge: p.badge,
      title: `${rotation}: ${p.title}`,
      desc: `${info.defense}\n\n${p.desc}`,
    }
  }
  if (phase === 'chance') {
    const p = data.chancePatterns[patterns.chance]
    return {
      badge: p.badge,
      title: `${rotation}: ${p.title}`,
      desc: `${info.chance}\n\n${p.desc}`,
    }
  }
  // attack
  const p = data.attackPatterns[patterns.attack]
  return {
    badge: p.badge,
    title: `${rotation}: ${p.title}`,
    desc: `${info.attack}\n\n${p.desc}`,
  }
}
