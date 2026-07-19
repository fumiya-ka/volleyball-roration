import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { useSceneStore } from '../store/sceneStore'
import { useDescriptionsStore } from '../store/descriptionsStore'
import { PLAYERS } from '../data/rotations'
import { getOverallDescription } from '../data/descriptions'
import { getPlayerDescription } from '../data/playerDescriptions'
import type { RotationKey, PhaseKey } from '../data/descriptions'

export default function Telop() {
  const {
    phase,
    rotation,
    defensePattern,
    chancePattern,
    attackPattern,
    selectedPlayer,
    setSelectedPlayer,
  } = useSceneStore()
  const { overall, players } = useDescriptionsStore()

  // 現在のフェーズで有効なパターンキー（テロップ切替アニメーションに使用）
  const activePattern =
    phase === 'defense' ? defensePattern : phase === 'chance' ? chancePattern : attackPattern

  // 全体解説（ストアのデータを使用 → DevPanelでのリアルタイム編集が反映）
  const overallDesc = useMemo(
    () =>
      getOverallDescription(overall, phase as PhaseKey, rotation as RotationKey, {
        defense: defensePattern,
        chance: chancePattern,
        attack: attackPattern,
      }),
    [overall, phase, rotation, defensePattern, chancePattern, attackPattern],
  )

  // 個人別解説（ストアのデータを使用）
  const playerDesc = useMemo(() => {
    if (!selectedPlayer) return null
    return getPlayerDescription(players, rotation as RotationKey, phase as PhaseKey, selectedPlayer)
  }, [players, selectedPlayer, rotation, phase])

  // 選手カラーを取得
  const playerColor = useMemo(() => {
    if (!selectedPlayer) return '#ff5436'
    return PLAYERS.find((p) => p.id === selectedPlayer)?.color ?? '#ff5436'
  }, [selectedPlayer])

  // アニメーション用キー
  const animKey = selectedPlayer
    ? `player-${selectedPlayer}-${phase}-${rotation}`
    : `overall-${phase}-${rotation}-${activePattern}`

  // 展開状態（解説が切り替わるたびに畳む）
  const [expanded, setExpanded] = useState(false)
  useEffect(() => setExpanded(false), [animKey])

  // 全体解説の段落
  const overallParas = useMemo(() => overallDesc.desc.split('\n\n'), [overallDesc.desc])
  const overallNeedsToggle = overallParas.length > 1 || (overallParas[0]?.length ?? 0) > 90
  const playerNeedsToggle = (playerDesc?.action.length ?? 0) > 90

  const ToggleButton = (
    <button
      onClick={() => setExpanded((v) => !v)}
      className="mt-2 font-mono text-[12px] sm:text-[13px] tracking-wider text-[#ff5436] hover:text-[#ff7a64] transition-colors"
    >
      {expanded ? '閉じる ▴' : '詳しく ▾'}
    </button>
  )

  return (
    <div className="fixed bottom-28 sm:bottom-32 left-1/2 -translate-x-1/2 z-10 w-[min(720px,94vw)]">
      <AnimatePresence mode="wait">
        <motion.div
          key={animKey}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.25 }}
          className={`px-4 py-3 sm:px-7 sm:py-5 backdrop-blur-md transition-colors duration-300 ${
            expanded ? 'bg-[#0a0e1a]/45' : 'bg-[#0a0e1a]/88'
          }`}
          style={{ borderLeft: `4px solid ${selectedPlayer ? playerColor : '#ff5436'}` }}
        >
          {selectedPlayer && playerDesc ? (
            /* ── 個人別解説 ── */
            <>
              {/* ヘッダー行 */}
              <div className="flex items-center justify-between mb-1 sm:mb-1.5">
                <div className="flex items-center gap-2">
                  {/* 選手カラーバッジ */}
                  <span
                    className="font-mono text-[11px] sm:text-[12px] tracking-widest px-2 py-0.5 font-bold"
                    style={{ backgroundColor: playerColor, color: '#0a0e1a' }}
                  >
                    {selectedPlayer}
                  </span>
                  <span className="font-mono text-[12px] sm:text-[13px] tracking-widest text-[#9ca3af]">
                    個人別解説 / {rotation}
                  </span>
                </div>
                {/* 全体解説に戻るボタン */}
                <button
                  onClick={() => setSelectedPlayer(null)}
                  className="font-mono text-[12px] sm:text-[13px] tracking-wider text-[#9ca3af] hover:text-[#e8ebef] transition-colors flex items-center gap-1"
                >
                  ← 全体解説
                </button>
              </div>

              {/* ポジション */}
              <div
                className="font-mono text-[11px] sm:text-[12px] tracking-wider mb-1 sm:mb-1.5"
                style={{ color: playerColor }}
              >
                📍 {playerDesc.position}
              </div>

              {/* タイトル */}
              <h2 className="text-base sm:text-xl font-extrabold text-white mb-1.5 sm:mb-2 leading-snug">
                {selectedPlayer} — {PLAYERS.find((p) => p.id === selectedPlayer)?.label ?? selectedPlayer} の役割
              </h2>

              {/* 解説本文（畳んでいるときは3行で省略） */}
              <p
                className={`text-[14px] sm:text-[16px] leading-relaxed text-[#dde1e7] ${
                  !expanded && playerNeedsToggle ? 'line-clamp-3' : ''
                }`}
              >
                {playerDesc.action}
              </p>
              {playerNeedsToggle && ToggleButton}

              {/* ヒント */}
              {expanded && (
                <p className="mt-2 text-[12px] sm:text-[13px] text-[#9ca3af] font-mono tracking-wider">
                  他の選手をタップして切替 / コート背景タップで全体解説に戻る
                </p>
              )}
            </>
          ) : (
            /* ── 全体解説 ── */
            <>
              <div className="font-mono text-[11px] sm:text-[12px] tracking-widest text-[#ff5436] mb-1 sm:mb-1.5">
                {overallDesc.badge}
              </div>
              <h2 className="text-base sm:text-xl font-extrabold text-white mb-1.5 sm:mb-2 leading-snug">
                {overallDesc.title}
              </h2>
              {(expanded ? overallParas : overallParas.slice(0, 1)).map((para, i) => (
                <p
                  key={i}
                  className={`text-[14px] sm:text-[16px] leading-relaxed text-[#dde1e7] ${
                    i > 0 ? 'mt-1.5 pt-1.5 sm:mt-2 sm:pt-2 border-t border-[#2d3340]' : ''
                  } ${!expanded && overallNeedsToggle ? 'line-clamp-3' : ''}`}
                >
                  {para}
                </p>
              ))}
              {overallNeedsToggle && ToggleButton}

              {/* ヒント */}
              {expanded && (
                <p className="mt-2 text-[12px] sm:text-[13px] text-[#9ca3af] font-mono tracking-wider">
                  選手をタップすると個人別解説を表示
                </p>
              )}
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
