import raw from './sequenceConstants.json'
import type { PlayerId } from './rotations'
import type { DefensePatternKey, ChancePatternKey, AttackPatternKey } from './patterns'

export type Vec2 = { x: number; z: number }
export type Vec3 = { x: number; y: number; z: number }

/** 被スパイクパターン別の座標・軌道定数 */
export interface DefensePatternC {
  setOrigin: Vec3
  spikeApproach: Vec3
  blockOuter: Vec2
  blockMiddle: Vec2
  coverLeft: Vec2
  coverRight: Vec2
  digPoint: Vec2
  digY: number
  digArc: number
}

/** 攻撃パターン別のトス・タイミング定数 */
export interface AttackPatternC {
  tossTarget: Vec2
  tossY: number
  tossArc: number
  ballToToss: number
  spikeHit: number
  ballLands: number
}

/** チャンスボールパターン別の返球座標定数 */
export interface ChancePatternC {
  receivePoint: Vec2
  origin: Vec3
}

export interface SequenceConstants {
  posBase: Record<string, Vec2>
  setterPos: Vec2
  frontRowPositions: number[]
  sample: { idleBobY: number }
  reception: {
    fallbackSpiker: Vec2
    tossTargetZ: number
    byRotation: Record<string, Record<PlayerId, Vec2>>
    timing: Record<string, number>
    ball: Record<string, number | Vec2 | Vec3>
    players: Record<string, number>
  }
  specialistPos: {
    sFront: Record<string, Vec2>
    sBack: Record<string, Vec2>
  }
  serve: {
    serverZ: number
    byRotation?: Record<string, Partial<Record<PlayerId, Vec2>>>
    timing: Record<string, number>
    ball: Record<string, number>
    ballTimes: Record<string, number>
    players: Record<string, number>
  }
  defense: {
    base: Record<string, Vec2>
    attackPrep: Record<string, Vec2>
    patterns: Record<DefensePatternKey, DefensePatternC>
    timing: Record<string, number>
    ball: Record<string, number>
    players: Record<string, number>
  }
  attack: {
    base: Record<string, Vec2>
    backRowTossZ: number
    /** 相手からのチャンス返球の出所（攻撃は後衛のレシーブから始まる） */
    chanceOrigin: Vec3
    /** 後衛（中後のMB）が返球をレシーブする地点 */
    receivePoint: Vec2
    patterns: Record<AttackPatternKey, AttackPatternC>
    timing: Record<string, number>
    ball: Record<string, number>
    players: Record<string, number>
  }
  chance: {
    base: Record<string, Vec2>
    attackPrep: Record<string, Vec2>
    /** Sが後衛のローテ(S1/S6/S5)でSがネットへ入った穴を埋める後衛のスライド先 */
    sBackCover: { backMB: Vec2; backOH: Vec2 }
    tossTarget: Vec2
    tossTargetAlt: Vec2
    patterns: Record<ChancePatternKey, ChancePatternC>
    timing: Record<string, number>
    ball: Record<string, number>
    players: Record<string, number>
  }
}

/** アニメーション定数（JSON）。タイミング・座標の調整は sequenceConstants.json を編集 */
export const C = raw as SequenceConstants
