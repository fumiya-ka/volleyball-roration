import { motion } from 'motion/react'
import { useSceneStore } from '../store/sceneStore'
import { DEFENSE_PATTERNS, CHANCE_PATTERNS, ATTACK_PATTERNS } from '../data/patterns'

const PHASES = [
  { key: 'reception', label: '① 相手サーブ', shortLabel: '① 受' },
  { key: 'serve', label: '② 自陣サーブ', shortLabel: '② 出' },
  { key: 'defense', label: '③ 被スパイク', shortLabel: '③ 守' },
  { key: 'chance', label: '④ チャンス', shortLabel: '④ 拾' },
  { key: 'attack', label: '⑤ 攻撃', shortLabel: '⑤ 攻' },
] as const

const ROTATIONS = ['S1', 'S6', 'S5', 'S4', 'S3', 'S2'] as const

export default function PhaseTabs() {
  const {
    phase,
    rotation,
    defensePattern,
    chancePattern,
    attackPattern,
    setPhase,
    setRotation,
    setDefensePattern,
    setChancePattern,
    setAttackPattern,
  } = useSceneStore()

  // 現在のフェーズに応じたパターン選択肢（ラリー局面のみ）
  const patternRow =
    phase === 'defense'
      ? DEFENSE_PATTERNS.map((p) => ({
          ...p,
          active: p.key === defensePattern,
          onClick: () => setDefensePattern(p.key),
        }))
      : phase === 'chance'
        ? CHANCE_PATTERNS.map((p) => ({
            ...p,
            active: p.key === chancePattern,
            onClick: () => setChancePattern(p.key),
          }))
        : phase === 'attack'
          ? ATTACK_PATTERNS.map((p) => ({
              ...p,
              active: p.key === attackPattern,
              onClick: () => setAttackPattern(p.key),
            }))
          : null

  return (
    <>
      {/* フェーズタブ */}
      <div className="fixed top-[72px] sm:top-24 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 sm:gap-2 bg-[#0a0e1a]/85 backdrop-blur-md p-1.5 sm:p-2">
        <span className="hidden sm:block font-mono text-[16.5px] tracking-widest text-[#6b7280] uppercase px-3">
          サーブ
        </span>
        {PHASES.slice(0, 2).map((p) => (
          <button
            key={p.key}
            onClick={() => setPhase(p.key)}
            className={`px-3 py-[9px] sm:px-[18px] sm:py-3 font-mono text-[16.5px] sm:text-[18px] tracking-wider transition-all ${
              phase === p.key
                ? 'bg-[#ff5436] text-[#0a0e1a] font-bold'
                : 'text-[#6b7280] hover:text-[#c9cdd4]'
            }`}
          >
            {/* モバイル: 短縮ラベル / デスクトップ: フルラベル */}
            <span className="sm:hidden">{p.shortLabel}</span>
            <span className="hidden sm:inline">{p.label}</span>
          </button>
        ))}

        <div className="w-px h-[30px] sm:h-9 bg-[#2d3340] mx-1 sm:mx-1.5" />

        <span className="hidden sm:block font-mono text-[16.5px] tracking-widest text-[#6b7280] uppercase px-3">
          ラリー
        </span>
        {PHASES.slice(2).map((p) => (
          <button
            key={p.key}
            onClick={() => setPhase(p.key)}
            className={`px-3 py-[9px] sm:px-[18px] sm:py-3 font-mono text-[16.5px] sm:text-[18px] tracking-wider transition-all ${
              phase === p.key
                ? 'bg-[#ff5436] text-[#0a0e1a] font-bold'
                : 'text-[#6b7280] hover:text-[#c9cdd4]'
            }`}
          >
            <span className="sm:hidden">{p.shortLabel}</span>
            <span className="hidden sm:inline">{p.label}</span>
          </button>
        ))}
      </div>

      {/* ローテーション選択（全フェーズ共通） */}
      <div className="fixed top-[132px] sm:top-[168px] left-1/2 -translate-x-1/2 z-10 flex gap-1 sm:gap-1.5 bg-[#0a0e1a]/85 backdrop-blur-md p-1.5">
        {ROTATIONS.map((r) => (
          <button
            key={r}
            onClick={() => setRotation(r)}
            className={`px-[15px] py-1.5 sm:px-[18px] sm:py-[9px] font-mono text-[16.5px] sm:text-[18px] transition-all ${
              rotation === r
                ? 'bg-[#2d3340] text-[#ff5436] font-bold'
                : 'text-[#6b7280] hover:text-[#c9cdd4]'
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      {/* パターン選択（ラリー局面のみ: 被スパイク6 / チャンス6 / 攻撃9） */}
      <motion.div
        className="fixed top-[192px] sm:top-[228px] left-1/2 -translate-x-1/2 z-10 flex flex-wrap justify-center max-w-[96vw] gap-1 sm:gap-1.5 bg-[#0a0e1a]/85 backdrop-blur-md p-1.5"
        animate={{
          opacity: patternRow ? 1 : 0,
          pointerEvents: patternRow ? 'auto' : 'none',
        }}
        transition={{ duration: 0.2 }}
      >
        {patternRow?.map((p) => (
          <button
            key={p.key}
            onClick={p.onClick}
            className={`px-2.5 py-1.5 sm:px-[14px] sm:py-[9px] font-mono text-[15px] sm:text-[16.5px] transition-all ${
              p.active
                ? 'bg-[#2d3340] text-[#fbbf24] font-bold'
                : 'text-[#6b7280] hover:text-[#c9cdd4]'
            }`}
          >
            {/* モバイル: 短縮 / デスクトップ: フル */}
            <span className="sm:hidden">{p.shortLabel}</span>
            <span className="hidden sm:inline">{p.label}</span>
          </button>
        ))}
      </motion.div>
    </>
  )
}
