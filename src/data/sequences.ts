import { ROTATIONS, type PlayerId } from './rotations'
import type { Phase } from '../store/sceneStore'
import { C as DEFAULT_C } from './sequenceConstants'
import type { SequenceConstants } from './sequenceConstants'
import type { PatternSelection, ChancePatternKey } from './patterns'

export interface BallKeyframe {
  t: number
  x: number
  y: number
  z: number
  arc?: number
}

export interface PlayerKeyframe {
  t: number
  x: number
  z: number
  jump?: number
}

export interface Sequence {
  duration: number
  ball: BallKeyframe[]
  players: Record<PlayerId, PlayerKeyframe[]>
}

export interface SampledState {
  ball: { x: number; y: number; z: number }
  players: Record<PlayerId, { x: number; y: number; z: number }>
}

type RotKey = keyof typeof ROTATIONS

type RoleSlot = 'frontOH' | 'frontMB' | 'backOH' | 'backMB' | 'S' | 'OP'

function applySpecialistPos(
  target: Record<PlayerId, { x: number; z: number }>,
  slots: Record<RoleSlot, { x: number; z: number }>,
  frontOH: PlayerId | undefined,
  frontMB: PlayerId | undefined,
  backOH: PlayerId | undefined,
  backMB: PlayerId | undefined,
) {
  if (frontOH) target[frontOH] = slots.frontOH
  if (frontMB) target[frontMB] = slots.frontMB
  if (backOH) target[backOH] = slots.backOH
  if (backMB) target[backMB] = slots.backMB
  target.S = slots.S
  target.OP = slots.OP
}

export function phaseToIndex(phase: Phase): number {
  const map: Record<Phase, number> = {
    reception: 0,
    serve: 1,
    defense: 2,
    attack: 3,
    chance: 4,
  }
  return map[phase]
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function easeInOut(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
}

function pkf(frames: PlayerKeyframe[]): PlayerKeyframe[] {
  return frames.map((f) => ({ ...f }))
}

export function sampleSequence(seq: Sequence, t: number, loop = true): SampledState {
  const total = seq.duration
  const tt = loop ? t % total : Math.min(t, total)

  const ballKf = seq.ball
  let ballPos = { x: ballKf[0].x, y: ballKf[0].y, z: ballKf[0].z }
  for (let i = 0; i < ballKf.length - 1; i++) {
    if (tt >= ballKf[i].t && tt <= ballKf[i + 1].t) {
      const span = ballKf[i + 1].t - ballKf[i].t
      const k = span > 0 ? (tt - ballKf[i].t) / span : 0
      const arc = ballKf[i + 1].arc || 0
      ballPos.x = lerp(ballKf[i].x, ballKf[i + 1].x, k)
      ballPos.z = lerp(ballKf[i].z, ballKf[i + 1].z, k)
      if (arc > 0) {
        const baseY = lerp(ballKf[i].y, ballKf[i + 1].y, k)
        ballPos.y = baseY + Math.sin(k * Math.PI) * arc
      } else {
        ballPos.y = lerp(ballKf[i].y, ballKf[i + 1].y, k)
      }
      break
    }
  }
  if (tt >= ballKf[ballKf.length - 1].t) {
    const last = ballKf[ballKf.length - 1]
    ballPos = { x: last.x, y: last.y, z: last.z }
  }

  const idleBob = DEFAULT_C.sample.idleBobY
  const playerStates = {} as Record<PlayerId, { x: number; y: number; z: number }>
  for (const id of Object.keys(seq.players) as PlayerId[]) {
    const kfs = seq.players[id]
    let state = { x: kfs[0].x, y: 0, z: kfs[0].z }
    for (let i = 0; i < kfs.length - 1; i++) {
      if (tt >= kfs[i].t && tt <= kfs[i + 1].t) {
        const span = kfs[i + 1].t - kfs[i].t
        const k = span > 0 ? (tt - kfs[i].t) / span : 0
        const e = easeInOut(k)
        state.x = lerp(kfs[i].x, kfs[i + 1].x, e)
        state.z = lerp(kfs[i].z, kfs[i + 1].z, e)
        const jump = kfs[i + 1].jump || 0
        state.y = jump > 0 ? Math.sin(k * Math.PI) * jump : Math.sin(k * Math.PI) * idleBob
        break
      }
    }
    if (tt >= kfs[kfs.length - 1].t) {
      const last = kfs[kfs.length - 1]
      state = { x: last.x, y: 0, z: last.z }
    }
    playerStates[id] = state
  }

  return { ball: ballPos, players: playerStates }
}

export function buildSequence(
  rotKey: RotKey,
  phase: number,
  C: SequenceConstants = DEFAULT_C,
  patterns: PatternSelection = {},
): Sequence {
  const assignment = ROTATIONS[rotKey]
  const posOf = (id: PlayerId) => assignment[id]
  const isFront = (id: PlayerId) => C.frontRowPositions.includes(posOf(id))

  const getPosBase = (posNum: number) => C.posBase[String(posNum)]

  const base = {} as Record<PlayerId, { x: number; z: number }>
  for (const id of Object.keys(assignment) as PlayerId[]) {
    base[id] = { ...getPosBase(assignment[id]) }
  }

  const SETTER_POS = C.setterPos
  const R = C.reception

  const frontOH = (['OH1', 'OH2'] as PlayerId[]).find((id) => isFront(id))
  const backOH = (['OH1', 'OH2'] as PlayerId[]).find((id) => !isFront(id))
  const frontMB = (['MB1', 'MB2'] as PlayerId[]).find((id) => isFront(id))
  const backMB = (['MB1', 'MB2'] as PlayerId[]).find((id) => !isFront(id))
  const opFront = isFront('OP')
  const sFront = isFront('S')

  const RECEPTION_START = {} as Record<PlayerId, { x: number; z: number }>
  const startByRot = R.byRotation[rotKey]
  for (const id of Object.keys(assignment) as PlayerId[]) {
    RECEPTION_START[id] = { ...startByRot[id] }
  }

  const SPECIALIST_POS = {} as Record<PlayerId, { x: number; z: number }>
  const specSlots = sFront ? C.specialistPos.sFront : C.specialistPos.sBack
  applySpecialistPos(
    SPECIALIST_POS,
    specSlots as Record<RoleSlot, { x: number; z: number }>,
    frontOH,
    frontMB,
    backOH,
    backMB,
  )

  if (phase === 0) {
    const T = R.timing
    const B = R.ball
    const P = R.players
    const serveOrigin = B.serveOrigin as { x: number; y: number; z: number }
    const opponentLand = B.opponentLand as { x: number; y: number; z: number }

    const finalPos = SPECIALIST_POS
    const receiverId = (backOH || (!opFront ? ('OP' as PlayerId) : null) || backMB)!
    const receiverStart = RECEPTION_START[receiverId]

    const leftFrontId = (Object.keys(assignment) as PlayerId[]).find(
      (id) => assignment[id] === 4,
    )
    const spikerId =
      leftFrontId || frontOH || (opFront ? ('OP' as PlayerId) : null) || frontMB
    const spikerStart = spikerId ? RECEPTION_START[spikerId] : R.fallbackSpiker

    const { serveHit, ballToReceiver, ballToSetter, ballSetterHold, ballToToss, spikeHit, ballLands, endTime } = T
    const tossTargetX = spikerStart.x
    const tossTargetZ = R.tossTargetZ

    const ballSeq: BallKeyframe[] = [
      { t: 0.0, ...serveOrigin, arc: 0 },
      { t: serveHit, ...serveOrigin, arc: 0 },
      { t: ballToReceiver, x: receiverStart.x, y: B.receiveY as number, z: receiverStart.z, arc: B.receiveArc as number },
      { t: ballToSetter, x: SETTER_POS.x, y: B.setterY as number, z: SETTER_POS.z, arc: B.setterArc as number },
      { t: ballSetterHold, x: SETTER_POS.x, y: B.setterY as number, z: SETTER_POS.z, arc: 0 },
      { t: ballToToss, x: tossTargetX, y: B.tossY as number, z: tossTargetZ, arc: B.tossArc as number },
      { t: spikeHit, x: tossTargetX, y: B.tossY as number, z: tossTargetZ, arc: 0 },
      { t: ballLands, ...opponentLand, arc: B.opponentLandArc as number },
      { t: endTime, ...opponentLand, arc: 0 },
    ]

    const playerSeqs = {} as Record<PlayerId, PlayerKeyframe[]>
    for (const id of Object.keys(assignment) as PlayerId[]) {
      const startP = RECEPTION_START[id]
      const f = finalPos[id]
      const moveStart = rotKey === 'S1' ? spikeHit : ballLands

      if (id === 'S') {
        playerSeqs[id] = pkf([
          { t: 0.0, x: startP.x, z: startP.z },
          { t: serveHit, x: startP.x, z: startP.z },
          { t: sFront ? P.setterMoveFront : P.setterMoveBack, x: SETTER_POS.x, z: SETTER_POS.z },
          { t: P.setterHold, x: SETTER_POS.x, z: SETTER_POS.z },
          { t: P.setterTossJump, x: SETTER_POS.x, z: SETTER_POS.z, jump: P.setterJump },
          { t: moveStart, x: SETTER_POS.x, z: SETTER_POS.z },
          { t: endTime, x: f.x, z: f.z },
        ])
      } else if (id === spikerId) {
        // 打点(ボールのインパクト)とスパイカーの「手」を揃える:
        //  - ジャンプの頂点を spikeHit に一致させる（弧を spikeHit 中心に対称化）
        //  - 頂点での手の高さ(足元+HAND_OFFSET)＝ボールのインパクト高(tossY) になるジャンプ量にする
        //    （HAND_OFFSET=2.4 は頭=1.7 より上。手を伸ばして打つ表現。tossY はネット天端2.93より上）
        const HAND_OFFSET = 2.4 // 手を伸ばした打点のローカル高さ（足元から／頭より上）
        const spikerJumpLand = 2 * spikeHit - P.spikerApproach // 頂点が spikeHit に来る着地時刻
        const handAlignedJump = (B.tossY as number) - HAND_OFFSET // 頂点で手(打点)がボールに一致
        playerSeqs[id] = pkf([
          { t: 0.0, x: startP.x, z: startP.z },
          { t: serveHit, x: startP.x, z: startP.z },
          { t: P.spikerHold, x: startP.x, z: startP.z },
          { t: P.spikerApproach, x: tossTargetX, z: tossTargetZ + P.spikerApproachZOffset },
          { t: spikerJumpLand, x: tossTargetX, z: tossTargetZ - P.spikerApproachZOffset, jump: handAlignedJump },
          { t: endTime, x: f.x, z: f.z },
        ])
      } else if (id === receiverId) {
        playerSeqs[id] = pkf([
          { t: 0.0, x: startP.x, z: startP.z },
          { t: serveHit, x: startP.x, z: startP.z },
          { t: moveStart, x: startP.x, z: startP.z },
          { t: endTime, x: f.x, z: f.z },
        ])
      } else {
        playerSeqs[id] = pkf([
          { t: 0.0, x: startP.x, z: startP.z },
          { t: serveHit, x: startP.x, z: startP.z },
          { t: moveStart, x: startP.x, z: startP.z },
          { t: endTime, x: f.x, z: f.z },
        ])
      }
    }

    return { duration: endTime, ball: ballSeq, players: playerSeqs }
  }

  if (phase === 1) {
    const S = C.serve
    const T = S.timing
    const B = S.ball
    const BT = S.ballTimes
    const P = S.players

    const serverId = (Object.keys(assignment) as PlayerId[]).find(
      (id) => assignment[id] === 1,
    )!
    const serverPos = { x: getPosBase(1).x, z: S.serverZ }
    // ローテごとのサーブ初期位置（オーバーラップを崩さず移動を最短化するスタッキング）。
    // 未定義のローテは従来どおり posBase から。
    const serveStart = S.byRotation?.[rotKey]
    // 後衛MB（サーバー以外で後衛のMB）はサーブ後も初期位置に停止させる（移動しない）。
    const staticBackMB = (['MB1', 'MB2'] as PlayerId[]).find(
      (id) => id !== serverId && !isFront(id),
    )
    const finalPos = SPECIALIST_POS
    const { serveHit, endTime } = T

    // サーブのボール軌道を単純なサイン弧2本で表現:
    //  手元で保持 → トス(1区間のサイン弧で頂点→打点) → サーブ飛球(1区間のサイン弧でネット越え→着地)
    const ballSeq: BallKeyframe[] = [
      { t: 0.0, x: serverPos.x, y: B.holdY, z: serverPos.z, arc: 0 },
      { t: BT.hold, x: serverPos.x, y: B.holdY, z: serverPos.z, arc: 0 },
      { t: serveHit, x: serverPos.x, y: B.hitY, z: serverPos.z, arc: B.tossArc },
      { t: B.landTime, x: serverPos.x * B.landXFactor, y: B.landY, z: B.landZ, arc: B.flightArc },
      { t: endTime, x: serverPos.x * B.landXFactor, y: B.landY, z: B.landZ, arc: 0 },
    ]

    const playerSeqs = {} as Record<PlayerId, PlayerKeyframe[]>
    for (const id of Object.keys(assignment) as PlayerId[]) {
      const b = serveStart?.[id] ?? base[id]
      const f = finalPos[id]
      if (id === serverId) {
        // サーバーは最初からボール位置(ライン後方)に立ち、手(打点)をボールに合わせて打つ → コートへ。
        // ジャンプの頂点を serveHit に一致させ、頂点での手の高さ＝インパクト高(hitY)にする。
        const HAND_OFFSET = 2.4
        const serverJumpLand = 2 * serveHit - P.serverToss // 頂点が serveHit に来る着地時刻
        const handAlignedJump = B.hitY - HAND_OFFSET // 頂点で手がインパクト高(hitY)に一致
        // サーバーが後衛MB(S3/S6)の場合は、打った後の位置取りを他ローテの後衛MBと同じく深く(z7.8)
        const serverIsMB = id === 'MB1' || id === 'MB2'
        const serverDest = serverIsMB ? { x: 0, z: 7.8 } : f
        playerSeqs[id] = pkf([
          { t: 0.0, x: serverPos.x, z: serverPos.z },
          { t: P.serverToss, x: serverPos.x, z: serverPos.z },
          { t: serverJumpLand, x: serverPos.x, z: serverPos.z, jump: handAlignedJump },
          { t: endTime, x: serverDest.x, z: serverDest.z },
        ])
      } else if (id === staticBackMB) {
        // 後衛MBはサーブ後も初期位置（深い守備位置）に停止
        playerSeqs[id] = pkf([
          { t: 0.0, x: b.x, z: b.z },
          { t: endTime, x: b.x, z: b.z },
        ])
      } else {
        playerSeqs[id] = pkf([
          { t: 0.0, x: b.x, z: b.z },
          { t: serveHit, x: b.x, z: b.z },
          { t: endTime, x: f.x, z: f.z },
        ])
      }
    }

    return { duration: endTime, ball: ballSeq, players: playerSeqs }
  }

  if (phase === 2) {
    const D = C.defense
    const T = D.timing
    const B = D.ball
    const P = D.players
    const patKey = patterns.defense ?? 'right-hard'
    const pat = D.patterns[patKey]
    // コース＝相手アタッカーの位置（自陣から見て左/中央/右）、球質＝強打/フェイント
    const course: 'left' | 'center' | 'right' = patKey.startsWith('left')
      ? 'left'
      : patKey.startsWith('center')
        ? 'center'
        : 'right'

    // 被スパイク時はローテ番号ではなく「役割」で位置取りする。
    // すでにボールは相手に渡っており、各選手は守備の定位置にスイッチ済みのため。
    // OH=左, MB=中央, S/OP=右（前衛/後衛はそのローテの前後に従う）。
    const frontOHId: PlayerId = isFront('OH1') ? 'OH1' : 'OH2'
    const backOHId: PlayerId = frontOHId === 'OH1' ? 'OH2' : 'OH1'
    const frontMBId: PlayerId = isFront('MB1') ? 'MB1' : 'MB2'
    const backMBId: PlayerId = frontMBId === 'MB1' ? 'MB2' : 'MB1'
    const frontRightId: PlayerId = isFront('S') ? 'S' : 'OP' // 前衛側の S/OP
    const backRightId: PlayerId = frontRightId === 'S' ? 'OP' : 'S' // 後衛側の S/OP

    const db = D.base
    const roleBase: Record<PlayerId, { x: number; z: number }> = {
      [frontOHId]: db.frontOH,
      [frontMBId]: db.frontMB,
      [frontRightId]: db.frontRight,
      [backOHId]: db.backOH,
      [backMBId]: db.backMB,
      [backRightId]: db.backRight,
    } as Record<PlayerId, { x: number; z: number }>

    // ブロック担当（コース別）: ライト=前衛右+MB / レフト=前衛左+MB / センター=MB単独
    const outerBlockerId: PlayerId | null =
      course === 'right' ? frontRightId : course === 'left' ? frontOHId : null
    const middleBlockerId = frontMBId

    const digPoint = pat.digPoint
    // ディグ担当: 強打=クロス側の後衛（コース別に固定）。
    // フェイント=ブロックに入らない前衛のうち、カバー位置が落下地点（digPoint）に
    // 最も近い選手が前へ走り込んで処理する。
    const isFeint = patKey.endsWith('feint')
    const coverPosOf = (id: PlayerId) => (id === frontOHId ? pat.coverLeft : pat.coverRight)
    const coverIds = [frontOHId, frontRightId].filter((id) => id !== outerBlockerId)
    const coverDistSq = (id: PlayerId) => {
      const c = coverPosOf(id)
      return (c.x - digPoint.x) ** 2 + (c.z - digPoint.z) ** 2
    }
    const digReceiverId: PlayerId = isFeint
      ? coverIds.reduce((best, id) => (coverDistSq(id) < coverDistSq(best) ? id : best))
      : course === 'right'
        ? backOHId
        : course === 'left'
          ? backRightId
          : backMBId
    // Sがディグする場合はディグに専念し、2本目（トス）はOPが代行する
    const setterDigs = digReceiverId === 'S'

    const { end: endTime } = T

    // ボールは止めず連続的に動かす（保持＝反則のため）。
    // 各区間は単純なサインカーブ:
    //  相手セット↑ → スパイク（強打=低く速い / フェイント=山なりで手前に落ちる） → ディグ↑ → セッター
    const ballSeq: BallKeyframe[] = [
      { t: 0.0, ...pat.setOrigin, arc: 0 },
      { t: T.spikeHit, ...pat.spikeApproach, arc: B.setArc },
      { t: T.ballDig, x: digPoint.x, y: pat.digY, z: digPoint.z, arc: pat.digArc },
      { t: T.ballToSetter, x: SETTER_POS.x, y: B.setterY, z: SETTER_POS.z, arc: B.setterArc },
      { t: endTime, x: SETTER_POS.x, y: B.setterY, z: SETTER_POS.z, arc: 0 },
    ]

    // 前衛のトランジション先: S（Sがディグする場合は2本目を上げるOP）はセッター定位置、
    // それ以外はアタックライン際の攻撃準備位置
    const prepOf = (id: PlayerId): { x: number; z: number } => {
      if (id === 'S' || (setterDigs && id === 'OP')) return SETTER_POS
      if (id === frontOHId) return D.attackPrep.frontOH
      if (id === frontMBId) return D.attackPrep.frontMB
      return D.attackPrep.frontRight
    }

    const playerSeqs = {} as Record<PlayerId, PlayerKeyframe[]>
    for (const id of Object.keys(assignment) as PlayerId[]) {
      const rb = roleBase[id]
      if (id === outerBlockerId || id === middleBlockerId) {
        // ブロッカー: 定位置→ブロック位置→ジャンプ→着地と同時にアタックライン際へ後退
        // （Sがブロックした場合の後退先はセッター定位置 = prepOf が解決）
        const bp = id === middleBlockerId ? pat.blockMiddle : pat.blockOuter
        const moveT = id === middleBlockerId ? P.blocker2Move : P.blocker1Move
        const prep = prepOf(id)
        playerSeqs[id] = pkf([
          { t: 0.0, x: rb.x, z: rb.z },
          { t: moveT, x: bp.x, z: bp.z },
          { t: P.blockTakeoff, x: bp.x, z: bp.z },
          { t: P.blockJumpLand, x: bp.x, z: bp.z, jump: P.blockJump },
          { t: T.digHold, x: prep.x, z: prep.z },
          { t: endTime, x: prep.x, z: prep.z },
        ])
      } else if (id === digReceiverId && isFeint) {
        // フェイント処理: カバー位置へ出た前衛が落下点へ走り込んでディグ。
        // Sの場合はディグに専念してその場に残る（2本目はOPが代行）。他は攻撃準備へ
        const cover = coverPosOf(id)
        const after = id === 'S' ? digPoint : prepOf(id)
        playerSeqs[id] = pkf([
          { t: 0.0, x: rb.x, z: rb.z },
          { t: P.offBlockMove, x: cover.x, z: cover.z },
          { t: P.digMove, x: cover.x, z: cover.z },
          { t: P.digContact, x: digPoint.x, z: digPoint.z },
          { t: T.digHold, x: digPoint.x, z: digPoint.z, jump: P.digJump },
          { t: T.attackReady, x: after.x, z: after.z },
          { t: endTime, x: after.x, z: after.z },
        ])
      } else if (id === frontOHId || id === frontRightId) {
        // 非ブロックの前衛: ネットから離れてコート内をカバー → digHold 後に攻撃準備へ。
        // Sは自分がレシーブしないと分かった時点（相手スパイクヒット直後）で
        // レシーブより前にセッター定位置へ向かい、トスに備える
        const cover = id === frontOHId ? pat.coverLeft : pat.coverRight
        const prep = prepOf(id)
        const leaveT = id === 'S' ? T.spikeHit : T.digHold
        playerSeqs[id] = pkf([
          { t: 0.0, x: rb.x, z: rb.z },
          { t: P.offBlockMove, x: cover.x, z: cover.z },
          { t: leaveT, x: cover.x, z: cover.z },
          { t: T.attackReady, x: prep.x, z: prep.z },
          { t: endTime, x: prep.x, z: prep.z },
        ])
      } else if (id === digReceiverId) {
        // 強打のディグ担当: 後衛が待機位置から深いディグポイントへ
        playerSeqs[id] = pkf([
          { t: 0.0, x: rb.x, z: rb.z },
          { t: P.digMove, x: rb.x, z: rb.z },
          { t: P.digContact, x: digPoint.x, z: digPoint.z },
          { t: T.digHold, x: digPoint.x, z: digPoint.z, jump: P.digJump },
          { t: endTime, x: digPoint.x, z: digPoint.z },
        ])
      } else if (id === backRightId && (id === 'S' || (setterDigs && id === 'OP'))) {
        // 後衛のS（またはSがディグする場合に2本目を上げる後衛OP）は右後ろで守り、
        // ネットへ走り込んで速攻に備える。Sは自分がレシーブしないと分かった時点
        // （相手スパイクヒット直後）でレシーブより前に走り出す。
        // OP代行はレシーブ（Sのディグ）と同時に動き出す
        const goT = id === 'S' ? T.spikeHit : T.ballDig
        playerSeqs[id] = pkf([
          { t: 0.0, x: rb.x, z: rb.z },
          { t: goT, x: rb.x, z: rb.z },
          { t: T.attackReady, x: SETTER_POS.x, z: SETTER_POS.z },
          { t: endTime, x: SETTER_POS.x, z: SETTER_POS.z },
        ])
      } else {
        // 残りの後衛は役割ベースの定位置で待機
        playerSeqs[id] = pkf([
          { t: 0.0, x: rb.x, z: rb.z },
          { t: endTime, x: rb.x, z: rb.z },
        ])
      }
    }

    return { duration: endTime, ball: ballSeq, players: playerSeqs }
  }

  if (phase === 4) {
    // チャンスボール: 相手からの緩い返球を拾い、そのまま攻撃へ連結する
    const CH = C.chance
    const T = CH.timing
    const B = CH.ball
    const P = CH.players
    const patKey: ChancePatternKey = patterns.chance ?? 'p6'
    const pat = CH.patterns[patKey]

    // チャンスボール時も「役割」で位置取り（ラリー中の定位置）
    const frontOHId: PlayerId = isFront('OH1') ? 'OH1' : 'OH2'
    const backOHId: PlayerId = frontOHId === 'OH1' ? 'OH2' : 'OH1'
    const frontMBId: PlayerId = isFront('MB1') ? 'MB1' : 'MB2'
    const backMBId: PlayerId = frontMBId === 'MB1' ? 'MB2' : 'MB1'
    const frontRightId: PlayerId = isFront('S') ? 'S' : 'OP'
    const backRightId: PlayerId = frontRightId === 'S' ? 'OP' : 'S'

    const cb = CH.base
    const roleBase: Record<PlayerId, { x: number; z: number }> = {
      [frontOHId]: cb.frontOH,
      [frontMBId]: cb.frontMB,
      [frontRightId]: cb.frontRight,
      [backOHId]: cb.backOH,
      [backMBId]: cb.backMB,
      [backRightId]: cb.backRight,
    } as Record<PlayerId, { x: number; z: number }>

    // 返球先ゾーンを守る役割の選手がレシーブ（P1=右後 ... P6=中後）。
    // ゾーン担当がセッターの場合は隣の選手が代行（Sは2本目=トスに専念するため）。
    const zoneReceiver: Record<ChancePatternKey, PlayerId> = {
      p1: backRightId,
      p2: frontRightId,
      p3: frontMBId,
      p4: frontOHId,
      p5: backOHId,
      p6: backMBId,
    }
    let receiverId = zoneReceiver[patKey]
    if (receiverId === 'S') receiverId = patKey === 'p1' ? backMBId : frontMBId

    // 受球後は攻撃へ連結: 基本はレフトオープン（前衛OH）。
    // 前衛OH自身がレシーブするパターン(P4)は前衛MBのセミへ切り替える。
    let spikerId: PlayerId = frontOHId
    let tossTarget = CH.tossTarget
    if (receiverId === frontOHId) {
      spikerId = frontMBId
      tossTarget = CH.tossTargetAlt
    }

    const receivePoint = pat.receivePoint
    const { incoming, ballToSetter, setterHold, ballToToss, spikeHit, ballLands, endTime } = T

    // 相手からの緩い返球（山なり）→ レシーブ → セッター → トス → スパイク → 相手コートへ
    const ballSeq: BallKeyframe[] = [
      { t: 0.0, ...pat.origin, arc: 0 },
      { t: incoming, x: receivePoint.x, y: B.receiveY, z: receivePoint.z, arc: B.incomingArc },
      { t: ballToSetter, x: SETTER_POS.x, y: B.setterY, z: SETTER_POS.z, arc: B.setterArc },
      { t: setterHold, x: SETTER_POS.x, y: B.setterY, z: SETTER_POS.z, arc: 0 },
      { t: ballToToss, x: tossTarget.x, y: B.tossY, z: tossTarget.z, arc: B.tossArc },
      { t: spikeHit, x: tossTarget.x, y: B.tossY, z: tossTarget.z, arc: 0 },
      { t: ballLands, x: tossTarget.x * B.landXFactor, y: B.landY, z: B.landZ, arc: B.landArc },
      { t: endTime, x: tossTarget.x * B.landXFactor, y: B.landY, z: B.landZ, arc: 0 },
    ]

    const playerSeqs = {} as Record<PlayerId, PlayerKeyframe[]>
    for (const id of Object.keys(assignment) as PlayerId[]) {
      const rb = roleBase[id]
      if (id === 'S') {
        // セッターは返球と同時に動き出し、パスが届く前にネット際の定位置へ入る → トス
        playerSeqs[id] = pkf([
          { t: 0.0, x: rb.x, z: rb.z },
          { t: P.setterMove, x: rb.x, z: rb.z },
          { t: Math.max(P.setterMove + 0.2, ballToSetter - P.setterArriveLead), x: SETTER_POS.x, z: SETTER_POS.z },
          { t: ballToToss - P.setterTossWindup, x: SETTER_POS.x, z: SETTER_POS.z },
          { t: ballToToss, x: SETTER_POS.x, z: SETTER_POS.z, jump: P.setterJump },
          { t: endTime, x: SETTER_POS.x, z: SETTER_POS.z },
        ])
      } else if (id === receiverId) {
        // レシーバー: 自ゾーンへ落ちる返球の下に入り、オーバーハンドでセッターへ繋ぐ
        playerSeqs[id] = pkf([
          { t: 0.0, x: rb.x, z: rb.z },
          { t: P.receiverMoveStart, x: rb.x, z: rb.z },
          { t: incoming, x: receivePoint.x, z: receivePoint.z },
          { t: incoming + 0.25, x: receivePoint.x, z: receivePoint.z, jump: P.receiverJump },
          { t: ballToToss, x: receivePoint.x, z: receivePoint.z },
          { t: endTime, x: rb.x, z: rb.z },
        ])
      } else if (id === spikerId) {
        // スパイカー: 返球と同時にアタックラインまで下がって助走スペースを確保 →
        // 繋ぎの間に助走 → 打点（手）とボールを同期
        const HAND_OFFSET = 2.4 // 手を伸ばした打点のローカル高さ（足元から／頭より上）
        const prep = id === frontMBId ? CH.attackPrep.frontMB : CH.attackPrep.frontOH
        const approachDone = Math.max(setterHold, spikeHit - P.approachLead)
        const ready = Math.max(incoming + 0.05, approachDone - P.readyLead)
        const jumpLand = 2 * spikeHit - approachDone // 頂点が spikeHit に来る着地時刻
        const handAlignedJump = B.tossY - HAND_OFFSET // 頂点で手がボールに一致
        playerSeqs[id] = pkf([
          { t: 0.0, x: rb.x, z: rb.z },
          { t: P.receiverMoveStart, x: rb.x, z: rb.z },
          { t: incoming, x: prep.x, z: prep.z },
          { t: ready, x: prep.x, z: prep.z },
          { t: approachDone, x: tossTarget.x, z: tossTarget.z + P.spikerApproachZOffset },
          { t: jumpLand, x: tossTarget.x, z: tossTarget.z - P.spikerApproachZOffset, jump: handAlignedJump },
          { t: Math.max(ballLands, jumpLand + 0.05), x: tossTarget.x, z: tossTarget.z },
          { t: endTime, x: rb.x, z: rb.z },
        ])
      } else if (id === frontOHId || id === frontMBId || id === frontRightId) {
        // 残りの前衛も返球と同時にアタックラインまで下がり、助走スペースを確保する
        const prep =
          id === frontOHId
            ? CH.attackPrep.frontOH
            : id === frontMBId
              ? CH.attackPrep.frontMB
              : CH.attackPrep.frontRight
        playerSeqs[id] = pkf([
          { t: 0.0, x: rb.x, z: rb.z },
          { t: P.receiverMoveStart, x: rb.x, z: rb.z },
          { t: incoming, x: prep.x, z: prep.z },
          { t: ballLands, x: prep.x, z: prep.z },
          { t: endTime, x: rb.x, z: rb.z },
        ])
      } else {
        // 後衛は役割ベースの定位置でカバー。
        // Sが後衛のローテ(S1/S6/S5)では、Sがネットへ入って空いた右後ろのゾーンを
        // 後衛MBが右へスライドして埋め、後衛OHは元のMB位置の左側までスライドする。
        // 両者ともSと同時に動き出し、レシーブまでに移動を完了する
        const slide =
          !sFront && id === backMBId
            ? CH.sBackCover.backMB
            : !sFront && id === backOHId
              ? CH.sBackCover.backOH
              : null
        if (slide) {
          playerSeqs[id] = pkf([
            { t: 0.0, x: rb.x, z: rb.z },
            { t: P.setterMove, x: rb.x, z: rb.z },
            { t: incoming, x: slide.x, z: slide.z },
            { t: endTime, x: slide.x, z: slide.z },
          ])
        } else {
          playerSeqs[id] = pkf([
            { t: 0.0, x: rb.x, z: rb.z },
            { t: endTime, x: rb.x, z: rb.z },
          ])
        }
      }
    }

    return { duration: endTime, ball: ballSeq, players: playerSeqs }
  }

  // phase === 3: 攻撃（パターン: オープン左右 / セミ / 平行左右 / クイックA〜D）
  const A = C.attack
  const T = A.timing
  const B = A.ball
  const ap = A.players
  const patKey = patterns.attack ?? 'open-left'
  const pat = A.patterns[patKey]

  const setterJump = ap.setterJump as number
  const spikerApproachZOffset = ap.spikerApproachZOffset as number
  const approachLead = ap.approachLead as number
  const readyLead = ap.readyLead as number
  const quickJumpLead = ap.quickJumpLead as number

  // 攻撃時もローテ番号ではなく「役割」で位置取り（OH=左 / MB=中央 / S・OP=右、前衛後衛はそのローテの前後）
  const frontOHId: PlayerId = isFront('OH1') ? 'OH1' : 'OH2'
  const backOHId: PlayerId = frontOHId === 'OH1' ? 'OH2' : 'OH1'
  const frontMBId: PlayerId = isFront('MB1') ? 'MB1' : 'MB2'
  const backMBId: PlayerId = frontMBId === 'MB1' ? 'MB2' : 'MB1'
  const frontRightId: PlayerId = isFront('S') ? 'S' : 'OP' // 前衛側の S/OP
  const backRightId: PlayerId = frontRightId === 'S' ? 'OP' : 'S' // 後衛側の S/OP

  const ab = A.base
  const roleBase: Record<PlayerId, { x: number; z: number }> = {
    [frontOHId]: ab.frontOH,
    [frontMBId]: ab.frontMB,
    [frontRightId]: ab.frontRight,
    [backOHId]: ab.backOH,
    [backMBId]: ab.backMB,
    [backRightId]: ab.backRight,
  } as Record<PlayerId, { x: number; z: number }>

  // 主打者の決定: 左系=前衛OH / 右系=OP（Sが前衛のローテは後衛OPのバックアタック） / 中央系=前衛MB
  const isLeftPattern = patKey === 'open-left' || patKey === 'parallel-left'
  const isRightPattern = patKey === 'open-right' || patKey === 'parallel-right'
  const spikerId: PlayerId = isLeftPattern ? frontOHId : isRightPattern ? 'OP' : frontMBId
  const spikerIsBackRow = isRightPattern && !isFront('OP')

  // トス目標（バックアタック時はアタックライン寄りへ深くする）
  const tossTargetX = pat.tossTarget.x
  const tossTargetZ = spikerIsBackRow ? A.backRowTossZ : pat.tossTarget.z

  const { receive, incoming, ballHold, endTime } = T
  const { ballToToss, spikeHit, ballLands } = pat

  // 相手からのチャンスボールを後衛（中後のMB）がレシーブするところからシーケンス開始:
  //  相手コート→山なりの返球→後衛MBがレシーブ→Sへパス→トス→スパイク→相手コートへ
  // （中後のMBはどの攻撃パターンでも主打者にならないため、レシーブ役が被らない）
  const receiverId = backMBId
  const RP = A.receivePoint
  const ballSeq: BallKeyframe[] = [
    { t: 0.0, ...A.chanceOrigin, arc: 0 },
    { t: receive, x: RP.x, y: B.receiveY, z: RP.z, arc: B.incomingArc },
    { t: incoming, x: SETTER_POS.x, y: B.setterY, z: SETTER_POS.z, arc: B.setterArc },
    { t: ballHold, x: SETTER_POS.x, y: B.setterY, z: SETTER_POS.z, arc: 0 },
    { t: ballToToss, x: tossTargetX, y: pat.tossY, z: tossTargetZ, arc: pat.tossArc },
    { t: spikeHit, x: tossTargetX, y: pat.tossY, z: tossTargetZ, arc: 0 },
    { t: ballLands, x: tossTargetX * B.landXFactor, y: B.landY, z: B.landZ, arc: B.landArc },
    { t: endTime, x: tossTargetX * B.landXFactor, y: B.landY, z: B.landZ, arc: 0 },
  ]

  // スパイカーの打点(ボール)と手を揃える（頂点=spikeHit、手=tossY、ネット上）
  const HAND_OFFSET = 2.4 // 手を伸ばした打点のローカル高さ（足元から／頭より上）
  // セミ・平行は「トスが上がってから助走を開始する」攻撃:
  // Sがボールを上げる瞬間（ballHold=トス軌道の開始）と同時に走り出す。
  // 平行の助走時間はセミと同じ長さに揃える（低く速いトスでも助走が窮屈にならないように）。
  // クイックは「トスを待たずに飛ぶ」攻撃: Sがトスを上げる quickJumpLead 秒前に
  // 助走を完了して即踏み切り、空中でトスを迎えて目の前に来た瞬間に打つ
  //（ジャンプ頂点=spikeHit は従来どおり。踏切が早いぶん滞空は自然な長さになる）
  const isParallel = patKey === 'parallel-left' || patKey === 'parallel-right'
  const isQuick = patKey.startsWith('quick')
  const tossSyncStart = patKey === 'semi-center' || isParallel
  const semiApproachDone = Math.max(ballHold, A.patterns['semi-center'].spikeHit - approachLead)
  const approachDone = isQuick
    ? ballHold - quickJumpLead
    : isParallel
      ? semiApproachDone
      : Math.max(ballHold, spikeHit - approachLead)
  const spikerReady = tossSyncStart ? ballHold : Math.max(0.15, approachDone - readyLead)
  const spikerJumpLand = 2 * spikeHit - approachDone // 頂点が spikeHit に来る着地時刻
  const handAlignedJump = pat.tossY - HAND_OFFSET // 頂点で手がボールに一致

  const playerSeqs = {} as Record<PlayerId, PlayerKeyframe[]>
  for (const id of Object.keys(assignment) as PlayerId[]) {
    const rb = roleBase[id]

    if (id === 'S') {
      // セッターは定位置でレシーブからのパスを受けてトス（接触の瞬間に小さくジャンプ）。トス後も動かない
      playerSeqs[id] = pkf([
        { t: 0.0, x: SETTER_POS.x, z: SETTER_POS.z },
        { t: incoming, x: SETTER_POS.x, z: SETTER_POS.z },
        { t: ballHold, x: SETTER_POS.x, z: SETTER_POS.z, jump: setterJump },
        { t: endTime, x: SETTER_POS.x, z: SETTER_POS.z },
      ])
    } else if (id === receiverId) {
      // レシーバー（中後のMB）: 返球の落下点に入り、オーバーハンドでSへ繋いだら定位置へ戻る
      playerSeqs[id] = pkf([
        { t: 0.0, x: rb.x, z: rb.z },
        { t: ap.receiverMoveStart, x: rb.x, z: rb.z },
        { t: receive, x: RP.x, z: RP.z },
        { t: receive + 0.25, x: RP.x, z: RP.z, jump: ap.receiverJump },
        { t: ballToToss, x: RP.x, z: RP.z },
        { t: endTime, x: rb.x, z: rb.z },
      ])
    } else if (id === spikerId) {
      // 主打者（後衛OPのバックアタックもここ: rb が後衛定位置になる）
      playerSeqs[id] = pkf([
        { t: 0.0, x: rb.x, z: rb.z },
        { t: spikerReady, x: rb.x, z: rb.z },
        { t: approachDone, x: tossTargetX, z: tossTargetZ + spikerApproachZOffset },
        { t: spikerJumpLand, x: tossTargetX, z: tossTargetZ - spikerApproachZOffset, jump: handAlignedJump },
        { t: Math.max(ballLands, spikerJumpLand + 0.05), x: tossTargetX, z: tossTargetZ },
        { t: endTime, x: rb.x, z: rb.z },
      ])
    } else {
      // 本命スパイカー以外は動かさない（役割ベースの定位置で待機）
      playerSeqs[id] = pkf([
        { t: 0.0, x: rb.x, z: rb.z },
        { t: endTime, x: rb.x, z: rb.z },
      ])
    }
  }

  return { duration: endTime, ball: ballSeq, players: playerSeqs }
}
