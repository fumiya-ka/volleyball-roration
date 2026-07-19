/**
 * ラリー局面のパターン定義（キー・日本語ラベル）
 * - 被スパイク: コース3（レフト/センター/ライト）× 球質2（強打/フェイント）= 6
 * - チャンスボール: 返球先ポジション別（P1〜P6）= 6
 * - 攻撃: トス種類 × コース = 9（オープン左右 / セミ / 平行左右 / クイックA〜D）
 * 各パターンの座標・タイミングは sequenceConstants.json の patterns 以下で管理
 */

export const DEFENSE_PATTERNS = [
  { key: 'left-hard', label: 'レフト強打', shortLabel: '左強' },
  { key: 'left-feint', label: 'レフト フェイント', shortLabel: '左フェ' },
  { key: 'center-hard', label: 'センター強打', shortLabel: '中強' },
  { key: 'center-feint', label: 'センター フェイント', shortLabel: '中フェ' },
  { key: 'right-hard', label: 'ライト強打', shortLabel: '右強' },
  { key: 'right-feint', label: 'ライト フェイント', shortLabel: '右フェ' },
] as const

export type DefensePatternKey = (typeof DEFENSE_PATTERNS)[number]['key']

export const CHANCE_PATTERNS = [
  { key: 'p1', label: 'P1（右後）', shortLabel: 'P1' },
  { key: 'p2', label: 'P2（右前）', shortLabel: 'P2' },
  { key: 'p3', label: 'P3（中前）', shortLabel: 'P3' },
  { key: 'p4', label: 'P4（左前）', shortLabel: 'P4' },
  { key: 'p5', label: 'P5（左後）', shortLabel: 'P5' },
  { key: 'p6', label: 'P6（中後）', shortLabel: 'P6' },
] as const

export type ChancePatternKey = (typeof CHANCE_PATTERNS)[number]['key']

export const ATTACK_PATTERNS = [
  { key: 'open-left', label: 'オープン左', shortLabel: 'オ左' },
  { key: 'open-right', label: 'オープン右', shortLabel: 'オ右' },
  { key: 'semi-center', label: 'セミ', shortLabel: 'セミ' },
  { key: 'parallel-left', label: '平行左', shortLabel: '平左' },
  { key: 'parallel-right', label: '平行右', shortLabel: '平右' },
  { key: 'quick-a', label: 'Aクイック', shortLabel: 'A' },
  { key: 'quick-b', label: 'Bクイック', shortLabel: 'B' },
  { key: 'quick-c', label: 'Cクイック', shortLabel: 'C' },
  { key: 'quick-d', label: 'Dクイック', shortLabel: 'D' },
] as const

export type AttackPatternKey = (typeof ATTACK_PATTERNS)[number]['key']

/** buildSequence に渡すパターン選択 */
export interface PatternSelection {
  defense?: DefensePatternKey
  chance?: ChancePatternKey
  attack?: AttackPatternKey
}
