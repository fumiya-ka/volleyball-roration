/**
 * DevPanel — ビジュアル調整ツール（dev環境のみ表示）
 * トグル: ` キー または 右下の [DEV] ボタン
 * 定数を即時変更 → アニメーションがリアルタイムで更新
 * Download JSON でファイル保存補助
 */

import { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useConstantsStore, getByPath } from '../store/constantsStore'
import { useSceneStore } from '../store/sceneStore'
import { PLAYERS, ROTATIONS, type PlayerId } from '../data/rotations'
import { DEFENSE_PATTERNS, CHANCE_PATTERNS, ATTACK_PATTERNS } from '../data/patterns'
import DescriptionsEditor from './DescriptionsEditor'
import type { SequenceConstants } from '../data/sequenceConstants'

// ────────────────────────────────────────────────────────────
// フィールド定義
// ────────────────────────────────────────────────────────────

interface FieldDef {
  path: string
  label: string
  min: number
  max: number
  step: number
  tip: string   // 必須: ツールチップ説明文
}

interface GroupDef {
  key: string
  label: string
  fields: FieldDef[]
}

const num = (
  path: string,
  label: string,
  min: number,
  max: number,
  tip: string,
  step = 0.05,
): FieldDef => ({ path, label, min, max, step, tip })

const vec2 = (
  base: string,
  label: string,
  min: number,
  max: number,
  tipX: string,
  tipZ: string,
  step = 0.05,
): FieldDef[] => [
  { path: `${base}.x`, label: `${label} X`, min, max, step, tip: tipX },
  { path: `${base}.z`, label: `${label} Z`, min: -12, max: 12, step, tip: tipZ },
]

// 座標系の共通説明
const COORD_TIP = 'X: 正=右・負=左。Z: 小=ネット寄り・大=エンドライン寄り。'

const GROUPS: GroupDef[] = [
  {
    key: 'general',
    label: '⚙️ 共通',
    fields: [
      ...vec2(
        'setterPos',
        'セッター定位置',
        -5, 5,
        'セッターがトスする定位置のX座標。正=右、負=左。通常は右寄り（正値）。',
        'セッター定位置のZ座標。小さいほどネット寄り。通常は1.0前後。',
      ),
      num('sample.idleBobY', 'アイドル揺れ幅', 0, 0.5,
        '選手が静止しているときに上下に揺れる幅（Y軸）。0で揺れなし。大きくするとよりリアルな待機モーションになる。', 0.01),
    ],
  },
  {
    key: 'posBase',
    label: '📐 ローテーション基本ポジション',
    fields: [
      ...vec2('posBase.1', 'Pos1（右後）', -6, 6,
        'ポジション1（右後衛）の基本X座標。正=右、負=左。通常は右側（+3）。',
        'ポジション1（右後衛）の基本Z座標。小=ネット寄り、大=エンドライン寄り。通常は後衛（7.0）。' + COORD_TIP),
      ...vec2('posBase.2', 'Pos2（右前）', -6, 6,
        'ポジション2（右前衛）の基本X座標。通常は右側（+3）。',
        'ポジション2（右前衛）の基本Z座標。通常は前衛（1.8）。' + COORD_TIP),
      ...vec2('posBase.3', 'Pos3（中前）', -6, 6,
        'ポジション3（中前衛）の基本X座標。通常は中央（0）。',
        'ポジション3（中前衛）の基本Z座標。通常は前衛（1.8）。' + COORD_TIP),
      ...vec2('posBase.4', 'Pos4（左前）', -6, 6,
        'ポジション4（左前衛）の基本X座標。通常は左側（-3）。',
        'ポジション4（左前衛）の基本Z座標。通常は前衛（1.8）。' + COORD_TIP),
      ...vec2('posBase.5', 'Pos5（左後）', -6, 6,
        'ポジション5（左後衛）の基本X座標。通常は左側（-3）。',
        'ポジション5（左後衛）の基本Z座標。通常は後衛（7.0）。' + COORD_TIP),
      ...vec2('posBase.6', 'Pos6（中後）', -6, 6,
        'ポジション6（中後衛）の基本X座標。通常は中央（0）。',
        'ポジション6（中後衛）の基本Z座標。通常は後衛（7.0）。' + COORD_TIP),
    ],
  },
  {
    key: 'reception-timing',
    label: '① レセプション / タイミング（秒）',
    fields: [
      num('reception.timing.serveHit', 'サーブヒット', 0, 3,
        '相手がサーブを打つ時刻（秒）。これ以前は全選手が静止してローテーション確認ポーズを取る。'),
      num('reception.timing.ballToReceiver', 'ボール→レシーバー到達', 0, 5,
        'サーブされたボールがレシーバーの元に届く時刻。大きくするとボールの滞空時間が長くなる。'),
      num('reception.timing.ballToSetter', 'ボール→セッター到達', 0, 6,
        'レシーブされたボールがセッターに届く時刻。ballToReceiverより大きくする必要がある。'),
      num('reception.timing.ballSetterHold', 'セッターホールド終了', 0, 6,
        'セッターがボールを保持している状態の終了時刻。この区間でセッターは次のトスを選択するモーションになる。'),
      num('reception.timing.ballToToss', 'トス上がりきる時刻', 0, 7,
        'セッターのトスがスパイカーの元に届く時刻。ballSetterHoldより大きくする必要がある。'),
      num('reception.timing.spikeHit', 'スパイクヒット', 0, 8,
        'スパイカーがボールを打つ時刻。ballToTossより大きくする必要がある。'),
      num('reception.timing.ballLands', 'ボール着地', 0, 9,
        'スパイクが相手コートに着地する時刻。spikeHitより大きくする必要がある。'),
      num('reception.timing.endTime', 'シーケンス終了', 1, 12,
        'アニメーション1サイクルの総時間（秒）。この時刻になるとループ先頭に戻る。長くするとゆっくり繰り返す。'),
    ],
  },
  {
    key: 'reception-ball',
    label: '① レセプション / ボール軌道',
    fields: [
      num('reception.ball.receiveY', 'レシーブ高さ Y', 0, 5,
        'レシーブ時のボールの高さ（地面=0）。低いと低い位置でのレシーブ、高いと腕を上げたレシーブに見える。'),
      num('reception.ball.receiveArc', 'レシーブ弧の高さ', 0, 5,
        'サーブからレシーバーへのボール軌道の弧の高さ。大きいほど放物線が高くなり、フワッとしたサーブに見える。'),
      num('reception.ball.setterY', 'セッター到達高さ Y', 0, 5,
        'レシーブされたボールがセッターに届く高さ。レセプション精度を表現する。2.5〜3.0が自然。'),
      num('reception.ball.setterArc', 'セッターへの弧', 0, 5,
        'レシーバーからセッターへのボール軌道の弧の高さ。大きいほど高く上がったパスに見える。'),
      num('reception.ball.tossY', 'トス高さ Y', 0, 6,
        'セッターからスパイカーへのトスの高さ。3.0前後が標準的なセットの高さ。大きくすると高いセットになる。'),
      num('reception.ball.tossArc', 'トス軌道の弧', 0, 5,
        'トスの軌道の弧の高さ。正値で放物線状になる。0にすると直線的なクイックセットのように見える。'),
      num('reception.ball.opponentLandArc', '相手コート着地弧', 0, 3,
        'スパイクが相手コートに着地するときの弧。小さいほど鋭い角度のスパイクに見える。'),
    ],
  },
  {
    key: 'reception-players',
    label: '① レセプション / 選手タイミング（秒）',
    fields: [
      num('reception.players.setterMoveFront', 'S移動開始(前衛時)', 0, 5,
        'セッターが前衛のローテーション(S2/S3/S4)で、ネット際の定位置へ移動を開始する時刻。サーブヒット後に動き始めるのが自然。'),
      num('reception.players.setterMoveBack', 'S移動開始(後衛時)', 0, 5,
        'セッターが後衛のローテーション(S1/S5/S6)で、後衛からネット際へ走り込む開始時刻。少し早めに設定するのが自然。'),
      num('reception.players.setterHold', 'セッター待機終了', 0, 5,
        'セッターがネット際の定位置に到達して待機している終了時刻。この後トスのモーションに入る。'),
      num('reception.players.setterTossJump', 'セッタートスジャンプ時刻', 0, 5,
        'セッターがトスのためにジャンプする時刻。ballSetterHoldと近い値にするのが自然。'),
      num('reception.players.setterJump', 'セッタージャンプ高さ', 0, 1.5,
        'セッターのトス時のジャンプ高さ（Y軸）。0でジャンプなし（アンダーハンドセット）、0.2〜0.4で軽いジャンプセット。', 0.05),
      num('reception.players.spikerHold', 'スパイカー待機終了', 0, 5,
        'スパイカーが助走を始める前に待機している終了時刻。トスが上がるタイミングを見極める動作を表現。'),
      num('reception.players.spikerApproach', 'スパイカー助走完了', 0, 6,
        'スパイカーがネット際への助走を完了する時刻。spikeHitより少し前に設定する。'),
      num('reception.players.spikerApproachZOffset', '助走終了Zオフセット', 0, 2,
        'スパイク位置からどれだけ後ろ（Z軸方向）で助走を終えるか。0に近いほどネット際ギリギリ、大きいほど助走の踏み込みが深い。'),
      num('reception.players.spikerJump', 'スパイカージャンプ高さ', 0, 4,
        'スパイカーのジャンプ高さ（Y軸）。2.0〜2.5が標準的。大きくするほど高いジャンプに見える。'),
      num('reception.players.spikerLandDelay', '着地ディレイ(秒)', 0, 1,
        'スパイクヒット後、スパイカーが着地するまでの時間（秒）。0.3〜0.5が自然なジャンプの滞空時間。'),
      num('reception.frontRowZ', '前衛のZ位置(レセプション)', 0, 9,
        'レセプション時に前衛3選手が揃うZ位置。ネット際(小)ではなく少し下がった位置(3.0前後)でローテーション上の隊形を取る。'),
      num('reception.backSetterBehindZ', '後衛SのZ位置', 0, 9,
        '後衛セッターがサーブ前にスタンバイするZ位置。前衛の選手の後ろに隠れる位置（3.8前後）に設定。'),
      num('reception.tossTargetZ', 'トスの目標Z', 0, 5,
        'セッターからスパイカーへトスを上げる目標のZ座標。0に近いほどネット際、大きいほど後ろへのセット。'),
    ],
  },
  {
    key: 'specialist',
    label: '🎯 スペシャリスト定位置',
    fields: [
      ...vec2('specialistPos.sFront.frontOH', 'S前衛›前衛OH', -5, 5,
        'セッターが前衛時、前衛に入るOH（アウトサイドヒッター）の最終定位置X。通常はレフト側（負値）。',
        'セッターが前衛時、前衛OHの最終定位置Z。ネット際（0.8前後）。' + COORD_TIP),
      ...vec2('specialistPos.sFront.frontMB', 'S前衛›前衛MB', -5, 5,
        'セッターが前衛時、前衛に入るMB（ミドルブロッカー）の定位置X。通常は中央（0）。',
        'セッターが前衛時、前衛MBの定位置Z。ネット際（0.7前後）。' + COORD_TIP),
      ...vec2('specialistPos.sFront.S', 'S前衛›セッター', -5, 5,
        'セッターが前衛時の定位置X。通常はライト側（正値）。',
        'セッターが前衛時の定位置Z。ネット際（0.8前後）。' + COORD_TIP),
      ...vec2('specialistPos.sFront.backOH', 'S前衛›後衛OH', -5, 5,
        'セッターが前衛時、後衛に入るOHの定位置X。通常はレフト寄り（負値）。',
        'セッターが前衛時、後衛OHの定位置Z。後衛（5.5〜6.0）。' + COORD_TIP),
      ...vec2('specialistPos.sFront.backMB', 'S前衛›後衛MB', -5, 5,
        'セッターが前衛時、後衛に入るMBの定位置X。通常は中央（0）。',
        'セッターが前衛時、後衛MBの定位置Z。後衛（6.0〜7.0）。' + COORD_TIP),
      ...vec2('specialistPos.sFront.OP', 'S前衛›OP', -5, 5,
        'セッターが前衛時のOP（オポジット）定位置X。セッターと対角のためライト側後衛（正値）。',
        'セッターが前衛時のOP定位置Z。後衛（5.5〜6.0）。' + COORD_TIP),
      ...vec2('specialistPos.sBack.frontOH', 'S後衛›前衛OH', -5, 5,
        'セッターが後衛時、前衛に入るOHの定位置X。通常はレフト側（負値）。',
        'セッターが後衛時、前衛OHの定位置Z。ネット際（0.8前後）。' + COORD_TIP),
      ...vec2('specialistPos.sBack.frontMB', 'S後衛›前衛MB', -5, 5,
        'セッターが後衛時、前衛に入るMBの定位置X。通常は中央（0）。',
        'セッターが後衛時、前衛MBの定位置Z。ネット際（0.7前後）。' + COORD_TIP),
      ...vec2('specialistPos.sBack.OP', 'S後衛›前衛OP', -5, 5,
        'セッターが後衛時のOP定位置X。前衛ライト側（正値）。',
        'セッターが後衛時のOP定位置Z。ネット際（0.8前後）。' + COORD_TIP),
      ...vec2('specialistPos.sBack.backOH', 'S後衛›後衛OH', -5, 5,
        'セッターが後衛時、後衛に入るOHの定位置X。レフト寄り後衛（負値）。',
        'セッターが後衛時、後衛OHの定位置Z。後衛（5.5〜6.0）。' + COORD_TIP),
      ...vec2('specialistPos.sBack.backMB', 'S後衛›後衛MB', -5, 5,
        'セッターが後衛時、後衛に入るMBの定位置X。中央後衛（0前後）。',
        'セッターが後衛時、後衛MBの定位置Z。後衛（6.0〜7.0）。' + COORD_TIP),
      ...vec2('specialistPos.sBack.S', 'S後衛›セッター', -5, 5,
        'セッターが後衛時のセッター定位置X。ライト側後衛（正値）。',
        'セッターが後衛時のセッター定位置Z。後衛（5.5〜6.0）。' + COORD_TIP),
    ],
  },
  {
    key: 'serve',
    label: '② サーブ',
    fields: [
      num('serve.serverZ', 'サーバーZ位置', 8, 14,
        'サーバーが立つZ座標。エンドラインの外（コート奥）に位置する。大きいほど遠くに見える。'),
      num('serve.timing.serveHit', 'サーブヒット', 0, 4,
        'サーバーがボールを打つ時刻（秒）。これ以前はサーバーがトスを上げるモーション。'),
      num('serve.timing.ballOver', 'ネット通過時刻', 0, 5,
        'サーブされたボールがネットを通過する時刻。serveHitより大きい値にする。'),
      num('serve.timing.endTime', 'シーケンス終了', 1, 10,
        'サーブシーケンスの総時間（秒）。この時刻でループ先頭に戻る。'),
      num('serve.ball.holdY', 'ボール保持高さ Y', 0, 4,
        'サーブ前にサーバーがボールを保持している高さ。腰〜胸あたり（1.0〜1.5）が自然。'),
      num('serve.ball.tossUpY', 'トスアップ最高点 Y', 0, 6,
        'サーブのトスアップの最高点の高さ。高いほどダイナミックなトスに見える。3.0〜3.5が標準。'),
      num('serve.ball.hitY', 'ヒット高さ Y', 0, 6,
        'サーブのボールを打つ瞬間の高さ。ジャンプサーブは高め（2.5〜3.0）、フローターは低め（2.0前後）。'),
      num('serve.ball.overNetY', 'ネット通過高さ Y', 0, 5,
        'ボールがネット上を通過するときの高さ。ネット高さ（2.4m相当）より高めに設定する。'),
      num('serve.ball.overNetZ', 'ネット通過 Z位置', -10, 0,
        'ボールがネット上を通過するZ座標。負値で相手コート方向。ネット位置（0）より少し相手寄り（-3前後）。'),
      num('serve.ball.overNetXFactor', 'ネット通過X係数', 0, 1,
        'ネット通過時のX座標をサーバーのX座標に掛ける係数。1.0でサーバーと同じX、0で中央。0.6〜0.8が自然。', 0.05),
      num('serve.ball.landTime', '着地時刻(秒)', 0, 6,
        '相手コートへ着地する時刻。ballOverより大きい値にする。'),
      num('serve.ball.landY', '着地高さ Y', 0, 3,
        '着地瞬間のボールの高さ。地面より少し高め（0.5〜1.0）にするとバウンドのタイミングが自然に見える。'),
      num('serve.ball.landZ', '着地 Z位置', -12, 0,
        '相手コートへの着地Z座標。負値で相手コート内。-5〜-7程度が一般的なサーブコース。'),
      num('serve.ball.landXFactor', '着地X係数', 0, 1,
        '着地のX座標をサーバーのX座標に掛ける係数。1.0でサーバーと同X、0で中央。コースを表現するのに使う。', 0.05),
      num('serve.ball.landArc', '着地弧', 0, 3,
        '着地前の軌道の弧の高さ。小さいほど直線的（フローター的）、大きいほど放物線（ジャンプサーブ的）に見える。'),
      num('serve.players.serverMove', 'サーバー移動開始', 0, 3,
        'サーバーがPos1からサーブゾーン（エンドライン外）へ移動を開始する時刻。0.5〜1.0が自然。'),
      num('serve.players.serverToss', 'サーバートスアップ', 0, 3,
        'サーバーがトスを上げ始める時刻。serverMoveより大きい値にする。'),
      num('serve.players.serverLand', 'サーバー着地', 0, 5,
        'サーブのジャンプから着地する時刻。serveHitより少し大きい値にする。'),
      num('serve.players.serverJump', 'サーバージャンプ高さ', 0, 1.5,
        'サーブジャンプの高さ（Y軸）。0でジャンプサーブなし、0.3〜0.5でジャンプサーブ表現。', 0.05),
      num('serve.ballTimes.hold', 'ボール保持開始', 0, 3,
        'ボールのアニメーション上、保持モーションが始まる時刻。0から始まることが多い。'),
      num('serve.ballTimes.tossUp', 'トスアップ開始', 0, 3,
        'ボールのトスアップが始まる時刻。serverTossと揃えると自然なモーションになる。'),
    ],
  },
  {
    key: 'defense',
    label: '③ 被スパイク / 共通',
    fields: [
      ...vec2('defense.attackPrep.frontOH', '攻撃準備: 前衛OH', -5, 5,
        'ディグ後のトランジションで前衛OHが下がる攻撃準備位置X。レフト側（-3前後）。',
        '攻撃準備位置Z。アタックライン際（3前後）。' + COORD_TIP),
      ...vec2('defense.attackPrep.frontMB', '攻撃準備: 前衛MB', -5, 5,
        'ディグ後のトランジションで前衛MBが下がる攻撃準備位置X。中央（0前後）。',
        '攻撃準備位置Z。アタックライン際（3前後）。' + COORD_TIP),
      ...vec2('defense.attackPrep.frontRight', '攻撃準備: 前衛右', -5, 5,
        'ディグ後のトランジションで前衛右（OP）が下がる攻撃準備位置X。ライト側（3前後）。',
        '攻撃準備位置Z。アタックライン際（3前後）。' + COORD_TIP),
      num('defense.timing.spikeWindup', 'スパイクウィンドアップ', 0, 3,
        '相手スパイクのウィンドアップ（振りかぶり）が完了する時刻。ブロッカーがジャンプを開始するタイミングの目安。'),
      num('defense.timing.spikeHit', 'スパイクヒット', 0, 4,
        '相手スパイクがボールを打つ時刻。ブロッカーはこの時刻にジャンプの頂点に達する。'),
      num('defense.timing.ballDig', 'ボールディグ時刻', 0, 5,
        'ディガーがスパイクされたボールを捉える時刻。spikeHitより少し後（0.5〜0.8秒後）が自然。'),
      num('defense.timing.digHold', 'ディグホールド終了', 0, 6,
        'ディグされたボールが空中に上がり続けている区間の終了時刻。この後セッターへのパスが始まる。'),
      num('defense.timing.ballToSetter', 'ボール→セッター到達', 0, 7,
        'ディグされたボールがセッターに届く時刻。digHoldより大きい値にする。'),
      num('defense.timing.attackReady', 'トランジション完了', 0, 7,
        '前衛が攻撃準備位置へ、Sがセッター定位置へ同時到達する時刻。ballToSetterより少し前が自然。'),
      num('defense.timing.end', 'シーケンス終了', 1, 10,
        'ディフェンスシーケンスの総時間（秒）。セッターにボールが収まった後の余韻も含む。'),
      num('defense.ball.setArc', '相手セットの弧', 0, 4,
        '相手コートでのセットからスパイク打点までのボール軌道の弧の高さ。'),
      num('defense.ball.setterY', 'セッター到達高さ Y', 0, 5,
        'ディグされたボールがセッターに届く高さ。2.5前後が自然。'),
      num('defense.ball.setterArc', 'セッターへの弧', 0, 5,
        'ディグからセッターへのボール軌道の弧の高さ。大きいほど高く上がったパスに見える。'),
      num('defense.players.blocker1Move', 'ブロッカー1 移動完了', 0, 3,
        'サイドブロッカーがブロック位置への横移動を完了する時刻。spikeWindupより少し前が自然。'),
      num('defense.players.blocker2Move', 'ブロッカー2 移動完了', 0, 3,
        'ミドルブロッカーがブロック位置への横移動を完了する時刻。ブロッカー1と同程度か少し後。'),
      num('defense.players.offBlockMove', 'カバー 移動完了', 0, 3,
        'ブロックに入らない前衛がカバー位置への移動を完了する時刻。'),
      num('defense.players.digMove', 'ディガー 移動完了', 0, 3,
        'ディガーがディグ待機位置への移動を完了する時刻。スパイクヒット前には構えていると自然。'),
      num('defense.players.digContact', 'ディグ接触時刻', 0, 4,
        'ディガーがボールに手を当てるアニメーションのタイミング。ballDigと同じ値にするのが自然。'),
      num('defense.players.blockTakeoff', 'ブロック踏切時刻', 0, 3,
        'ブロッカーがジャンプを開始する時刻。spikeHitの直前。'),
      num('defense.players.blockJumpLand', 'ブロック着地時刻', 0, 4,
        'ブロッカーがジャンプから着地する時刻。spikeHitの後（0.5秒前後）。'),
      num('defense.players.blockJump', 'ブロックジャンプ高さ', 0, 4,
        'ブロッカーのジャンプ高さ（Y軸）。0.8〜2.0が標準的なブロックジャンプ。'),
      num('defense.players.digJump', 'ディグジャンプ高さ', 0, 0.5,
        'ディグ時の小さなジャンプ高さ。ディグはほぼ地面での動作なので0.1〜0.15が自然。', 0.01),
    ],
  },
  {
    key: 'chance',
    label: '④ チャンスボール / 共通',
    fields: [
      ...vec2('chance.base.frontOH', '定位置: 前衛OH', -5, 5,
        'チャンスボール時の前衛OHの定位置X。レフト側（負値）。',
        '前衛OHの定位置Z。ネット寄り（0.8前後）。' + COORD_TIP),
      ...vec2('chance.base.frontMB', '定位置: 前衛MB', -5, 5,
        'チャンスボール時の前衛MBの定位置X。中央（0前後）。',
        '前衛MBの定位置Z。ネット寄り（0.7前後）。' + COORD_TIP),
      ...vec2('chance.base.frontRight', '定位置: 前衛右', -5, 5,
        'チャンスボール時の前衛右（S/OP）の定位置X。ライト側（正値）。',
        '前衛右の定位置Z。ネット寄り（0.7前後）。' + COORD_TIP),
      ...vec2('chance.base.backOH', '定位置: 後衛OH', -5, 5,
        'チャンスボール時の後衛OHの定位置X。レフト側後衛（負値）。',
        '後衛OHの定位置Z。後衛（5.8前後）。' + COORD_TIP),
      ...vec2('chance.base.backMB', '定位置: 後衛MB', -5, 5,
        'チャンスボール時の後衛MBの定位置X。中央後衛（0前後）。',
        '後衛MBの定位置Z。後衛（6.5前後）。' + COORD_TIP),
      ...vec2('chance.base.backRight', '定位置: 後衛右', -5, 5,
        'チャンスボール時の後衛右（S/OP）の定位置X。ライト側後衛（正値）。',
        '後衛右の定位置Z。後衛（5.8前後）。' + COORD_TIP),
      ...vec2('chance.sBackCover.backMB', 'S後衛時: 後衛MB穴埋め', -5, 5,
        'Sが後衛のローテ(S1/S6/S5)で、ネットへ入ったSの右後ろの穴を埋めるために後衛MBがスライドする先のX。定位置(0)より右（1.5〜2前後）。',
        '後衛MBの穴埋め先Z。定位置と同程度の深さ（6前後）。' + COORD_TIP),
      ...vec2('chance.sBackCover.backOH', 'S後衛時: 後衛OH穴埋め', -5, 5,
        'Sが後衛のローテで、右へスライドした後衛MBの元位置の左側まで後衛OHが寄る先のX。元のMB位置(0)より左（-1〜-1.5前後）。',
        '後衛OHの穴埋め先Z。元のMB位置と同程度（6.5前後）。' + COORD_TIP),
      ...vec2('chance.attackPrep.frontOH', '攻撃準備: 前衛OH', -5, 5,
        '返球と同時に前衛OHが下がる攻撃準備位置X。レフト側（-3前後）。',
        '攻撃準備位置Z。アタックライン上（3前後）。' + COORD_TIP),
      ...vec2('chance.attackPrep.frontMB', '攻撃準備: 前衛MB', -5, 5,
        '返球と同時に前衛MBが下がる攻撃準備位置X。中央（0前後）。',
        '攻撃準備位置Z。アタックライン上（3前後）。' + COORD_TIP),
      ...vec2('chance.attackPrep.frontRight', '攻撃準備: 前衛右', -5, 5,
        '返球と同時に前衛右（OP）が下がる攻撃準備位置X。ライト側（3前後）。',
        '攻撃準備位置Z。アタックライン上（3前後）。' + COORD_TIP),
      ...vec2('chance.tossTarget', 'トス目標（基本）', -5, 5,
        '受球後に連結する攻撃のトス目標X。基本はレフト（-3前後）。',
        'トス目標Z。ネット際（0.8前後）。' + COORD_TIP),
      ...vec2('chance.tossTargetAlt', 'トス目標（代替）', -5, 5,
        '前衛OH自身がレシーブするパターン(P4)で使う代替トス目標X。中央（0前後）。',
        '代替トス目標Z。ネット際（0.7前後）。' + COORD_TIP),
      num('chance.timing.incoming', '返球到達時刻', 0, 4,
        '相手からのチャンスボールがレシーバーに届く時刻。大きいほど滞空時間が長いフワッとした返球になる。'),
      num('chance.timing.ballToSetter', 'ボール→セッター到達', 0, 5,
        'レシーブされたボールがセッターに届く時刻。incomingより大きい値にする。'),
      num('chance.timing.setterHold', 'セッターホールド終了', 0, 5,
        'セッターがボールを保持している状態の終了時刻。この後トスの軌道が始まる。'),
      num('chance.timing.ballToToss', 'トス上がりきる時刻', 0, 6,
        'セッターのトスがスパイカーの打点に届く時刻。setterHoldより大きい値にする。'),
      num('chance.timing.spikeHit', 'スパイクヒット', 0, 7,
        'スパイカーがボールを打つ時刻。ballToTossの直後。'),
      num('chance.timing.ballLands', 'ボール着地', 0, 8,
        'スパイクが相手コートに着地する時刻。spikeHitの0.5〜1.0秒後が自然。'),
      num('chance.timing.endTime', 'シーケンス終了', 1, 12,
        'チャンスボールシーケンスの総時間（秒）。この時刻でループ先頭に戻る。'),
      num('chance.ball.receiveY', 'レシーブ高さ Y', 0, 4,
        'レシーブ時のボールの高さ。オーバーハンドで受けるため1.0前後が自然。'),
      num('chance.ball.incomingArc', '返球の弧', 0, 5,
        '相手コートからレシーバーへの返球軌道の弧の高さ。大きいほど山なりの緩いボールに見える。'),
      num('chance.ball.setterY', 'セッター到達高さ Y', 0, 5,
        'レシーブされたボールがセッターに届く高さ。2.5〜3.0が自然。'),
      num('chance.ball.setterArc', 'セッターへの弧', 0, 5,
        'レシーバーからセッターへのボール軌道の弧の高さ。'),
      num('chance.ball.tossY', 'トス高さ Y', 0, 6,
        '連結する攻撃のトスの高さ。3.0前後が標準的なセットの高さ。'),
      num('chance.ball.tossArc', 'トス軌道の弧', 0, 5,
        'トスの軌道の弧の高さ。正値で放物線状になる。'),
      num('chance.ball.landY', '着地高さ Y', 0, 3,
        '相手コートへの着地瞬間のボール高さ。0.5前後が自然なバウンド表現。'),
      num('chance.ball.landZ', '着地 Z位置', -12, 0,
        '相手コートへの着地Z座標。-5〜-7程度が標準的なスパイクコース。'),
      num('chance.ball.landXFactor', '着地 X係数', 0, 1,
        '着地X座標をトス目標のX座標に掛ける係数。コースの方向を表現する。', 0.05),
      num('chance.ball.landArc', '着地弧', 0, 3,
        '着地前の弧の高さ。小さいほど鋭い角度のスパイクに見える。'),
      num('chance.players.setterMove', 'S移動開始', 0, 3,
        'セッターがネット際の定位置へ移動を開始する時刻。返球と同時に動き出す（0.05前後）。'),
      num('chance.players.setterArriveLead', 'S到達リード（秒）', 0, 2,
        'パスがセッターに届く何秒前にセッターが定位置へ到達しているか。大きいほど早く入って待つ。'),
      num('chance.players.setterTossWindup', 'トス前の構え時間', 0, 1,
        'トスの何秒前からセッターが構えの位置で静止するか。', 0.05),
      num('chance.players.receiverMoveStart', 'レシーバー移動開始', 0, 2,
        'レシーバーが落下点への移動を開始する時刻。'),
      num('chance.players.receiverJump', 'レシーブジャンプ高さ', 0, 0.5,
        'レシーブ時の小さなジャンプ高さ。オーバーハンドパスなので0.1〜0.2が自然。', 0.01),
      num('chance.players.approachLead', '助走リード（秒）', 0, 2,
        'スパイクヒットの何秒前に助走を完了するか。大きいほど早めに助走を終えて待つ。'),
      num('chance.players.readyLead', '準備リード（秒）', 0, 2,
        '助走完了の何秒前から準備動作を始めるか。'),
      num('chance.players.spikerApproachZOffset', '助走終了Zオフセット', 0, 2,
        '助走終了位置をスパイク目標からどれだけ後ろ（Z方向）にするか。踏み込みの深さを表現。'),
      num('chance.players.setterJump', 'セッタージャンプ高さ', 0, 1.5,
        'セッターのトス時のジャンプ高さ。0でジャンプなし、0.3前後でジャンプセット表現。', 0.05),
    ],
  },
  {
    key: 'attack',
    label: '⑤ 攻撃 / 共通',
    fields: [
      ...vec2('attack.base.frontOH', '定位置: 前衛OH', -5, 5,
        '攻撃開始時の前衛OHの定位置X。レフト側（-3前後）。',
        '前衛OHの定位置Z。アタックライン付近（3前後）。' + COORD_TIP),
      ...vec2('attack.base.frontMB', '定位置: 前衛MB', -5, 5,
        '攻撃開始時の前衛MBの定位置X。中央（0前後）。',
        '前衛MBの定位置Z。アタックライン付近（3前後）。' + COORD_TIP),
      ...vec2('attack.base.frontRight', '定位置: 前衛右(OP)', -5, 5,
        '攻撃開始時の前衛右（OP）の定位置X。サイドライン付近（4前後）。オープン右/平行右ではここから右サイドを助走する。',
        '前衛右の定位置Z。アタックライン付近（3前後）。右攻撃以外ではこの位置で停止する。' + COORD_TIP),
      ...vec2('attack.base.backOH', '定位置: 後衛OH', -5, 5,
        '攻撃開始時の後衛OHの定位置X。レフト側後衛（負値）。',
        '後衛OHの定位置Z。後衛（6.5前後）。' + COORD_TIP),
      ...vec2('attack.base.backMB', '定位置: 後衛MB', -5, 5,
        '攻撃開始時の後衛MBの定位置X。中央後衛（0前後）。',
        '後衛MBの定位置Z。後衛（6.5前後）。' + COORD_TIP),
      ...vec2('attack.base.backRight', '定位置: 後衛右(S/OP)', -5, 5,
        '攻撃開始時の後衛右（S/OP）の定位置X。ライト側後衛（正値）。Sが前衛のローテではここからOPがバックアタックに入る。',
        '後衛右の定位置Z。後衛（6.5前後）。' + COORD_TIP),
      num('attack.backRowTossZ', 'バックアタックのトスZ', 0, 5,
        '後衛OPのバックアタック（Sが前衛のローテのライト攻撃）でトスを上げるZ座標。アタックライン（3）より少し前。'),
      num('attack.chanceOrigin.x', '返球元 X', -6, 6,
        '相手コートからのチャンス返球の出所X座標。攻撃シーケンスはこの返球がSに届くところから始まる。'),
      num('attack.chanceOrigin.y', '返球元 Y', 0, 5,
        'チャンス返球の出所の高さ。'),
      num('attack.chanceOrigin.z', '返球元 Z', -12, 0,
        'チャンス返球の出所Z座標。負値=相手コート。'),
      ...vec2('attack.receivePoint', 'レシーブ地点', -6, 6,
        '相手からの返球を後衛（中後のMB）がレシーブする地点のX座標。中央（0前後）。',
        'レシーブ地点Z。後衛の深い位置（6前後）。' + COORD_TIP),
      num('attack.timing.receive', 'レシーブ時刻', 0, 4,
        '相手からの返球を後衛がレシーブする時刻。大きいほど滞空時間の長い山なりの返球になる。'),
      num('attack.timing.incoming', 'パス→S到達時刻', 0, 5,
        'レシーブされたボールがセッターに届く時刻。receiveより大きい値にする。'),
      num('attack.timing.ballHold', 'ボールホールド終了', 0, 5,
        'セッターがボールを保持している区間の終了時刻。この後トスの軌道が始まる。'),
      num('attack.timing.endTime', 'シーケンス終了', 1, 10,
        '攻撃シーケンスの総時間（秒）。'),
      num('attack.ball.receiveY', 'レシーブ高さ Y', 0, 4,
        'レシーブ時のボールの高さ。オーバーハンドで受けるため1.0前後が自然。'),
      num('attack.ball.incomingArc', '返球の弧', 0, 5,
        '相手コートからレシーバーへの返球軌道の弧の高さ。大きいほど山なりの緩いボールに見える。'),
      num('attack.ball.setterArc', 'セッターへの弧', 0, 5,
        'レシーバーからセッターへのパス軌道の弧の高さ。'),
      num('attack.ball.setterY', 'セッター保持高さ Y', 0, 5,
        'セッターがボールを保持するときの高さ。トス前の手元の高さ。2.5〜3.0が標準。'),
      num('attack.players.receiverMoveStart', 'レシーバー移動開始', 0, 2,
        'レシーバー（中後のMB）が落下点への移動を開始する時刻。'),
      num('attack.players.receiverJump', 'レシーブジャンプ高さ', 0, 0.5,
        'レシーブ時の小さなジャンプ高さ。オーバーハンドパスなので0.1〜0.2が自然。', 0.01),
      num('attack.ball.landY', '着地高さ Y', 0, 3,
        '相手コートへの着地瞬間のボール高さ。0.5前後が自然なバウンド表現。'),
      num('attack.ball.landZ', '着地 Z位置', -12, 0,
        '相手コートへの着地Z座標。-5〜-7程度が標準的なスパイクコース。'),
      num('attack.ball.landXFactor', '着地 X係数', 0, 1,
        '着地X座標をトス目標のX座標に掛ける係数。コースの方向を表現する。', 0.05),
      num('attack.ball.landArc', '着地弧', 0, 3,
        '着地前の弧の高さ。ネットへの角度が急なスパイクは小さく、フェイント等は大きめに。'),
      num('attack.players.setterJump', 'セッタージャンプ高さ', 0, 1.5,
        'セッターのトス時のジャンプ高さ。0でジャンプなし、0.3前後でジャンプセット表現。', 0.05),
      num('attack.players.spikerApproachZOffset', '助走終了Zオフセット', 0, 2,
        '助走終了位置をスパイク目標からどれだけ後ろ（Z方向）にするか。踏み込みの深さを表現。'),
      num('attack.players.approachLead', '助走リード（秒）', 0, 2,
        'スパイクヒットの何秒前に本命スパイカーが助走を完了するか。オープン・セミで有効（平行はセミと同じ完了時刻、クイックはクイック助走リードを使用）。'),
      num('attack.players.quickJumpLead', 'クイック踏切先行（秒）', 0, 1,
        'クイックA〜Dで、Sがトスを上げる何秒前にスパイカーが助走を完了して踏み切るか。トスを待たずに飛び、空中でトスを迎え撃つクイック特有の動きを表現（0.05〜0.1前後）。大きくするほど早く飛ぶ。', 0.01),
      num('attack.players.readyLead', '準備リード（秒）', 0, 2,
        '助走完了の何秒前から本命スパイカーが助走を始めるか。オープン・クイックで有効（セミ/平行はトスと同時に助走開始のため対象外）。'),
    ],
  },
]

// ────────────────────────────────────────────────────────────
// ツールチップコンポーネント
// ────────────────────────────────────────────────────────────

function InfoTooltip({ tip }: { tip: string }) {
  const iconRef = useRef<HTMLSpanElement>(null)
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)

  const handleEnter = useCallback(() => {
    if (!iconRef.current) return
    const r = iconRef.current.getBoundingClientRect()
    setPos({ top: r.top + r.height / 2, right: window.innerWidth - r.left + 10 })
  }, [])

  const sentences = tip.split('。').filter(Boolean)
  const headline = sentences[0] + '。'
  const body = sentences.slice(1).join('。') + (sentences.length > 1 ? '。' : '')

  return (
    <div className="flex-shrink-0" onMouseEnter={handleEnter} onMouseLeave={() => setPos(null)}>
      <span
        ref={iconRef}
        className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[12px] leading-none cursor-help text-[#4b5563] hover:text-[#8892a4] border border-[#2d3340] hover:border-[#4b5563] transition-colors select-none"
      >
        ?
      </span>

      {pos &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[9999] w-96 p-4 bg-[#1a2035] border border-[#3d4f6b] text-[14px] leading-relaxed shadow-xl rounded"
            style={{ top: pos.top, right: pos.right, transform: 'translateY(-50%)' }}
          >
            <div className="font-mono text-[12px] text-[#ff5436] mb-1.5">{headline}</div>
            {body && <div className="text-[#8892a4]">{body}</div>}
            <div className="absolute right-[-7px] top-1/2 -translate-y-1/2 w-0 h-0 border-t-[6px] border-b-[6px] border-l-[7px] border-t-transparent border-b-transparent border-l-[#3d4f6b]" />
          </div>,
          document.body,
        )}
    </div>
  )
}

// ────────────────────────────────────────────────────────────
// フィールド行
// ────────────────────────────────────────────────────────────

function FieldRow({ field, constants }: { field: FieldDef; constants: SequenceConstants }) {
  const updatePath = useConstantsStore((s) => s.updatePath)
  const value = getByPath(constants, field.path)
  const numValue = typeof value === 'number' ? value : 0

  const handleChange = useCallback(
    (v: number) => {
      if (isNaN(v)) return
      const clamped = Math.min(field.max, Math.max(field.min, v))
      updatePath(field.path, clamped)
    },
    [field.path, field.min, field.max, updatePath],
  )

  return (
    <div className="flex items-center gap-2.5 py-1.5 px-3 hover:bg-[#1a2035] rounded min-w-0">
      {/* ラベル */}
      <span
        className="text-[15px] text-[#8892a4] flex-shrink-0 truncate"
        style={{ width: '180px' }}
        title={field.path}
      >
        {field.label}
      </span>

      {/* ツールチップアイコン */}
      <InfoTooltip tip={field.tip} />

      {/* スライダー */}
      <input
        type="range"
        min={field.min}
        max={field.max}
        step={field.step}
        value={numValue}
        onChange={(e) => handleChange(parseFloat(e.target.value))}
        className="flex-1 min-w-0 h-1.5 accent-[#ff5436] cursor-pointer"
      />

      {/* 数値入力 */}
      <input
        type="number"
        min={field.min}
        max={field.max}
        step={field.step}
        value={numValue}
        onChange={(e) => handleChange(parseFloat(e.target.value))}
        className="w-20 flex-shrink-0 text-[15px] text-right bg-[#0d1424] border border-[#2d3340] text-[#c9cdd4] px-1.5 py-1 rounded focus:border-[#ff5436] focus:outline-none"
      />
    </div>
  )
}

// ────────────────────────────────────────────────────────────
// グループアコーディオン
// ────────────────────────────────────────────────────────────

function GroupSection({
  group,
  constants,
  openKey,
  onToggle,
}: {
  group: GroupDef
  constants: SequenceConstants
  openKey: string | null
  onToggle: (key: string) => void
}) {
  const isOpen = openKey === group.key

  return (
    <div className="border-b border-[#1e2840]">
      <button
        onClick={() => onToggle(group.key)}
        className="w-full flex items-center justify-between px-4 py-3 text-[16px] font-bold text-[#c9cdd4] hover:text-white hover:bg-[#1a2035] transition-colors"
      >
        <span>{group.label}</span>
        <span className="text-[#4b5563] text-[15px] ml-3 flex-shrink-0">
          {isOpen ? '▲' : '▼'} {group.fields.length}項目
        </span>
      </button>
      {isOpen && (
        <div className="pb-3 overflow-x-hidden">
          {group.fields.map((f) => (
            <FieldRow key={f.path} field={f} constants={constants} />
          ))}
        </div>
      )}
    </div>
  )
}

// ────────────────────────────────────────────────────────────
// メインコンポーネント
// ────────────────────────────────────────────────────────────

const MIN_WIDTH = 510
const MAX_WIDTH = 1000
const DEFAULT_WIDTH = 660

export default function DevPanel() {
  const [visible, setVisible] = useState(false)
  const [mainTab, setMainTab] = useState<'constants' | 'descriptions'>('constants')
  const [openKey, setOpenKey] = useState<string | null>('general')
  const [panelWidth, setPanelWidth] = useState(DEFAULT_WIDTH)
  const { constants, isDirty, reset } = useConstantsStore()
  const draggedId = useSceneStore((s) => s.draggedId)
  const playerPos = useSceneStore((s) => s.playerPos)
  const ballPos = useSceneStore((s) => s.ballPos)
  const rotation = useSceneStore((s) => s.rotation)
  const defensePattern = useSceneStore((s) => s.defensePattern)
  const chancePattern = useSceneStore((s) => s.chancePattern)
  const attackPattern = useSceneStore((s) => s.attackPattern)
  const positionOverrides = useSceneStore((s) => s.positionOverrides)

  // 現在のローテーション/選択パターンに応じた動的グループを生成し、
  // 対応する静的グループの直後に挿入する
  const groups = useMemo<GroupDef[]>(() => {
    const playerIds = Object.keys(ROTATIONS[rotation]) as PlayerId[]
    const startFields: FieldDef[] = playerIds.flatMap((id) =>
      vec2(
        `reception.byRotation.${rotation}.${id}`,
        id,
        -6,
        6,
        `${rotation} レセプション開始位置 ${id} のX座標。${COORD_TIP}`,
        `${rotation} レセプション開始位置 ${id} のZ座標。${COORD_TIP}`,
      ),
    )
    const receptionStartGroup: GroupDef = {
      key: 'reception-start',
      label: `📥 レセプション開始位置 (${rotation})`,
      fields: startFields,
    }

    const defLabel = DEFENSE_PATTERNS.find((p) => p.key === defensePattern)?.label ?? defensePattern
    const dp = `defense.patterns.${defensePattern}`
    const defensePatternGroup: GroupDef = {
      key: 'defense-pattern',
      label: `🛡 被スパイクパターン (${defLabel})`,
      fields: [
        num(`${dp}.setOrigin.x`, '相手セット位置 X', -6, 6,
          '相手コートでのセットの出所X座標。' + COORD_TIP),
        num(`${dp}.setOrigin.y`, '相手セット位置 Y', 0, 5,
          '相手セットの出所の高さ。'),
        num(`${dp}.setOrigin.z`, '相手セット位置 Z', -12, 0,
          '相手セットの出所Z座標。負値=相手コート。'),
        num(`${dp}.spikeApproach.x`, 'スパイク打点 X', -6, 6,
          '相手スパイカーの打点X。コース（レフト=-2.5 / センター=0 / ライト=+2.5）を決める。'),
        num(`${dp}.spikeApproach.y`, 'スパイク打点 Y', 0, 6,
          '相手スパイクの打点の高さ。ネット上（3.2前後）。'),
        num(`${dp}.spikeApproach.z`, 'スパイク打点 Z', -6, 0,
          '相手スパイクの打点Z。ネットの向こう側（-0.5前後）。'),
        ...vec2(`${dp}.blockOuter`, 'ブロック位置（サイド）', -5, 5,
          'サイドブロッカーの位置X。センターパターンでは未使用。',
          'サイドブロッカーの位置Z。ネット際（0.4前後）。' + COORD_TIP),
        ...vec2(`${dp}.blockMiddle`, 'ブロック位置（MB）', -5, 5,
          'ミドルブロッカーの位置X。',
          'ミドルブロッカーの位置Z。ネット際（0.4前後）。' + COORD_TIP),
        ...vec2(`${dp}.coverLeft`, 'カバー位置（左前衛）', -5, 5,
          'ブロックに入らない左前衛のカバー位置X。',
          '左前衛のカバー位置Z。少し後ろ（2前後）。' + COORD_TIP),
        ...vec2(`${dp}.coverRight`, 'カバー位置（右前衛）', -5, 5,
          'ブロックに入らない右前衛のカバー位置X。',
          '右前衛のカバー位置Z。少し後ろ（2前後）。' + COORD_TIP),
        ...vec2(`${dp}.digPoint`, 'ディグポイント', -6, 6,
          'ディグでボールを捉える地点X。強打=クロス側 / フェイント=中央手前。',
          'ディグポイントZ。強打は深く（4.5前後）、フェイントは手前（2.5前後）。' + COORD_TIP),
        num(`${dp}.digY`, 'ディグ高さ Y', 0, 3,
          'ディグ時のボールの高さ。'),
        num(`${dp}.digArc`, 'スパイク軌道の弧', 0, 3,
          '打点からディグポイントまでのボール軌道の弧。強打=小さく（速く低い）、フェイント=大きく（山なり）。'),
      ],
    }

    const chLabel = CHANCE_PATTERNS.find((p) => p.key === chancePattern)?.label ?? chancePattern
    const cp = `chance.patterns.${chancePattern}`
    const chancePatternGroup: GroupDef = {
      key: 'chance-pattern',
      label: `🖐 チャンスパターン (${chLabel})`,
      fields: [
        ...vec2(`${cp}.receivePoint`, 'レシーブ地点', -6, 6,
          'チャンスボールを受ける地点のX座標。',
          'レシーブ地点Z。前衛ゾーン=2.3前後 / 後衛ゾーン=5.5前後。' + COORD_TIP),
        num(`${cp}.origin.x`, '返球元 X', -6, 6,
          '相手コートでの返球の出所X座標。'),
        num(`${cp}.origin.y`, '返球元 Y', 0, 5,
          '返球の出所の高さ。'),
        num(`${cp}.origin.z`, '返球元 Z', -12, 0,
          '返球の出所Z座標。負値=相手コート。'),
      ],
    }

    const atLabel = ATTACK_PATTERNS.find((p) => p.key === attackPattern)?.label ?? attackPattern
    const apPath = `attack.patterns.${attackPattern}`
    const attackPatternGroup: GroupDef = {
      key: 'attack-pattern',
      label: `⚔ 攻撃パターン (${atLabel})`,
      fields: [
        ...vec2(`${apPath}.tossTarget`, 'トス目標', -5, 5,
          'このパターンのトス目標X。左=-3 / 中央=0前後 / 右=+3。クイックA〜Dはセッター(x=1.5)との相対位置で決める。',
          'トス目標Z。ネット際（0.7〜0.8）。' + COORD_TIP),
        num(`${apPath}.tossY`, 'トス高さ Y', 2.5, 6,
          'トスがスパイカーの打点に届く高さ。ネット天端(2.93)より上にする。オープン=高め、クイック=低め。', 0.05),
        num(`${apPath}.tossArc`, 'トス軌道の弧', 0, 4,
          'トスの弧の高さ。オープン=大きく（1.5前後）、セミ=中間（0.9前後）、平行=低い放物線（0.6前後）、クイック=小さく直線的。0にすると地面と平行な不自然な軌道になるので注意。'),
        num(`${apPath}.ballToToss`, 'トス到達時刻', 0.7, 6,
          'トスがスパイカーの打点に届く時刻。ボールホールド終了（attack.timing.ballHold）より大きくする。クイックほど早い。'),
        num(`${apPath}.spikeHit`, 'スパイクヒット', 0.7, 6,
          'スパイカーがボールを打つ時刻。ballToTossの直後にする。'),
        num(`${apPath}.ballLands`, 'ボール着地', 1, 7,
          'スパイクが相手コートに着地する時刻。spikeHitの0.5〜1.0秒後が自然。'),
      ],
    }

    const result: GroupDef[] = []
    for (const g of GROUPS) {
      result.push(g)
      if (g.key === 'posBase') result.push(receptionStartGroup)
      if (g.key === 'defense') result.push(defensePatternGroup)
      if (g.key === 'chance') result.push(chancePatternGroup)
      if (g.key === 'attack') result.push(attackPatternGroup)
    }
    return result
  }, [rotation, defensePattern, chancePattern, attackPattern])
  const clearPositionOverride = useSceneStore((s) => s.clearPositionOverride)
  const clearAllPositionOverrides = useSceneStore((s) => s.clearAllPositionOverrides)
  const overrideEntries = Object.entries(positionOverrides) as [string, { x: number; y: number; z: number }][]
  const panelRef = useRef<HTMLDivElement>(null)
  const isResizing = useRef(false)
  const resizeStartX = useRef(0)
  const resizeStartWidth = useRef(DEFAULT_WIDTH)

  // ドラッグ中の座標
  const dragPos = draggedId
    ? draggedId === 'ball'
      ? ballPos
      : playerPos[draggedId]
    : null
  const dragLabel = draggedId
    ? draggedId === 'ball'
      ? 'ボール'
      : `${draggedId} (${PLAYERS.find((p) => p.id === draggedId)?.label ?? draggedId})`
    : null

  // ` キーでトグル
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === '`' || e.key === '~') setVisible((v) => !v)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  // リサイズ（左端ドラッグ）
  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    isResizing.current = true
    resizeStartX.current = e.clientX
    resizeStartWidth.current = panelWidth
    e.preventDefault()
  }, [panelWidth])

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!isResizing.current) return
      const delta = resizeStartX.current - e.clientX
      setPanelWidth(Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, resizeStartWidth.current + delta)))
    }
    const onUp = () => { isResizing.current = false }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [])

  const handleToggleGroup = useCallback((key: string) => {
    setOpenKey((prev) => (prev === key ? null : key))
  }, [])

  const handleCopyJson = useCallback(() => {
    navigator.clipboard.writeText(JSON.stringify(constants, null, 2)).then(() => {
      alert('JSONをクリップボードにコピーしました！\nsrc/data/sequenceConstants.json に貼り付けてください。')
    })
  }, [constants])

  const handleDownloadJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(constants, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'sequenceConstants.json'
    a.click()
    URL.revokeObjectURL(url)
  }, [constants])

  const handleReset = useCallback(() => {
    if (confirm('すべての変更をリセットしますか？')) reset()
  }, [reset])

  return (
    <>
      {/* ドラッグ中座標オーバーレイ */}
      {dragPos && (
        <div className="fixed bottom-[7rem] left-1/2 -translate-x-1/2 z-50 font-mono text-[15px] bg-[#0a0e1a]/95 border border-[#ff5436] px-4 py-3 backdrop-blur-md pointer-events-none">
          <span className="text-[#ff5436] font-bold mr-3">✥ DRAG</span>
          <span className="text-[#c9cdd4]">{dragLabel}</span>
          <span className="text-[#6b7280] ml-4">
            X:<span className="text-[#fbbf24] ml-1.5">{dragPos.x.toFixed(2)}</span>
            {'  '}Y:<span className="text-[#fbbf24] ml-1.5">{dragPos.y.toFixed(2)}</span>
            {'  '}Z:<span className="text-[#fbbf24] ml-1.5">{dragPos.z.toFixed(2)}</span>
          </span>
        </div>
      )}

      {/* 保存済み位置オーバーライド一覧 */}
      {overrideEntries.length > 0 && !dragPos && (
        <div className="fixed bottom-[7rem] left-1/2 -translate-x-1/2 z-50 font-mono text-[14px] bg-[#0a0e1a]/95 border border-[#2d3340] px-4 py-3 backdrop-blur-md">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[#6b7280] tracking-wider">📍 固定位置</span>
            <button
              onClick={clearAllPositionOverrides}
              className="text-[#4b5563] hover:text-[#ff5436] transition-colors ml-6 text-[14px]"
            >
              全解除
            </button>
          </div>
          <div className="space-y-1">
            {overrideEntries.map(([id, pos]) => (
              <div key={id} className="flex items-center gap-3">
                <span className="text-[#c9cdd4] w-12">{id}</span>
                <span className="text-[#6b7280]">
                  X:<span className="text-[#fbbf24] ml-1">{pos.x.toFixed(2)}</span>
                  {' '}Y:<span className="text-[#fbbf24] ml-1">{pos.y.toFixed(2)}</span>
                  {' '}Z:<span className="text-[#fbbf24] ml-1">{pos.z.toFixed(2)}</span>
                </span>
                <button
                  onClick={() => clearPositionOverride(id as Parameters<typeof clearPositionOverride>[0])}
                  className="text-[#4b5563] hover:text-[#ff5436] transition-colors text-[16px]"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* トグルボタン */}
      <button
        onClick={() => setVisible((v) => !v)}
        className={`fixed bottom-6 right-6 z-50 font-mono text-[15px] px-4 py-2.5 border transition-all ${
          visible
            ? 'bg-[#ff5436] text-[#0a0e1a] border-[#ff5436]'
            : 'bg-[#0a0e1a]/80 border-[#2d3340] text-[#6b7280] hover:text-[#ff5436] hover:border-[#ff5436]'
        }`}
        title="DEVパネル (` キーでも開閉)"
      >
        DEV {isDirty && <span className="text-[#fbbf24]">●</span>}
      </button>

      {/* パネル本体 */}
      {visible && (
        <div
          ref={panelRef}
          className="fixed right-0 top-0 bottom-0 z-40 bg-[#0d1424]/97 backdrop-blur-md border-l border-[#1e2840] flex flex-col shadow-2xl overflow-x-hidden"
          style={{ width: panelWidth }}
        >
          {/* ← リサイズハンドル（左端） */}
          <div
            className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize z-10 group"
            onMouseDown={handleResizeStart}
          >
            {/* ホバー時にハイライト */}
            <div className="absolute inset-0 group-hover:bg-[#ff5436]/30 active:bg-[#ff5436]/50 transition-colors" />
            {/* ドラッグ用グリップドット */}
            <div className="absolute top-1/2 left-0 -translate-y-1/2 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity pl-0.5">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="w-1 h-1 rounded-full bg-[#ff5436]" />
              ))}
            </div>
          </div>

          {/* ヘッダー */}
          <div className="flex items-center justify-between px-6 py-3 border-b border-[#1e2840] flex-shrink-0 pl-7">
            <div className="min-w-0">
              <h2 className="font-mono text-[16px] font-bold text-[#ff5436] tracking-widest">
                DEV PANEL
              </h2>
              <p className="font-mono text-[14px] text-[#4b5563] mt-1">
                ` キーで開閉　左端ドラッグで幅調整
              </p>
            </div>
            <button
              onClick={() => setVisible(false)}
              className="text-[#4b5563] hover:text-white text-[28px] leading-none ml-3 flex-shrink-0"
            >
              ×
            </button>
          </div>

          {/* メインタブ */}
          <div className="flex border-b border-[#1e2840] flex-shrink-0">
            {([
              { key: 'constants' as const, label: 'CONSTANTS' },
              { key: 'descriptions' as const, label: 'DESCRIPTIONS' },
            ]).map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setMainTab(key)}
                className={`flex-1 font-mono text-[15px] py-3 transition-colors ${
                  mainTab === key
                    ? 'bg-[#1a2035] text-[#ff5436] border-b-2 border-[#ff5436]'
                    : 'text-[#4b5563] hover:text-[#8892a4]'
                }`}
              >
                {label}
                {key === 'constants' && isDirty && <span className="text-[#fbbf24] ml-1.5">●</span>}
              </button>
            ))}
          </div>

          {/* CONSTANTS タブ */}
          {mainTab === 'constants' && (
            <>
              <div className="flex-1 overflow-y-auto overflow-x-hidden">
                {groups.map((g) => (
                  <GroupSection
                    key={g.key}
                    group={g}
                    constants={constants}
                    openKey={openKey}
                    onToggle={handleToggleGroup}
                  />
                ))}
              </div>
              <div className="flex-shrink-0 border-t border-[#1e2840] p-4 space-y-3">
                <p className="font-mono text-[14px] text-[#4b5563] leading-relaxed">
                  調整後は <span className="text-[#ff5436]">Download JSON</span> →{' '}
                  <code className="text-[#8892a4]">src/data/sequenceConstants.json</code> に上書き保存
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={handleCopyJson}
                    className="flex-1 font-mono text-[15px] py-2.5 bg-[#1a2035] border border-[#2d3340] text-[#c9cdd4] hover:border-[#ff5436] hover:text-white transition-colors"
                  >
                    Copy JSON
                  </button>
                  <button
                    onClick={handleDownloadJson}
                    className="flex-1 font-mono text-[15px] py-2.5 bg-[#ff5436] text-[#0a0e1a] font-bold hover:bg-[#ff6b52] transition-colors"
                  >
                    Download JSON
                  </button>
                </div>
                <button
                  onClick={handleReset}
                  className="w-full font-mono text-[15px] py-2 border border-[#2d3340] text-[#4b5563] hover:border-[#6b7280] hover:text-[#8892a4] transition-colors"
                >
                  Reset to default
                </button>
              </div>
            </>
          )}

          {/* DESCRIPTIONS タブ */}
          {mainTab === 'descriptions' && (
            <div className="flex-1 overflow-hidden flex flex-col">
              <DescriptionsEditor />
            </div>
          )}
        </div>
      )}
    </>
  )
}
