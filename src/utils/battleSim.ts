/**
 * 伝説バベル1階層 戦闘シミュレーター（モンテカルロ）。
 * 精密化第1段（2026-12-26）: 初撃/追加ダメージボーナス、劣化、隊列補正、
 * ブレス威力表、防御時回復、ヒット数基準のダメージ減衰、結界の状態異常1/3、
 * 混乱標的への自分包含をWiki本文準拠で反映。
 * 精密化第2段（2026-12-26）: キャラ別行動率（ブレス30〜70%制限・防御選択）、
 * 僧侶魔法の使用条件（キュア>回復>バリア）、習得魔法の実データ化
 * （[Lv◯]魔法使い/僧侶魔法・[習得]/[忘却]/[◯回]スキルから導出、
 * 魔法使い魔法の選択重み1:3:5:…、バリア半減・アタックアップ1.6倍のPT全体化）。
 * 精密化第3段（2026-12-26）: 追撃・反撃・再攻撃・二天一流、かばう・
 * パリィ・大盾・食いしばり、吸収能力、即時キュア、回復結界の適用範囲拡大。
 * 出典追加: Wiki「魔法使い／僧侶魔法一覧」「スキル発動率一覧」。
 * 精密化第4段（2026-12-26）: 蘇生系（即時蘇生・デスマーチ・活性蘇生・
 * ネクロマンサー・リザレクション・エレナの娘・瞬間蘇生・強制蘇生・黒の王）、
 * 先制／特殊攻撃（光の斬撃・招雷・熱風・アンチ・ヒーリング・絶対零度・
 * 核爆弾・アシッドブレス・先制ブレス・ターン指定魔法）、種族特効・
 * ブースト・激闘・不屈・覚醒・指揮等の戦闘中補正、ターン終了時発動順
 * （HPダメージ→回復→ステータス上昇→蘇生）、核の戦闘中効果
 * （幸せのウサギ・隠れ身・加速・シフトアップ・毒の刃）、
 * ゾーン・激昂・怒り・タフネス・トランス系のターン終了時上昇。
 * 出典追加: Wiki「スキル発動率一覧」「攻撃系スキル」「メモ帳」
 * （リザレクションの発動ターン・隠れ身の効果量・上昇系の概要）。
 *
 * 出典: Wiki「戦闘データ」https://wikiwiki.jp/guildmono2/%E6%88%A6%E9%97%98%E3%83%87%E3%83%BC%E3%82%BF
 * （2026-12-26照合）。Wikiは二次情報で、実機と食い違う場合は実機優先。
 *
 * Wiki本文で確認できた仕様はそのまま実装し、未確認部分は「近似」として
 * BATTLE_SIM_APPROXIMATIONS / BATTLE_SIM_UNIMPLEMENTED で明示する。
 * 行動速度・ブレス回避率は敵マスター照合で確定。命中・回避判定、物理・
 * 魔法・ブレスダメージ、眠り・混乱付与率、破壊魔法劣化係数、魔法回復量
 * 特殊攻撃（光の斬撃・アンチ・ヒーリング）、連続詠唱・剣と魔法、信仰は
 * Wiki画像式・本文をユーザーが色情報付きで提供した確定式（2026-12-27）。
 * 格闘攻撃の攻撃力式は calculator.ts 側で既に同形であることを確認済み
 * （素の値×才能/無能×成長＋[+◯]アップ）×格闘スキル＋変換加算、
 * 全体倍率（[◯倍]/[半減]/[◯/◯]）は最後に適用。
 * 推測値を確定仕様として扱わないこと。
 */
import { BABEL_ENEMY_MASTER, createBabelCatalogRecord } from '../data/babelCatalog';
import type { EnemyMasterRecord } from '../types/dungeon';
import type { ActionRates, PuzzleAnalysis } from '../types';

export const BATTLE_SIM_APPROXIMATIONS: string[] = [
  '行動速度は第5段で確定: 敏捷²×乱数B×速度補正スキル倍率（敵マスター254件の行動速度値範囲と全件一致で検証）。速度補正スキルの倍率合成（複数所持時の乗算）は近似',
  '命中・回避判定は確定式: 命中率=命中精度×乱数A×攻撃回数補正−回避能力×乱数A×残りHP補正(0.5×(1+残りHP/最大HP))±限界値補正（Wiki画像式をユーザーが実機仕様として確認。差が大きいと上限/下限へ張り付くのが正しい処理）。最低/最高命中率補正（命中スキル・回避スキル・敏捷20超・見切り30%/マスター40%）もWiki記載どおり',
  '物理ダメージ計算式は確定式: [{攻撃力×乱数A−防御力×(乱数A−必殺時0.5)}×初撃ボーナス+追加ダメージ×貫通耐性スキル×追加ダメージボーナス]×与ダメージ補正×(貫通耐性以外の)被ダメージ補正（Wiki画像式をユーザーが色情報付きで提供。乱数Aは攻防別々に振り、必殺時の防御乱数は下限0。初撃ボーナスは{}内が正の時のみ。隊列補正・ダメージ減衰・種族特効・必殺威力は与補正、物理耐性・必殺耐性は被補正、結界1/3・防御1/2・シールドバリア半減はその後に適用）',
  'ブレスダメージは確定式: 基本威力×ブレス威力倍率((体力²/100)×ブレス威力スキル)×乱数B×与ダメージ補正×被ダメージ補正。基本威力表Lv5=35〜Lv95=855（表内補間、Lv95超は二次近似外挿で近似明示）。HP割合で威力低下、HP99%以上で50%強烈なブレス1.8倍（先制ブレス対象外）。通常ブレスは[戦術]ファイヤー/コールド/サンダーブレス所持時のみ使用可能（ブレス威力・強化・増幅・結界・反撃等だけでは使えない。敵は敵マスターのブレス欄で判定）。使用回数は所持種類数（各種1回）から開始し、防御行動・先制ブレスで1回分回復（上限なし）。敵は敵マスターのブレス威力値を使い、敵ブレスの乱数幅が異なる可能性（Wiki要検証）は未反映。ブレス回避率は確定: (敏捷-20)×3%＋隠れ身30%',
  '魔法ダメージは確定式: [{魔法攻撃力×乱数A×呪文係数−魔法防御力×乱数A×(ニュークリア時0.5)+呪文基本値×(1+Lv/20)}×Lv制限+{魔法攻撃力×0.1+呪文基本値×(1+Lv/20)×0.2}×乱数B×(ニュークリア時1.5)]×与ダメージ補正×被ダメージ補正（乱数Aは攻防別々）。魔法の威力=(1+[±◯%]魔法威力合計/100)×[◯倍]魔法威力積×1.04^(知恵−20)（知恵20以下は等倍、Wiki基本能力値一覧）。魔力増幅（魔法使いLv15 +Lv%/マスター+Lv×1.2%）は[±◯%]側に加算。基本能力値ボーナスは力→攻撃の威力・運→必殺の威力も1.04^(値−20)、体力→攻撃に強い・精神→魔法に強いは0.96^(値−20)を被補正へ接続（敵はマスターの威力・耐性値に反映済みとして二重計上しない）',
  '呪文倍率[◯倍]呪文名は下限1倍〜上限（有効スキルの積）のランダム倍率で、対象ごとに振る。分布は上限^乱数（対数一様）で近似: 実機48Fログ（ニュークリア上限103.1倍・必殺魔法3.0倍・魔法攻撃力43938・魔法の威力9.65倍）では一様分布1+(上限−1)×乱数Bだと実機値がほぼ0パーセンタイルになり棄却、対数一様では全8体が32〜72パーセンタイルに入った。敵はマスターの呪文倍率表記（通常1.0倍）を上限とする',
  '必殺魔法は[術者Lv99]必殺魔法所持時（サイキックLv99以上・敵マスターラベル）のみ呪文攻撃で必殺判定（通常の必殺率、詠唱ごとに1回判定し全対象に適用）。必殺時は必殺威力（運ボーナス込み）を乗算し必殺耐性を被補正へ。魔法防御無視の形は未確認のため、物理必殺と同型の魔法防御力×max(0,乱数A−0.5)×(ニュークリア時0.5)で近似（実機ログでは0.5重ね掛けより僅かに近い）',
  '祝福は[僧侶Lv30]PT全員魔法威力1.5倍・マスター1.6倍（重複無効・マスター優先、所持者生存中のみ、攻撃魔法と光の斬撃/アンチ・ヒーリングに適用。回復魔法への適用は未確認のため未適用）。増幅は魔法威力増幅T5=1.6/T10=2.0/T15=3.0/T20=5.0、◯◯増幅Lv1=1.3/Lv2=2.0/Lv3=2.8、ブレス増幅Lv1=1.3/Lv2=2.0/Lv3=2.8/Lv5=3.0/Lv10=5.0/Lv20=10.0で、いずれも数字のターン開始時に発動しPT全体・永続・上位で上書き（所持者が発動ターン開始時に生存している場合のみ発動する近似）',
  '眠りは確定式: スリープクラウド=50%×(魔法攻撃力/魔法防御力)×眠り耐性、上限95%（上限値補正の詳細は未確認）。眠り攻撃=10%×min(5,行動側Lv/標的側Lv)×眠り耐性（Lv比上限5は要検証、下限有無は要調査）。複数回攻撃はヒットごとに判定し、(1−眠らない確率^Hit回数)と等価。結界が効いた攻撃は1/3',
  '混乱（精神攻撃）は確定式: X=50+(使用者精神−対象精神)×6、成功率=(X+[±◯%](個性含む))×混乱耐性。個性補正は容姿端麗[-15%]混乱に強い・誘惑に弱い[+15%]混乱に弱い等を対象側ラベルから集計。結界が効くかはWiki不明のため未適用。石化は保留で未実装',
  '破壊魔法の劣化は確定式: 劣化後=100−(100−劣化量)×(100−破壊魔法係数)/100。係数はマジックアロー1Hitあたり魔法使いLv70=3/マスター=5、それ以外の攻撃魔法6/10。魔法使いLv70未満は係数なし（劣化なし）',
  '魔法回復量特殊攻撃は確定式（光の斬撃: 係数0.60/基本値100、本体に×0.5と追加ダメージボーナス。アンチ・ヒーリング: 係数0.30/基本値50、必殺時の魔法防御力乱数−0.5と初撃ボーナス、魔法回復量別本体ボーナス表）。必殺は通常攻撃と同じ必殺率で発動し必殺威力・必殺耐性を適用、追撃可能。初撃ボーナス判定は魔法回復量−魔法防御力×3で近似',
  '連続詠唱・剣と魔法は連続行動分類として実装: 行動回数1回分で連続2回行動。剣と魔法は魔法使用率=魔法を先に使う確率（攻撃100%・魔法0%は物理→魔法使い魔法のみで僧侶魔法不使用、攻撃0%・魔法100%は魔法のみ）。連続詠唱は魔法を2回唱える（回数が無ければその分は不発）。ブレスが選ばれた場合は単独行動とする近似。賢者マスターの魔法威力+20%・秘法剣士マスターの速さ1.2倍も反映',
  '[戦術]信仰は確定仕様: 魔法使用時、精神×1.0%の確率で残り回数を消費しない（僧侶魔法・救出・即時キュアにも適用）',
  '結界Lv◯は「◯ターン目に◯枚」と解釈（Wiki本文では発動ターン・枚数の詳細未確認）',
  '敵の行動率は敵マスターに無いため推定（ブレス50%・僧侶100%・魔法50%・攻撃100%）。味方は保存ビルドの行動率設定（未設定は同じ既定値）を使う',
  'パーティヒールの「全体的に満遍なくHPが減っている場合」の条件は、生存者全員が負傷し平均残HP80%以下で近似',
  '僧侶魔法の使用条件を満たさない場合は行動を消費せず次の優先順位へ落とす解釈（Wiki本文では未明記）。優先順位はキュア>回復>バリアで、バリアは未使用時のみ・シールドバリア優先・誰か1回使えば戦闘中永続（Wiki戦闘データ）。行動回数が2回以上あれば1ターン目に両バリアを張れる。[僧侶Lv70]救出・[賢者Lv70]回復結界は職業スキルなので現職のみ有効で前職では継承されない（救出は行動回数を消費する）',
  '追撃・反撃・再攻撃の連携は、連携可否表の下の詳細文章から復元した組み合わせで実装（反撃の必殺→追撃、二天一流→無双連撃/[戦術]再攻撃、魔法反撃→魔法支援/群れ追う者、パリィ中断後は闘争心以外の再攻撃不可を含む）。反撃→反撃・魔剣術・ドラゴンスイング・光の斬撃/招雷まわりは本文に手がかりが少なく近似として繋げない',
  '割り込み行動の発動率はWiki「スキル発動率一覧」の式（力・敏捷・知恵・体力・運依存と固定値）を使う。敵はマスター原文に率が書かれている場合はその値を優先する。発動率上昇は幸せのウサギ（第4段）のみ反映し、到達者・継承者・超越者・森の民は未反映。幸せのウサギの所持者数はターン開始時点の生存者で数える近似',
  '味方の職業スキル（打ち合い・魔法支援・追撃・達人・必殺連撃・危機回避）は有効スキル一覧に無いため現職・Lv・マスター（現職=前職）から導出する。種族Lv50/99スキル（反骨精神・かばう・即時キュア等）は有効スキルにラベルがある場合（固有NPC固定・敵）のみ反映し、通常キャラの種族分は未反映',
  'かばうの発動率はWiki「60%強」を60%で近似。マジックアロー/サンダーボルトへのかばうは「5%以下・詳細不明」を5%で近似',
  'パリィ・大盾は近距離の物理攻撃を受けた時のみ発動（遠距離攻撃・魔法・ブレス・特殊攻撃では発動しない。遠近混合は遠近両用の有無に関わらず発動）。残り攻撃回数2回以上（受ける前で3回以上）、受けた1HIT目のみ、その1撃で死亡した場合は発動しない。パリィは自身が[武器]近距離攻撃を持つことが必須。成功率はWiki表から再構成（パリィ基本値10+成功率上昇%＋自身の追加ダメージ基本値×(0.25+上昇%×0.004)、基本値上限99.9%。大盾基本値30+成功率上昇%。最終成功率は基本値−攻撃側の追加ダメージ基本値×0.5、上限95%）。受け止めた1撃目のダメージは通常通り受け、残りの連続攻撃だけを中断する解釈。中断後は追撃系・再攻撃系（闘争心を除く）が続かない',
  '吸収能力の回復上限はWiki例（Lv1=24%・Lv2=28%）から20+4×Lv%と再構成。回復結界（2.0/2.4倍）は吸収能力・回復能力・全体回復にも適用する解釈（Wiki「全ての回復量」）',
  '二天一流の構え解除・連続行動中断の細部は近似（倒せなかった物理行動で解除、反応は物理/魔法/ブレスの通常行動に対してのみ）',
  '活性蘇生は「最初の即時蘇生で確実に思い出しHP全快」だけを反映。2回目以降の思い出し率・デメリットスキル無効化の詳細はWiki未確認のため未反映',
  'リザレクションの発動ターンはWiki「メモ帳」記載（Lv1=9T、Lv2=7/14T、Lv3=5/10/15T）。所持者が生存している場合のみ発動する解釈。蘇生系同士の発動順（ネクロマンサー→リザレクション→即時蘇生）は近似',
  '先制行動の発動順（敏捷順）・先制攻撃への追撃/反撃の可否は近似（追撃・反撃は繋げない）。熱風・アシッドブレス・先制ブレスは強烈なブレスにならない解釈。招雷（雷鳥）・ターン指定魔法の範囲6〜12体は9体で近似。絶対零度の範囲はブリザード範囲で近似',
  '光の斬撃の追加ダメージボーナスは同じ敵への11ヒット目以降に適用（連続ヒットの数え方は近似）。アンチ・ヒーリングの魔法回復量ボーナスはWiki表どおり本体部分に適用',
  '種族特効は敵マスターの分類（人型/魔物/不死/竜族/神魔）に対してのみ適用。味方の分類データが無いため、敵の種族特効は味方には未適用。複数の特効が重なる場合は乗算で近似',
  'ブーストはHP99%以上で物理・魔法ダメージに適用し、対応結界を全破壊する（Wiki攻撃系スキル・結界）。ブレス・光の斬撃への適用可否は未確認のため未適用',
  '激闘は職業説明「攻撃のたび+5%（マスター+6%）」を物理行動ごとに加算し、光の斬撃はWiki記載どおり倒した数×5%。上限は未確認のため無制限。指揮・単騎突撃・王者の咆哮は所持者生存中のみ有効とする解釈',
  'ゾーン・激昂・怒り・タフネス・トランス系は毎ターン終了時に上昇幅の範囲で上昇し、大幅上昇率で当たると同じ幅をもう一度加算する近似（大幅時の上昇量はWiki未確認）。累計上限99%（トランス系は無制限）。タフネスは最大HPのみ増え現在HPは増えない解釈。激昂の攻撃回数は四捨五入',
  '加速の追加ダメージ基本値+0.25/ヒットは、追加ダメージ実数値/基本値の比率を掛けて換算する近似。毒の刃は攻撃行動で最初にヒットした1撃のみ判定し、即死耐性%で減衰。幸せのウサギによる毒の刃の上昇率補正は「上昇率が低い」ため未適用',
  '隠れ身はWiki「メモ帳」記載のブレス回避+30%・必殺威力+30%を反映。エレナの娘の蘇生対象は死亡した味方の最前列で近似',
];

export const BATTLE_SIM_UNIMPLEMENTED: string[] = [
  '神獣の加護（発動ターンは味方全体の最低回避率50%。スキルデータに無く発動条件未確認のため未実装）',
  '格闘戦（パリィ・大盾・かばう・食いしばりは第3段、加速は第4段で実装）',
  '魔造生物の核はハッピーラビット／オメガのみ対応（他核は未対応）。第4段で幸せのウサギ・隠れ身・加速・シフトアップ・毒の刃の戦闘中効果を反映',
  '眠りの物理被弾時起床率（Wiki要調査）、結界が混乱確率に効くか（Wiki不明）',
  '山崩し・ドラゴンスイング・魔剣術・生贄の儀等の特殊攻撃（光の斬撃・招雷・熱風・アンチ・ヒーリング・絶対零度・核爆弾・アシッドブレス・先制ブレスは第4段で実装）',
  '石化（保留）・暴走・吸血衝動（毒の刃の即死は第4段で実装）',
  '呪文倍率ロールの正確な分布形、必殺魔法の魔法防御無視の正確な形、祝福の回復魔法への適用可否（いずれも近似として明示済み）',
  '吸精・魔力回復/魔力吸収・祈り等の呪文回数回復スキル（信仰・知の扉・防御回復・10ターン回復は反映）',
  '到達者・継承者・超越者・森の民の発動率上昇（幸せのウサギは第4段で実装）',
  '45Fエルダー軍団の称号別内訳、14F軍隊アリ増援（カタログ注記どおり未確認）',
];

/** 味方1人分の入力（保存済みビルドを calculator で解析済みのもの） */
export interface BattleAllyInput {
  name: string;
  level: number;
  /** 現職・前職の職業名（救出・回復結界等の職業スキル判定に使う） */
  classNames: string[];
  /** 現職・前職の職業系統ID（マスター判定用。未指定なら名前のみで判定） */
  mainClassId?: string;
  subClassId?: string;
  /** キャラ別行動率（未設定項目は既定50%） */
  actionRates?: ActionRates;
  /** 保存ビルドID（行動率編集の保存先。シミュレーション自体では未使用） */
  buildId?: string;
  analysis: PuzzleAnalysis;
}

/**
 * 行動率の既定値（%）。未設定キャラ・敵（推定）に使う。
 * ブレスは範囲中央の50%、僧侶魔法は条件成立時のみ発動するため100%、
 * 魔法使い魔法50%、攻撃100%（防御は攻撃率を下げた場合のみ選ばれる）。
 */
export const DEFAULT_ACTION_RATES: Required<ActionRates> = {
  breathPct: 50,
  priestPct: 100,
  magePct: 50,
  attackPct: 100,
};

/** 行動率を正規化する（0〜100%、ブレスのみ30〜70%制限） */
export function normalizeActionRates(rates?: ActionRates): Required<ActionRates> {
  const clamp = (v: number | undefined, fallback: number, lo: number, hi: number) =>
    v == null || !Number.isFinite(v) ? fallback : Math.min(hi, Math.max(lo, v));
  return {
    breathPct: clamp(rates?.breathPct, DEFAULT_ACTION_RATES.breathPct, 30, 70),
    priestPct: clamp(rates?.priestPct, DEFAULT_ACTION_RATES.priestPct, 0, 100),
    magePct: clamp(rates?.magePct, DEFAULT_ACTION_RATES.magePct, 0, 100),
    attackPct: clamp(rates?.attackPct, DEFAULT_ACTION_RATES.attackPct, 0, 100),
  };
}

export interface BattleSimOptions {
  floor: number;
  trials: number;
  seed: number;
  maxTurns?: number;
  collectLog?: boolean;
}

export interface BattleSimResult {
  floor: number;
  trials: number;
  seed: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  /** 勝率の標準誤差（%ポイント） */
  winRateStdErrPct: number;
  avgTurns: number;
  /** キャラ別死亡率（%） */
  deathRatePct: { name: string; pct: number }[];
  /** 勝利時の味方残HP割合分布（%帯ごとの回数） */
  remainingHpBuckets: { label: string; count: number }[];
  avgRemainingHpPct: number;
  enemyNames: string[];
  log: string[];
  approximations: string[];
  unimplemented: string[];
}

// ---------- 乱数（シード再現可能） ----------
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 乱数A: (40+運)%〜100%（運10以下は50%〜100%） */
function randA(rng: () => number, luk: number): number {
  const lo = luk <= 10 ? 0.5 : (40 + luk) / 100;
  return lo + rng() * (1 - lo);
}

/** 乱数B: (運-10)×2%〜100%（運10以下は0%〜100%） */
function randB(rng: () => number, luk: number): number {
  const lo = luk <= 10 ? 0 : ((luk - 10) * 2) / 100;
  return lo + rng() * (1 - lo);
}

// ---------- 戦闘員 ----------
type Side = 'ally' | 'enemy';
type BarrierKind = 'phys' | 'magic' | 'breath';

interface Combatant {
  side: Side;
  name: string;
  level: number;
  /** 隊列順（0=最前列） */
  position: number;
  maxHp: number;
  hp: number;
  atk: number;
  hit: number;
  hits: number;
  critPct: number;
  def: number;
  eva: number;
  mag: number;
  heal: number;
  mdef: number;
  additionalDamage: number;
  /** 追加ダメージ基本値（パリィ・大盾の成功率計算用） */
  additionalDamageBase: number;
  /** 被反撃率%（敵マスターの特殊耐性。100=通常、0=反撃無効相当） */
  counterResistPct: number;
  /** 二天一流の構え状態（ターン内で敵を倒すと構え直す） */
  nitenStance: boolean;
  atkPower: number;
  critPower: number;
  magPower: number;
  /** 呪文倍率[◯倍]呪文名の上限（呪文名→上限倍率。ロールは1〜上限） */
  spellMultCaps: Record<string, number>;
  /** [術者Lv99]必殺魔法（呪文攻撃で必殺が発動する） */
  critMagic: boolean;
  physResist: number; // 倍率（1=等倍）
  /** 貫通耐性スキル倍率（追加ダメージ部分にのみ掛かる。1=等倍、0=無効） */
  pierceResist: number;
  /** 必殺耐性倍率（必殺時の被ダメージ補正。1=等倍） */
  critResist: number;
  magicResist: number;
  breathResist: number;
  /** 個別魔法耐性（呪文名→倍率） */
  spellResist: Record<string, number>;
  sleepResistPct: number; // 耐性%（100=無効寄り。敵マスター表記は被付与率%）
  confusionResistPct: number;
  instantDeathResistPct: number;
  base: { str: number; wis: number; spr: number; vit: number; agi: number; luk: number };
  skills: string[];
  mageSpells: string[];
  priestSpells: string[];
  spellUses: Record<string, number>;
  spellUseCaps: Record<string, number>;
  /** 劣化%（防御力・魔法防御力・回避能力がこの割合だけ減少） */
  degradationPct: number;
  breathKinds: number;
  breathUses: number;
  breathPower: number;
  actionsPerTurn: number;
  speedMult: number;
  melee: boolean;
  ranged: boolean;
  bothUse: boolean;
  meleeApt: boolean;
  rangedApt: boolean;
  sleepAttack: boolean;
  mentalAttack: boolean;
  /** [秘法剣士Lv30]剣と魔法（連続行動: 物理＋魔法） */
  swordMagic: boolean;
  /** [賢者Lv30]連続詠唱（連続行動: 魔法×2） */
  continuousCast: boolean;
  /** 破壊魔法: null=なし（魔法使いLv70未満）、false=Lv70、true=マスターLv70 */
  destructionMaster: boolean | null;
  rescue: boolean;
  defending: boolean;
  asleep: boolean;
  confused: boolean;
  shieldBarrier: boolean;
  magicBarrier: boolean;
  attackUp: boolean;
  /** 行動率（正規化済み） */
  rates: Required<ActionRates>;
  /** 救出が必ず発動するか（僧侶マスターLv70）。falseは僧侶魔法使用率で判定 */
  rescueGuaranteed: boolean;
  /** 回復結界の回復量倍率（賢者Lv70=2.0/マスター2.4。無ければ1） */
  healBarrierValue: number;
  /** このターン残り行動回数（救出消費判定用） */
  actionsLeft: number;
  /** 種族分類（敵マスターの人型/魔物/不死/竜族/神魔。味方は未設定） */
  category: string;
  /** 激昂補正前の攻撃回数 */
  baseHits: number;
  /** 加速の累計ヒット数（[機械Lv50]加速） */
  accelHits: number;
  /** ターン終了時上昇の累計%（ゾーン=命中/回避、激昂=攻撃回数/速度、
   *  タフネス=最大HP、怒り=攻撃/防御、トランス=魔法攻撃/速度） */
  buffZone: number;
  buffGekkou: number;
  buffTough: number;
  buffAnger: number;
  buffTrance: number;
  /** 激闘値%（[剣士Lv70]激闘） */
  gekitouPct: number;
  /** このターン覚醒しているか（[魔族Lv99]覚醒、攻撃威力2.0倍） */
  awakened: boolean;
  /** このターン王者の咆哮が発動しているか（PT全体攻撃1.6倍） */
  roarActive: boolean;
  /** 幸せのウサギ所持の味方の数（自分以外。発動率上昇判定用） */
  rabbitBoosts: number;
  /** [戦術]強制蘇生を使ったか（戦闘中1回だけ即時蘇生100%） */
  forcedReviveUsed: boolean;
  /** 最初の即時蘇生を終えたか（活性蘇生の確定思い出し判定用） */
  instantReviveDone: boolean;
  /** タフネス補正前の最大HP */
  baseMaxHp: number;
  actedThisTurn: boolean;
  deadAtTurnStart: boolean;
  deathCounted: boolean;
}

const MAGE_SPELLS: Record<string, { coef: number; base: number | ((lv: number) => number); range: (lv: number) => number; element: string }> = {
  マジックアロー: { coef: 0.8, base: 50, range: () => 3, element: '魔矢' },
  ファイヤーボール: { coef: 0.5, base: 50, range: (lv) => Math.floor(6 + lv / 12), element: '火炎' },
  ブリザード: {
    coef: 0.15,
    base: (lv) => (lv <= 50 ? 50 + lv : lv <= 100 ? 100 + (lv - 50) * 2 : 200),
    range: (lv) => Math.floor(8 + lv / 8),
    element: '吹雪',
  },
  サンダーボルト: { coef: 1.5, base: 100, range: () => 1, element: '稲妻' },
  ニュークリア: { coef: 0.25, base: 150, range: (lv) => Math.floor(15 + lv / 4), element: '核撃' },
};

function lvLimit(lv: number): number {
  if (lv <= 5) return 0.282;
  if (lv <= 10) return 0.422;
  if (lv <= 15) return 0.63;
  if (lv <= 20) return 0.758;
  if (lv <= 25) return 0.91;
  return 1;
}

/**
 * 基本能力値21以上ボーナス（Wiki「基本能力値一覧」確定）:
 * 力→攻撃の威力・知恵→魔法の威力・運→必殺の威力は 1.04^(値−20)、
 * 体力→攻撃に強い・精神→魔法に強いは 0.96^(値−20)。値20以下は等倍。
 * 敵はマスターの威力・耐性値に反映済みのため味方のみに適用する。
 */
function basePowerBonus(v: number): number {
  return v > 20 ? Math.pow(1.04, v - 20) : 1;
}
function baseResistBonus(v: number): number {
  return v > 20 ? Math.pow(0.96, v - 20) : 1;
}

/**
 * 威力倍率 = (1+[±◯%]◯◯威力の増減 合計/100) × [◯倍]◯◯威力の積。
 * 有効スキルラベルから集計する（calculator の ampPct は両者を%換算で
 * 混ぜているため、表示集計とは別にここで分離する）。
 */
function powerFromSkills(
  activeSkills: { label: string; group: string }[],
  group: string,
  name: string,
  extraPct = 0
): number {
  let pct = extraPct;
  let mult = 1;
  for (const sk of activeSkills) {
    if (sk.group !== group) continue;
    const pctMatch = sk.label.match(
      new RegExp(`^\\[([+-]?\\d+(?:\\.\\d+)?)%\\]${name}(?:の増減\\(%\\))?$`)
    );
    if (pctMatch) {
      pct += Number(pctMatch[1]);
      continue;
    }
    const multMatch = sk.label.match(new RegExp(`^\\[(\\d+(?:\\.\\d+)?)倍\\]${name}$`));
    if (multMatch) mult *= Number(multMatch[1]);
  }
  return (1 + pct / 100) * mult;
}

/** 呪文倍率[◯倍]呪文名の上限（有効スキルの積。装備画面表示と同値になる想定） */
function spellMultCapsFromSkills(skills: string[]): Record<string, number> {
  const caps: Record<string, number> = {};
  for (const spell of Object.keys(MAGE_SPELLS)) {
    let cap = 1;
    for (const label of skills) {
      const m = label.match(new RegExp(`^\\[(\\d+(?:\\.\\d+)?)倍\\]${spell}$`));
      if (m) cap *= Number(m[1]);
    }
    if (cap !== 1) caps[spell] = cap;
  }
  return caps;
}

/**
 * 呪文倍率ロール: 下限1倍〜上限のランダム倍率（対象ごとに振る）。
 * 分布は上限^乱数（対数一様）の近似。実機48Fログ（上限103.1倍）では
 * 一様分布だと実機値がほぼ0パーセンタイルになり、対数一様で全8体が
 * 32〜72パーセンタイルに入ったためこちらを採用する。
 */
function spellMultRoll(st: BattleState, actor: Combatant, spell: string): number {
  const cap = actor.spellMultCaps[spell] ?? 1;
  return cap > 1 ? Math.pow(cap, st.rng()) : 1;
}

/** [僧侶Lv30]祝福: PT全員魔法威力1.5倍・マスター1.6倍（所持者生存中のみ） */
function blessingMult(st: BattleState, actor: Combatant): number {
  let mult = 1;
  for (const c of alive(sideList(st, actor.side))) {
    if (hasBaseSkill(c, '祝福')) {
      mult = Math.max(mult, isMasterSkill(c, '祝福') ? 1.6 : 1.5);
    }
  }
  return mult;
}

function hasSkill(c: Combatant, needle: string): boolean {
  return c.skills.some((s) => s.includes(needle));
}

/**
 * 割り込みスキル本体のラベル（[剣士Lv15]打ち合い・[戦術]再攻撃等）。
 * [x1.5]打ち合い・[1.5倍]反撃適正・[+8%]殺意のような倍率/加算ラベルは本体ではない。
 */
const baseSkillCache = new WeakMap<Combatant, Map<string, string | undefined>>();
function baseSkillLabel(c: Combatant, name: string): string | undefined {
  let cache = baseSkillCache.get(c);
  if (!cache) {
    cache = new Map();
    baseSkillCache.set(c, cache);
  }
  if (!cache.has(name)) {
    cache.set(
      name,
      c.skills.find((s) => new RegExp(`^\\[(?:戦術|[^\\]]*Lv\\d+)\\]${name}`).test(s))
    );
  }
  return cache.get(name);
}

function hasBaseSkill(c: Combatant, name: string): boolean {
  return baseSkillLabel(c, name) != null;
}

function isMasterSkill(c: Combatant, name: string): boolean {
  return (baseSkillLabel(c, name) ?? '').includes('マスター');
}

/**
 * 割り込みスキルの発動率%（Wiki「スキル発動率一覧」）。
 * 敵マスター原文に率が併記されている場合はその値を優先する。
 * 式で求める場合は [+◯%]加算 → [x◯]/[◯倍]適正・補正の乗算を適用し80%で頭打ち
 * （魔法支援・危機回避・殺意等でWiki明記の上限80%を共通近似とする）。
 */
function skillRate(c: Combatant, name: string, formula: (c: Combatant) => number): number {
  const label = baseSkillLabel(c, name);
  if (!label) return 0;
  const embedded = label.match(new RegExp(`${name}\\((\\d+(?:\\.\\d+)?)[%％]\\)`));
  if (embedded) return Number(embedded[1]);
  let rate = formula(c);
  for (const s of c.skills) {
    const add = s.match(new RegExp(`^\\[\\+(\\d+(?:\\.\\d+)?)%\\]${name}$`));
    if (add) rate += Number(add[1]);
  }
  for (const s of c.skills) {
    const mul =
      s.match(new RegExp(`^\\[x(\\d+(?:\\.\\d+)?)\\]${name}$`)) ??
      s.match(new RegExp(`^\\[(\\d+(?:\\.\\d+)?)倍\\]${name}(?:適正|補正)$`));
    if (mul) rate *= Number(mul[1]);
  }
  // [月兎Lv99]幸せのウサギ: 自分以外のPTメンバー数だけ発動率上昇判定。
  // 補正後 = 率+(100-率)x0.06（率10%未満は係数半分の0.03。Wiki発動率一覧の表）
  for (let i = 0; i < c.rabbitBoosts; i++) {
    rate += (100 - rate) * (rate < 10 ? 0.03 : 0.06);
  }
  return Math.min(80, Math.max(0, rate));
}

/** 割り込み物理攻撃が可能か（攻撃行動率0%では発動しない。Wiki追撃・反撃・再攻撃） */
function canInterrupt(c: Combatant): boolean {
  return c.hp > 0 && !c.asleep && c.rates.attackPct > 0;
}

/** 基本能力値の合計（発動率式用） */
function baseSum(c: Combatant): number {
  const b = c.base;
  return b.str + b.wis + b.spr + b.vit + b.agi + b.luk;
}

/** 大幅上昇率などの最低保証（計算上0%以下は0.1%） */
function bigRiseRate(raw: number): number {
  return raw <= 0 ? 0.1 : raw;
}

/**
 * 種族特効倍率（Wiki攻撃系スキル）。
 * [◯倍]◯◯に特効 / [Lv倍]◯◯に特効（Lv×0.01倍）。
 * 対象の分類が不明（味方）な場合は等倍。
 */
function tokkoMult(actor: Combatant, target: Combatant): number {
  if (!target.category) return 1;
  let mult = 1;
  for (const s of actor.skills) {
    const m = s.match(/^\[(\d+(?:\.\d+)?)倍\](人型|魔物|不死|竜族|神魔)に特効/);
    if (m && m[2] === target.category) mult *= Number(m[1]);
    const lv = s.match(/^\[Lv倍\](人型|魔物|不死|竜族|神魔)に特効/);
    if (lv && lv[1] === target.category) mult *= actor.level * 0.01;
  }
  return mult;
}

/**
 * [秘法剣士Lv15]ブースト: HP99%以上で物理・魔法ダメージが
 * (20+運x3)%〜200%（運10以下は50%〜200%）に変動する独自乱数。
 * マスターは範囲全体が1.2倍。敵マスター原文の下限表記があれば優先する。
 * ブーストが乗った攻撃は対応結界を全て破壊し軽減も受けない（Wiki結界）。
 */
function boostRoll(
  st: BattleState,
  actor: Combatant
): { mult: number; active: boolean } {
  const label = actor.skills.find((s) => /ブースト/.test(s) && /^\[/.test(s));
  if (!label || actor.hp < actor.maxHp * 0.99) return { mult: 1, active: false };
  const master = label.includes('マスター');
  const embeddedLo = label.match(/下限(\d+(?:\.\d+)?)%/);
  const lo = embeddedLo
    ? Number(embeddedLo[1]) / 100
    : ((actor.base.luk <= 10 ? 50 : 20 + actor.base.luk * 3) / 100) * (master ? 1.2 : 1);
  const hi = master ? 2.4 : 2;
  return { mult: lo + st.rng() * (hi - lo), active: true };
}

/** 指揮・単騎突撃・王者の咆哮のPT全体攻撃補正（所持者生存中のみ） */
function partyCommandMult(st: BattleState, actor: Combatant): number {
  let mult = 1;
  for (const c of alive(sideList(st, actor.side))) {
    if (hasBaseSkill(c, '指揮')) {
      mult = Math.max(mult, isMasterSkill(c, '指揮') ? 1.5 : 1.4);
    }
    if (hasSkill(c, '単騎突撃')) mult = Math.max(mult, 1.3);
    if (c.roarActive) mult = Math.max(mult, 1.6);
  }
  return mult;
}

/** [侍Lv30]不屈: HP最大で1.0倍、HP1で2.5倍（マスター3.0倍）の直線 */
function fukutsuMult(actor: Combatant): number {
  if (!hasBaseSkill(actor, '不屈')) return 1;
  const cap = isMasterSkill(actor, '不屈') ? 3 : 2.5;
  const ratio = actor.maxHp > 1 ? (actor.hp - 1) / (actor.maxHp - 1) : 1;
  return 1 + (cap - 1) * (1 - Math.min(1, Math.max(0, ratio)));
}

/** 戦闘中補正の共通倍率（指揮・覚醒・不屈・激闘） */
function battleBuffMult(st: BattleState, actor: Combatant): number {
  return (
    partyCommandMult(st, actor) *
    (actor.awakened && hasBaseSkill(actor, '覚醒') ? 2 : 1) *
    fukutsuMult(actor) *
    (1 + actor.gekitouPct / 100)
  );
}

/** 激昂補正後の攻撃回数 */
function effectiveHits(c: Combatant): number {
  return Math.max(1, Math.round(c.baseHits * (1 + c.buffGekkou / 100)));
}

/** 加速による命中精度倍率（加速100未満+0.5%/ヒット、100〜999+0.3%、1000以上+0.1%） */
function accelHitMult(c: Combatant): number {
  const n = c.accelHits;
  if (n <= 0 || !hasBaseSkill(c, '加速')) return 1;
  const seg = (count: number, rate: number) => Math.pow(1 + rate, Math.max(0, count));
  return seg(Math.min(n, 100), 0.005) * seg(Math.min(Math.max(n - 100, 0), 900), 0.003) * seg(Math.max(n - 1000, 0), 0.001);
}

function speedMultFromSkills(skills: string[]): number {
  let m = 1;
  if (skills.some((s) => s.includes('高速行動'))) m *= 2;
  if (skills.some((s) => s.includes('先制攻撃'))) m *= 1.5;
  if (skills.some((s) => s.includes('待機攻撃'))) m *= 2 / 3;
  if (skills.some((s) => s.includes('鈍足行動'))) m *= 0.5;
  return m;
}

/** 敵マスターの特殊スキル原文から、伝説時点で有効なスキルラベルを抽出（恐ろしい以上は除外） */
function parseEnemySkills(master: EnemyMasterRecord): string[] {
  const labels: string[] = [];
  for (const segment of master.specialSkills.split('/')) {
    if (segment.includes('恐ろしい以上')) continue;
    for (const m of segment.matchAll(/\[([^\]]+)\]([^\s、/]+)/g)) {
      labels.push(`[${m[1]}]${m[2]}`);
    }
  }
  return labels;
}

function parseResistPct(text: string, key: string): number | null {
  // 敵マスターの耐性表記は全角「：」と半角「: 」が混在する。無効は0%
  if (new RegExp(`${key}[:：]\\s*無効`).test(text)) return 0;
  const m = text.match(new RegExp(`${key}[:：]\\s*([\\d.]+)%`));
  return m ? Number(m[1]) : null;
}

function parseSpellUses(spellsText: string, names: string[]): { known: string[]; uses: Record<string, number> } {
  const known: string[] = [];
  const uses: Record<string, number> = {};
  for (const name of names) {
    const idx = spellsText.indexOf(name);
    if (idx < 0) continue;
    known.push(name);
    const rest = spellsText.slice(idx + name.length, idx + name.length + 12);
    const m = rest.match(/(\d+)回/);
    uses[name] = m ? Number(m[1]) : 1;
  }
  return { known, uses };
}

const ALL_MAGE = [...Object.keys(MAGE_SPELLS), 'スリープクラウド', 'アタックアップ'];
const ALL_PRIEST = ['ヒール', 'ヒールプラス', 'フルヒール', 'パーティヒール', 'キュア', 'シールドバリア', 'マジックバリア'];

/** 魔法使い魔法（魔法Lv順）。習得Lvは 1+3×(魔法Lv-1) */
export const MAGE_SPELL_ORDER = [
  'マジックアロー', 'スリープクラウド', 'ファイヤーボール', 'ブリザード',
  'アタックアップ', 'サンダーボルト', 'ニュークリア',
];
/** 僧侶魔法（魔法Lv順）。習得Lvは 1+3×(魔法Lv-1) */
export const PRIEST_SPELL_ORDER = [
  'ヒール', 'シールドバリア', 'キュア', 'ヒールプラス',
  'マジックバリア', 'フルヒール', 'パーティヒール',
];

/**
 * 有効スキルから習得魔法と使用回数を導出する（Wiki「魔法使い／僧侶魔法一覧」）。
 * - [Lv◯]魔法使い魔法/[Lv◯]僧侶魔法: 魔法Lv◯以下を、キャラLvが習得Lv
 *   （1,4,7,10,13,16,19）に達したものだけ習得
 * - [習得]呪文名: キャラLv無関係に習得
 * - [忘却]呪文名: 習得していても使用しない
 * - [◯回]呪文名: 初期使用回数と上限を◯回に（複数あれば最大値）
 * バリア/アタックアップは回数の概念が無いため上限1として扱う（再使用は条件側で防止）。
 */
export function deriveSpells(
  skills: string[],
  level: number
): { mageSpells: string[]; priestSpells: string[]; spellUses: Record<string, number> } {
  const maxMagicLv = (kind: string) => {
    let max = 0;
    for (const label of skills) {
      const m = label.match(new RegExp(`\\[Lv(\\d+)\\]${kind}`));
      if (m) max = Math.max(max, Number(m[1]));
    }
    return max;
  };
  const learned = (order: string[], kind: string) => {
    const cap = maxMagicLv(kind);
    return order.filter((name, i) => {
      if (skills.some((x) => x.includes(`[忘却]${name}`))) return false;
      if (skills.some((x) => x.includes(`[習得]${name}`))) return true;
      return i + 1 <= cap && level >= 1 + 3 * i;
    });
  };
  const mageSpells = learned(MAGE_SPELL_ORDER, '魔法使い魔法');
  const priestSpells = learned(PRIEST_SPELL_ORDER, '僧侶魔法');
  const spellUses: Record<string, number> = {};
  for (const name of [...mageSpells, ...priestSpells]) {
    let uses = 1;
    for (const label of skills) {
      const m = label.match(new RegExp(`\\[(\\d+)回\\]${name}`));
      if (m) uses = Math.max(uses, Number(m[1]));
    }
    spellUses[name] = uses;
  }
  return { mageSpells, priestSpells, spellUses };
}

function attackMethodFlags(skills: string[]): { melee: boolean; ranged: boolean; bothUse: boolean } {
  const has = (needle: string) =>
    skills.some((s) => s.includes(needle) && !s.includes('適正'));
  return {
    melee: has('近距離攻撃'),
    ranged: has('遠距離攻撃'),
    bothUse: skills.some((s) => s.includes('遠近両用')),
  };
}

/** 通常ブレスを使えるようになるスキル（Wiki戦闘データ: この3種のみ） */
const BREATH_SKILL_NAMES = ['ファイヤーブレス', 'コールドブレス', 'サンダーブレス'];

/** ブレス基本威力（Wiki表: Lv5=35〜Lv95=855。表外は補間/外挿近似） */
function breathBasePower(level: number): number {
  const table: [number, number][] = [
    [5, 35], [15, 75], [25, 135], [35, 200], [45, 280],
    [55, 370], [65, 475], [75, 585], [85, 715], [95, 855],
  ];
  if (level <= table[0][0]) return table[0][1] * (level / table[0][0]);
  for (let i = 1; i < table.length; i++) {
    if (level <= table[i][0]) {
      const [lv0, v0] = table[i - 1];
      const [lv1, v1] = table[i];
      return v0 + ((v1 - v0) * (level - lv0)) / (lv1 - lv0);
    }
  }
  // Lv95超は表への二次近似で外挿（要検証）
  return 0.0597 * level * level + 3.14 * level + 17.1;
}

function enemyCombatant(master: EnemyMasterRecord, position: number, suffix: string): Combatant {
  const lg = master.legendary;
  const skills = parseEnemySkills(master);
  const mage = parseSpellUses(master.spells, ALL_MAGE);
  const priest = parseSpellUses(master.spells, ALL_PRIEST);
  // 敵は敵マスターのブレス欄（例: 炎氷雷(3種)）で判定。空欄=ブレス系
  // スキルなしで通常ブレスは使えない（ブレス威力値だけでは使えない）
  const breathKinds = master.breath ? Number(master.breath.match(/(\d+)種/)?.[1] ?? 1) : 0;
  const spellResist: Record<string, number> = {};
  for (const el of ['魔矢', '火炎', '吹雪', '稲妻', '核撃']) {
    const v = parseResistPct(master.resistances, el);
    if (v != null) spellResist[el] = v / 100;
  }
  return {
    side: 'enemy',
    name: master.name + suffix,
    level: lg.lv ?? 1,
    position,
    maxHp: lg.hp ?? 1,
    hp: lg.hp ?? 1,
    atk: lg.atk ?? 0,
    hit: lg.hit ?? 0,
    hits: Math.max(1, Math.round(lg.hits ?? 1)),
    critPct: lg.critPct ?? 0,
    def: lg.def ?? 0,
    eva: lg.eva ?? 0,
    mag: lg.mag ?? 0,
    heal: lg.heal ?? 0,
    mdef: lg.mdef ?? 0,
    additionalDamage: lg.additionalDamage ?? 0,
    additionalDamageBase: lg.additionalDamageBase ?? 0,
    counterResistPct: parseResistPct(master.resistances, '被反撃率') ?? 100,
    nitenStance: false,
    atkPower: lg.atkPower ?? 1,
    critPower: lg.critPower ?? 1,
    magPower: lg.magPower ?? 1,
    // 敵の呪文倍率上限はマスター表記（例: ニュークリア：1回、1.0倍）から。
    // 威力・耐性値は基本能力値ボーナス込みの詳細データのため追加しない
    spellMultCaps: Object.fromEntries(
      Object.keys(MAGE_SPELLS).flatMap((spell) => {
        const m = master.spells.match(new RegExp(`${spell}：\\d+回、(\\d+(?:\\.\\d+)?)倍`));
        return m && Number(m[1]) !== 1 ? [[spell, Number(m[1])]] : [];
      })
    ),
    critMagic: skills.some((x) => x.includes('必殺魔法')),
    physResist: (lg.physResistPct ?? 100) / 100,
    pierceResist: (parseResistPct(master.resistances, '貫通耐性') ?? 100) / 100,
    critResist: (parseResistPct(master.resistances, '必殺耐性') ?? 100) / 100,
    magicResist: (lg.magicResistPct ?? 100) / 100,
    breathResist: (parseResistPct(master.resistances, 'ブレス耐性') ?? 100) / 100,
    spellResist,
    sleepResistPct: parseResistPct(master.resistances, '眠り耐性') ?? 100,
    confusionResistPct: parseResistPct(master.resistances, '混乱耐性') ?? 100,
    instantDeathResistPct: parseResistPct(master.resistances, '即死耐性') ?? 100,
    base: {
      str: master.baseStats.str ?? 10,
      wis: master.baseStats.wis ?? 10,
      spr: master.baseStats.spr ?? 10,
      vit: master.baseStats.vit ?? 10,
      agi: master.baseStats.agi ?? 10,
      luk: master.baseStats.luk ?? 10,
    },
    skills,
    mageSpells: mage.known,
    priestSpells: priest.known,
    spellUses: { ...mage.uses, ...priest.uses },
    spellUseCaps: { ...mage.uses, ...priest.uses },
    degradationPct: 0,
    breathKinds,
    breathUses: breathKinds,
    // ブレス反撃用に、マスター値が無い敵は味方と同じ基本威力式で近似する
    breathPower:
      master.breathPower ??
      breathBasePower(lg.lv ?? 1) * Math.pow((master.baseStats.vit ?? 10) / 10, 2),
    actionsPerTurn: skills.some((s) => s.includes('3回行動'))
      ? 3
      : skills.some((s) => s.includes('2回行動') || s.includes('連続行動'))
        ? 2
        : 1,
    speedMult: speedMultFromSkills(skills),
    ...attackMethodFlags(skills),
    meleeApt: skills.some((s) => s.includes('近距離攻撃適正')),
    rangedApt: skills.some((s) => s.includes('遠距離攻撃適正')),
    sleepAttack: skills.some((s) => s.includes('眠り攻撃')),
    mentalAttack: skills.some((s) => s.includes('精神攻撃')),
    swordMagic: skills.some((s) => s.includes('剣と魔法')),
    continuousCast: skills.some((s) => s.includes('連続詠唱')),
    destructionMaster: skills.some((s) => s.includes('破壊魔法'))
      ? skills.some((s) => s.includes('破壊魔法') && s.includes('マスター'))
      : null,
    rescue: skills.some((s) => s.includes('救出')),
    defending: false,
    asleep: false,
    confused: false,
    shieldBarrier: false,
    magicBarrier: false,
    attackUp: false,
    // 敵の行動率はマスターに無いため推定（既定値）
    rates: { ...DEFAULT_ACTION_RATES },
    rescueGuaranteed: false,
    healBarrierValue: skills.some((x) => x.includes('回復結界')) ? 2 : 1,
    actionsLeft: 0,
    actedThisTurn: false,
    deadAtTurnStart: false,
    deathCounted: false,
    category: master.race,
    baseHits: Math.max(1, Math.round(lg.hits ?? 1)),
    accelHits: 0,
    buffZone: 0,
    buffGekkou: 0,
    buffTough: 0,
    buffAnger: 0,
    buffTrance: 0,
    gekitouPct: 0,
    awakened: false,
    roarActive: false,
    rabbitBoosts: 0,
    forcedReviveUsed: false,
    instantReviveDone: false,
    baseMaxHp: lg.hp ?? 1,
  };
}

function allyCombatant(input: BattleAllyInput, position: number): Combatant {
  const a = input.analysis;
  const s = a.stats;
  const skills = a.activeSkills.map((o) => o.label);
  // 職業スキルLv15/30/70は有効スキル一覧に無いため現職・Lvから導出する
  // （前職の職業スキルは継承されない。マスターは現職=前職のとき）
  const isMasterClass =
    input.mainClassId != null && input.mainClassId === input.subClassId;
  const jobSkill = (lv: number, normal: string, master: string) => {
    if (input.level >= lv) skills.push(isMasterClass ? master : normal);
  };
  if (input.mainClassId === 'swordsman') {
    jobSkill(15, '[剣士Lv15]打ち合い', '[剣士マスターLv15]打ち合い');
    jobSkill(30, '[剣士Lv30]魔法支援', '[剣士マスターLv30]魔法支援');
  } else if (input.mainClassId === 'hunter') {
    jobSkill(15, '[狩人Lv15]追撃', '[狩人マスターLv15]追撃');
  } else if (input.mainClassId === 'ninja') {
    jobSkill(30, '[忍者Lv30]達人', '[忍者マスターLv30]達人');
    jobSkill(70, '[忍者Lv70]必殺連撃', '[忍者マスターLv70]必殺連撃');
  } else if (input.mainClassId === 'thief') {
    jobSkill(70, '[盗賊Lv70]危機回避', '[盗賊マスターLv70]危機回避');
  }
  // 第4段: ブースト・激闘・不屈・指揮も現職・Lvから導出する
  if (input.mainClassId === 'spellsword') {
    jobSkill(15, '[秘法剣士Lv15]ブースト', '[秘法剣士マスターLv15]ブースト');
  } else if (input.mainClassId === 'swordsman') {
    jobSkill(70, '[剣士Lv70]激闘', '[剣士マスターLv70]激闘');
  } else if (input.mainClassId === 'samurai') {
    jobSkill(30, '[侍Lv30]不屈', '[侍マスターLv30]不屈');
  } else if (input.mainClassId === 'lord') {
    jobSkill(30, '[君主Lv30]指揮', '[君主マスターLv30]指揮');
  }
  // 確定式一式: 破壊魔法・魔力増幅・剣と魔法・連続詠唱も現職・Lvから導出
  if (input.mainClassId === 'mage') {
    jobSkill(15, '[魔法使いLv15]魔力増幅', '[魔法使いマスターLv15]魔力増幅');
    jobSkill(70, '[魔法使いLv70]破壊魔法', '[魔法使いマスターLv70]破壊魔法');
  } else if (input.mainClassId === 'spellsword') {
    jobSkill(30, '[秘法剣士Lv30]剣と魔法', '[秘法剣士マスターLv30]剣と魔法');
  } else if (input.mainClassId === 'sage') {
    jobSkill(30, '[賢者Lv30]連続詠唱', '[賢者マスターLv30]連続詠唱');
  } else if (input.mainClassId === 'priest') {
    jobSkill(30, '[僧侶Lv30]祝福', '[僧侶マスターLv30]祝福');
  }
  const { mageSpells, priestSpells, spellUses } = deriveSpells(skills, input.level);
  // ブレス攻撃は[戦術]ファイヤー/コールド/サンダーブレス所持時のみ可能
  // （Wiki戦闘データ「ブレス攻撃概要」）。ブレス威力・強化・増幅・結界・
  // 反撃・先制/アシッドブレス等だけでは通常ブレスは使えない。
  // 種類数=所持している3種のうち何種か（戦闘開始時の使用回数も各種1回）
  const breathKinds = BREATH_SKILL_NAMES.filter((name) =>
    skills.some((x) => x.includes(name))
  ).length;
  // ブレス威力: 本文の基本威力表（Lv別）× 体力倍率(体力/10)² × (1+ブレス威力%/100)
  // ブレス反撃でも使うため、ブレス所持の有無によらず威力を保持する
  const breathPower =
    breathBasePower(input.level) * Math.pow(s.vit / 10, 2) * (1 + a.breathAmpPct / 100);
  const cut = (needle: string) => {
    let pct = 0;
    for (const label of skills) {
      const m = label.match(new RegExp(`\\[-(\\d+(?:\\.\\d+)?)%\\]${needle}`));
      if (m) pct += Number(m[1]);
    }
    return Math.max(0.01, 1 - pct / 100);
  };
  const strong = (needle: string) => {
    let mult = 1;
    for (const label of skills) {
      const m = label.match(new RegExp(`\\[(\\d+)\\/(\\d+)\\]${needle}`));
      if (m) mult *= Number(m[1]) / Number(m[2]);
      if (label.includes(`[弱点]${needle}`)) mult *= 2;
    }
    return mult;
  };
  const spellResist: Record<string, number> = {};
  const spellNames: Record<string, string> = {
    マジックアロー: '魔矢',
    ファイヤーボール: '火炎',
    ブリザード: '吹雪',
    サンダーボルト: '稲妻',
    ニュークリア: '核撃',
  };
  for (const [spell, el] of Object.entries(spellNames)) {
    let mult = 1;
    if (skills.some((x) => x.includes(`[抵抗]${spell}`))) mult *= 2 / 3;
    if (skills.some((x) => x.includes(`[耐性]${spell}`))) mult *= 1 / 3;
    if (skills.some((x) => x.includes(`[弱点]${spell}`))) mult *= 2;
    spellResist[el] = mult;
  }
  const statusResist = (needle: string) => {
    if (skills.some((x) => x.includes(`${needle}無効`))) return 0;
    let pct = 100;
    for (const label of skills) {
      const m = label.match(new RegExp(`\\[(\\d+)\\/(\\d+)\\]${needle}`));
      if (m) pct *= Number(m[1]) / Number(m[2]);
      // [◯倍]◯◯に弱い（例: [2倍]眠りに弱い）は被付与率が◯倍
      const weak = label.match(new RegExp(`\\[(\\d+(?:\\.\\d+)?)倍\\]${needle}に弱い`));
      if (weak) pct *= Number(weak[1]);
    }
    return pct;
  };
  // 威力倍率（Wiki確定）: (1+[±◯%]威力の増減 合計/100)×[◯倍]威力の積
  // ×基本能力値ボーナス1.04^(値−20)。魔力増幅（魔法使いLv15: +Lv%/
  // マスター+Lv×1.2%）と賢者マスター連続詠唱+20%は[±◯%]側に加算する。
  // 侍Lv70剣豪の必殺威力+20%/マスター+30%も[±◯%]側
  const magExtraPct =
    (input.mainClassId === 'mage' && input.level >= 15
      ? input.level * (isMasterClass ? 1.2 : 1)
      : 0) +
    (input.mainClassId === 'sage' && isMasterClass && input.level >= 30 ? 20 : 0);
  const magPower =
    powerFromSkills(a.activeSkills, 'magAmp', '魔法威力', magExtraPct) *
    basePowerBonus(s.wis);
  const atkPower =
    powerFromSkills(a.activeSkills, 'atkAmp', '攻撃威力') * basePowerBonus(s.str);
  const critExtraPct =
    input.mainClassId === 'samurai' && input.level >= 70
      ? isMasterClass
        ? 30
        : 20
      : 0;
  const critPower =
    powerFromSkills(a.activeSkills, 'critAmp', '必殺威力', critExtraPct) *
    basePowerBonus(s.luk);
  return {
    side: 'ally',
    name: input.name,
    level: input.level,
    position,
    maxHp: Math.max(1, Math.round(s.hp)),
    hp: Math.max(1, Math.round(s.hp)),
    atk: s.atk,
    hit: s.hitPct,
    hits: Math.max(1, Math.round(s.hits)),
    critPct: s.critPct,
    def: s.def,
    eva: s.eva,
    mag: s.mag,
    heal: s.heal,
    mdef: s.mdef,
    additionalDamage: a.additionalDamage.final,
    additionalDamageBase: a.additionalDamage.base,
    counterResistPct: 100,
    nitenStance: false,
    atkPower,
    critPower,
    magPower,
    spellMultCaps: spellMultCapsFromSkills(skills),
    // [術者Lv99]必殺魔法はサイキックの種族Lv99スキル（ラベルがある場合も有効）
    critMagic:
      skills.some((x) => x.includes('必殺魔法')) ||
      (a.character.raceName === 'サイキック' && input.level >= 99),
    // 体力→攻撃に強い 0.96^(体力−20) を被補正へ
    physResist:
      Math.max(0.01, 1 - a.physCutPct / 100) *
      strong('攻撃に強い') *
      baseResistBonus(s.vit),
    pierceResist:
      strong('貫通防御') * (skills.some((x) => x.includes('[弱点]貫通に弱い')) ? 2 : 1),
    critResist: strong('クリティカル・ガード'),
    // 精神→魔法に強い 0.96^(精神−20) を被補正へ
    magicResist: cut('魔法ダメージ軽減') * strong('魔法に強い') * baseResistBonus(s.spr),
    breathResist: cut('ブレスダメージ軽減') * strong('ブレスに強い'),
    spellResist,
    sleepResistPct: statusResist('眠り'),
    confusionResistPct: statusResist('混乱'),
    instantDeathResistPct: statusResist('即死'),
    base: { str: s.str, wis: s.wis, spr: s.spr, vit: s.vit, agi: s.agi, luk: s.luk },
    skills,
    mageSpells,
    priestSpells,
    spellUses,
    spellUseCaps: { ...spellUses },
    degradationPct: 0,
    breathKinds: Math.min(3, breathKinds),
    breathUses: Math.min(3, breathKinds),
    breathPower,
    actionsPerTurn:
      skills.some((x) => x.includes('3回行動'))
        ? 3
        : skills.some((x) => x.includes('連続行動')) ||
            (input.classNames.some((c) => c.includes('盗賊')) && input.level >= 30)
          ? 2
          : 1,
    // 秘法剣士マスターLv30剣と魔法は速さ1.2倍
    speedMult:
      speedMultFromSkills(skills) *
      (input.mainClassId === 'spellsword' && isMasterClass && input.level >= 30 ? 1.2 : 1),
    ...attackMethodFlags(skills),
    meleeApt: skills.some((x) => x.includes('近距離攻撃適正')),
    rangedApt: skills.some((x) => x.includes('遠距離攻撃適正')),
    sleepAttack: skills.some((x) => x.includes('眠り攻撃')),
    mentalAttack: skills.some((x) => x.includes('精神攻撃')),
    swordMagic: skills.some((x) => x.includes('剣と魔法')),
    continuousCast: skills.some((x) => x.includes('連続詠唱')),
    destructionMaster: skills.some((x) => x.includes('破壊魔法'))
      ? skills.some((x) => x.includes('破壊魔法') && x.includes('マスター'))
      : null,
    // [僧侶Lv70]救出は職業スキルなので現職僧侶のみ（前職の職業スキルは
    // 継承されない）。前職僧侶で救出が発動すると行動回数を消費し、
    // 盗賊現職（2回行動）のリリーナが1ターン目にシールドバリアと
    // マジックバリアの両方を張れなくなる実機とのズレがあった。
    // 装備・固有スキルで救出ラベルを持つ場合はそちらで有効化する。
    // mainClassId未指定の旧入力のみ職業名で判定する互換フォールバック。
    rescue:
      skills.some((x) => x.includes('救出')) ||
      (input.level >= 70 &&
        (input.mainClassId === 'priest' ||
          (input.mainClassId == null &&
            input.classNames.some((c) => c.includes('僧侶'))))),
    defending: false,
    asleep: false,
    confused: false,
    shieldBarrier: false,
    magicBarrier: false,
    attackUp: false,
    rates: normalizeActionRates(input.actionRates),
    rescueGuaranteed:
      input.mainClassId != null &&
      input.mainClassId === input.subClassId &&
      input.mainClassId === 'priest' &&
      input.level >= 70,
    // [賢者Lv70]回復結界も職業スキルなので現職賢者のみ（前職は継承なし。
    // マスターは現職=前職=賢者で2.4倍）。装備等のラベル分は2.0倍。
    healBarrierValue:
      input.level >= 70 && input.mainClassId === 'sage'
        ? input.subClassId === 'sage'
          ? 2.4
          : 2
        : skills.some((x) => x.includes('回復結界'))
          ? 2
          : 1,
    actionsLeft: 0,
    actedThisTurn: false,
    deadAtTurnStart: false,
    deathCounted: false,
    category: '',
    baseHits: Math.max(1, Math.round(s.hits)),
    accelHits: 0,
    buffZone: 0,
    buffGekkou: 0,
    buffTough: 0,
    buffAnger: 0,
    buffTrance: 0,
    gekitouPct: 0,
    awakened: false,
    roarActive: false,
    rabbitBoosts: 0,
    forcedReviveUsed: false,
    instantReviveDone: false,
    baseMaxHp: Math.max(1, Math.round(s.hp)),
  };
}

// ---------- 戦闘 ----------
interface BattleState {
  allies: Combatant[];
  enemies: Combatant[];
  barriers: Record<Side, Record<BarrierKind, number>>;
  /** 増幅バフ（発動済み・永続）: 魔法威力増幅T / 属性別◯◯増幅Lv / ブレス増幅Lv */
  amplify: Record<
    Side,
    { magic: number; element: Record<string, number>; breath: number }
  >;
  rng: () => number;
  log: string[] | null;
  turn: number;
  /** 割り込み行動の再帰深さ（無限連携防止） */
  interruptDepth: number;
}

function alive(list: Combatant[]): Combatant[] {
  return list.filter((c) => c.hp > 0);
}

function sideList(st: BattleState, side: Side): Combatant[] {
  return side === 'ally' ? st.allies : st.enemies;
}

function logLine(st: BattleState, text: string) {
  if (st.log && st.log.length < 1000) st.log.push(text);
}

/**
 * 対象別ダメージのログ（実機ログ形式）。
 * 見出し1行＋対象ごとに「◯◯にNダメージ」を1行ずつ出す。
 * 同名敵は生成時にA/B等の接尾辞が付いているため区別できる。
 * 物理攻撃では対象ごとの攻撃回数・回避回数も併記する:
 *   全て回避: 「◯◯は全てかわした(N回)」（1回だけなら「◯◯はかわした」）
 *   一部回避: 「◯◯にNダメージ(M回中K回命中)」
 *   全て命中: 「◯◯にNダメージ(N回)」（1回だけなら回数表示なし）
 */
interface TargetHitStats {
  hits: number;
  evades: number;
}

function logDamageByTarget(
  st: BattleState,
  header: string,
  perTarget: Map<Combatant, number>,
  hitStats?: Map<Combatant, TargetHitStats>
) {
  logLine(st, header);
  // 物理攻撃は攻撃した順（hitStatsの挿入順）で出す
  const targets = new Set<Combatant>([
    ...(hitStats?.keys() ?? []),
    ...perTarget.keys(),
  ]);
  for (const target of targets) {
    const stats = hitStats?.get(target);
    if (stats && stats.hits === 0 && stats.evades > 0) {
      logLine(
        st,
        stats.evades === 1
          ? `  ${target.name}はかわした`
          : `  ${target.name}は全てかわした(${stats.evades}回)`
      );
      continue;
    }
    const dmg = perTarget.get(target) ?? 0;
    if (!stats) {
      logLine(st, `  ${target.name}に${dmg}ダメージ`);
    } else if (stats.evades > 0) {
      logLine(
        st,
        `  ${target.name}に${dmg}ダメージ(${stats.hits + stats.evades}回中${stats.hits}回命中)`
      );
    } else if (stats.hits > 1) {
      logLine(st, `  ${target.name}に${dmg}ダメージ(${stats.hits}回)`);
    } else {
      logLine(st, `  ${target.name}に${dmg}ダメージ`);
    }
  }
}

/** 狙われ率: 序数 i の重み 1/2^(i+1)、最後の2体は同率（Wiki隊列表） */
function pickTarget(st: BattleState, targets: Combatant[]): Combatant | null {
  const pool = alive(targets).sort((a, b) => a.position - b.position);
  if (pool.length === 0) return null;
  const weights = pool.map((_, i) => {
    const exp = i === pool.length - 1 && pool.length > 1 ? i : i + 1;
    return 1 / Math.pow(2, exp);
  });
  const total = weights.reduce((x, y) => x + y, 0);
  let r = st.rng() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/** 隊列の攻撃補正（Wiki計算式表: ペナルティ×ボーナス） */
function formationMult(actor: Combatant, alliesOfActor: Combatant[]): number {
  const living = alive(alliesOfActor);
  const front = living.filter((c) => c.position < actor.position).length;
  const back = living.filter((c) => c.position > actor.position).length;
  const mixed = actor.melee && actor.ranged;
  const rangedOnly = actor.ranged && !actor.melee;
  let penalty: number;
  if (actor.bothUse) penalty = 0.8;
  else if (mixed) penalty = Math.pow(0.85, front + back);
  else if (rangedOnly) penalty = Math.pow(0.85, back);
  else penalty = Math.pow(0.85, front); // 近距離のみ・どちらも無し
  let bonus = 1;
  if (actor.meleeApt && actor.rangedApt) {
    bonus = mixed ? Math.pow(1.05, front + back) : rangedOnly ? Math.pow(1.05, front) : Math.pow(1.05, back);
  } else if (actor.meleeApt && !rangedOnly) {
    bonus = Math.pow(1.05, back);
  } else if (actor.rangedApt && (mixed || rangedOnly)) {
    bonus = Math.pow(1.05, front);
  }
  return penalty * bonus;
}

/** 劣化を反映した実効値（防御力・魔法防御力・回避能力） */
function degraded(value: number, c: Combatant): number {
  return value * (1 - c.degradationPct / 100);
}

/** 物理攻撃ヒットによる劣化（Wiki: <10%は1発0.5%、<30%は0.3%、>=30%は残装甲の0.1%） */
function applyPhysicalDegradation(target: Combatant) {
  const d = target.degradationPct;
  if (d < 10) target.degradationPct = d + 0.5;
  else if (d < 30) target.degradationPct = d + 0.3;
  else target.degradationPct = 100 - (100 - d) * (1 - 0.001);
}

/** 残装甲のn%を破壊する劣化（破壊魔法・アシッドブレス式） */
function applyArmorBreak(target: Combatant, pct: number) {
  target.degradationPct = 100 - (100 - target.degradationPct) * (1 - pct / 100);
}

/**
 * 初撃ボーナス倍率（Wiki倍率表から再構成）。
 * 攻-防x3 が 500k(k+1) 以上で 1+0.1k 倍（k=1:1000→1.1、k=10:55000→2.0、k=24:300000→3.4）。
 */
function firstStrikeBonus(atk: number, def: number): number {
  const diff = atk - def * 3;
  if (diff < 1000) return 1;
  const k = Math.floor((-500 + Math.sqrt(250000 + 2000 * diff)) / 1000);
  return 1 + 0.1 * Math.max(0, k);
}

/**
 * 追加ダメージボーナス倍率（Wiki倍率表から再構成、表の全行と一致）。
 * 同じ敵へのn発目（n>=11）、t=n-10（21発目以降は伸び半分、10発刻みで更に半分）。
 * 倍率 = (1+0.1t) × min(1+0.1t, 1+有効差/60000)。
 * 有効差 = 命中-回避x3（60000超は超過分の1/10。Wiki「60000以上は60000刻みで0.1」）。
 */
function additionalDamageBonus(hit: number, eva: number, nthHitOnTarget: number): number {
  if (nthHitOnTarget < 11) return 1;
  let t = nthHitOnTarget - 10;
  if (t > 10) {
    let eff = 10;
    let rest = t - 10;
    let scale = 0.5;
    while (rest > 0) {
      const chunk = Math.min(10, rest);
      eff += chunk * scale;
      rest -= chunk;
      scale /= 2;
    }
    t = eff;
  }
  const diff = hit - eva * 3;
  const effDiff = diff <= 60000 ? diff : 60000 + (diff - 60000) / 10;
  const mult = (1 + 0.1 * t) * Math.min(1 + 0.1 * t, 1 + effDiff / 60000);
  return Math.max(1, mult);
}

function applyBarrier(st: BattleState, target: Combatant, kind: BarrierKind, damage: number): number {
  const store = st.barriers[target.side];
  if (store[kind] > 0) {
    store[kind] -= 1;
    return damage / 3;
  }
  return damage;
}

function dealDamage(
  st: BattleState,
  target: Combatant,
  damage: number,
  kind: BarrierKind,
  opts: { barrierBreak?: boolean } = {}
): { dmg: number; barrierUsed: boolean; fallen: boolean } {
  // ブーストが乗った攻撃は対応結界を全て破壊し、軽減効果も発動しない
  if (opts.barrierBreak) st.barriers[target.side][kind] = 0;
  const barrierUsed = !opts.barrierBreak && st.barriers[target.side][kind] > 0;
  let dmg = opts.barrierBreak ? damage : applyBarrier(st, target, kind, damage);
  if (target.defending) dmg /= 2;
  // シールドバリア: 攻撃・ブレスダメージ半減 / マジックバリア: 魔法ダメージ半減
  if ((kind === 'phys' || kind === 'breath') && target.shieldBarrier) dmg *= 0.5;
  if (kind === 'magic' && target.magicBarrier) dmg *= 0.5;
  dmg = Math.max(0, Math.floor(dmg));
  // 食いしばり: HP2以上から死亡するダメージを受けた時、確率でHP1残る
  // （[戦姫Lv100]最後の戦士は確定、[盗賊Lv70]危機回避は運×1.0%/マスター運×1.2%）
  if (target.hp >= 2 && dmg >= target.hp) {
    const rate = hasBaseSkill(target, '最後の戦士')
      ? 100
      : skillRate(target, '危機回避', (c) =>
          c.base.luk * (isMasterSkill(c, '危機回避') ? 1.2 : 1)
        );
    if (rate > 0 && st.rng() * 100 < rate) {
      dmg = target.hp - 1;
      logLine(st, `  ${target.name}は食いしばった（HP1）`);
    }
  }
  target.hp = Math.max(0, target.hp - dmg);
  let fallen = target.hp === 0;
  if (fallen) {
    // [不死Lv99]デスマーチは死亡した瞬間に蘇生し、死亡していない扱いになる
    // （救出より先。闘争心・怒りの一撃の「倒した」判定にも影響しない）
    if (tryDeathmarch(st, target)) fallen = false;
    else tryRescue(st, target);
  }
  return { dmg, barrierUsed, fallen };
}

/** 回復結界: 所持者が生存している間、全ての回復量が2.0倍（マスター2.4倍） */
function healBarrierMult(st: BattleState, side: Side): number {
  return Math.max(1, ...alive(sideList(st, side)).map((c) => c.healBarrierValue));
}

/** 即時蘇生の発動率%（体力x1.0%、[x2.0]即時蘇生で2倍、上限80%） */
function instantReviveRate(c: Combatant): number {
  let rate = c.base.vit;
  if (c.skills.some((s) => s.includes('[x2.0]即時蘇生'))) rate *= 2;
  // 幸せのウサギの発動率上昇も適用する（Wiki発動率一覧「ほぼ全て」）
  for (let i = 0; i < c.rabbitBoosts; i++) {
    rate += (100 - rate) * (rate < 10 ? 0.03 : 0.06);
  }
  return Math.min(80, rate);
}

/** 即時蘇生を持つか（[魔剣士Lv150]黒の王は自分以外の味方全員に付与） */
function hasInstantRevive(st: BattleState, c: Combatant): boolean {
  if (hasBaseSkill(c, '即時蘇生')) return true;
  return sideList(st, c.side).some((x) => x !== c && hasSkill(x, '黒の王'));
}

/**
 * [不死Lv99]デスマーチ: 死亡した瞬間、即時蘇生と同じ率（上限50%）で
 * 最大HP5%で蘇生する。[戦術]強制蘇生・活性蘇生の効果は無い。
 */
function tryDeathmarch(st: BattleState, fallen: Combatant): boolean {
  if (!hasBaseSkill(fallen, 'デスマーチ')) return false;
  const rate = Math.min(50, instantReviveRate(fallen));
  if (st.rng() * 100 >= rate) return false;
  fallen.hp = Math.max(1, Math.floor(fallen.maxHp * 0.05));
  fallen.asleep = false;
  fallen.confused = false;
  logLine(st, `  ${fallen.name}はデスマーチで蘇生した（HP${fallen.hp}）`);
  return true;
}

function tryRescue(st: BattleState, fallen: Combatant) {
  const rescuers = alive(sideList(st, fallen.side))
    .filter((c) => c !== fallen && c.rescue && !c.asleep && c.actionsLeft > 0)
    .sort((a, b) => a.position - b.position);
  for (const r of rescuers) {
    // [僧侶Lv70]救出は僧侶魔法使用率で発動判定、マスターは必ず発動
    if (!r.rescueGuaranteed && st.rng() * 100 >= r.rates.priestPct) continue;
    const healSpell = ['フルヒール', 'ヒールプラス', 'パーティヒール', 'ヒール'].find(
      (n) => r.priestSpells.includes(n) && (r.spellUses[n] ?? 0) > 0
    );
    if (!healSpell) continue;
    consumeSpell(st, r, healSpell);
    // [戦術]瞬間蘇生: 救出で行動回数が消費されない（残行動は必要）
    if (!hasSkill(r, '瞬間蘇生')) r.actionsLeft -= 1;
    const amount =
      healSpell === 'フルヒール'
        ? fallen.maxHp
        : (r.heal + 50) *
          randA(st.rng, r.base.luk) *
          r.magPower *
          (healSpell === 'ヒールプラス' ? 2.5 : 1) *
          healBarrierMult(st, r.side);
    fallen.hp = Math.min(fallen.maxHp, Math.max(1, Math.floor(amount)));
    logLine(st, `  ${r.name}の救出！ ${fallen.name}がHP${fallen.hp}で蘇生`);
    return;
  }
}

/** 即時キュア: 味方が状態異常になった時、僧侶魔法使用率で即座にキュア（回数消費） */
function tryInstantCure(st: BattleState, target: Combatant) {
  if (target.hp <= 0 || (!target.asleep && !target.confused)) return;
  const curers = alive(sideList(st, target.side))
    .filter(
      (c) =>
        hasBaseSkill(c, '即時キュア') &&
        !c.asleep &&
        !c.confused &&
        c.priestSpells.includes('キュア') &&
        (c.spellUses['キュア'] ?? 0) > 0
    )
    .sort((a, b) => a.position - b.position);
  for (const curer of curers) {
    if (st.rng() * 100 >= curer.rates.priestPct) continue;
    consumeSpell(st, curer, 'キュア');
    if (target.asleep && target.confused) {
      if (st.rng() < 0.5) target.asleep = false;
      else target.confused = false;
    } else if (target.asleep) target.asleep = false;
    else target.confused = false;
    logLine(st, `  ${curer.name}の即時キュア: ${target.name}が回復`);
    return;
  }
}

/** 結界が効いた攻撃は状態異常確率も1/3（Wiki結界）。既に消費済みならそのまま1/3 */
function barrierStatusFactor(
  st: BattleState,
  target: Combatant,
  barrierKind?: BarrierKind,
  barrierAlreadyUsed = false
): number {
  if (!barrierKind) return 1;
  if (barrierAlreadyUsed) return 1 / 3;
  if (st.barriers[target.side][barrierKind] > 0) {
    st.barriers[target.side][barrierKind] -= 1;
    return 1 / 3;
  }
  return 1;
}

/**
 * 眠り攻撃の付与率（確定式）: 10%×(行動側Lv/標的側Lv)×眠り耐性。
 * Lv比上限5（要検証）、下限有無は要調査。複数回攻撃時はヒットごとに
 * 判定し、(1−眠らない確率^Hit回数)と等価になる。
 */
function sleepAttackChance(
  st: BattleState,
  actor: Combatant,
  target: Combatant,
  barrierKind?: BarrierKind,
  barrierAlreadyUsed = false
): boolean {
  const levelRatio = Math.min(5, actor.level / Math.max(1, target.level));
  const pct =
    10 *
    levelRatio *
    (target.sleepResistPct / 100) *
    barrierStatusFactor(st, target, barrierKind, barrierAlreadyUsed);
  return st.rng() * 100 < Math.min(95, pct);
}

/**
 * スリープクラウドの付与率（確定式）:
 * 50%×(魔法攻撃力/魔法防御力)×眠り耐性−上限値補正、上限95%。
 * 上限値補正の詳細は未確認のため、上限95%のクランプのみ適用する。
 */
function sleepCloudChance(
  st: BattleState,
  actor: Combatant,
  target: Combatant
): boolean {
  const mdef = Math.max(1, degraded(target.mdef, target));
  const magEff = actor.mag * (1 + actor.buffTrance / 100);
  const pct =
    50 *
    (magEff / mdef) *
    (target.sleepResistPct / 100) *
    barrierStatusFactor(st, target, 'magic');
  return st.rng() * 100 < Math.min(95, pct);
}

/**
 * 混乱（精神依存スキル）の成功率（確定式）:
 * X=50+(使用者精神−対象精神)×6、成功率=(X+[±◯%](個性含む))×混乱耐性。
 * 個性補正は対象側の [−15%]混乱に強い（容姿端麗）・[+15%]混乱に弱い
 * （誘惑に弱い）等をラベルから集計する。結界効果はWiki不明のため未適用。
 */
function confusionChance(
  st: BattleState,
  actor: Combatant,
  target: Combatant
): boolean {
  let adjust = 0;
  for (const s of target.skills) {
    const strong = s.match(/\[([+-]?\d+(?:\.\d+)?)%\]混乱に強い/);
    if (strong) adjust += Number(strong[1]);
    const weak = s.match(/\[([+-]?\d+(?:\.\d+)?)%\]混乱に弱い/);
    if (weak) adjust += Number(weak[1]);
    if (s.includes('容姿端麗')) adjust -= 15;
    if (s.includes('誘惑に弱い')) adjust += 15;
  }
  const x = 50 + (actor.base.spr - target.base.spr) * 6;
  const pct = Math.max(0, (x + adjust) * (target.confusionResistPct / 100));
  return st.rng() * 100 < Math.min(100, pct);
}

/**
 * 呪文使用回数の消費。[戦術]信仰は魔法使用時、精神×1.0%の確率で
 * 残り回数を消費しない（確定仕様）。
 */
function consumeSpell(st: BattleState, actor: Combatant, spell: string) {
  if (hasSkill(actor, '信仰') && st.rng() * 100 < Math.min(100, actor.base.spr)) {
    logLine(st, `  ${actor.name}の信仰: ${spell}の回数を消費しなかった`);
    return;
  }
  actor.spellUses[spell] = Math.max(0, (actor.spellUses[spell] ?? 1) - 1);
}

/** 物理攻撃1行動の結果（追撃・反撃・再攻撃の判定に使う） */
interface PhysResult {
  crit: boolean;
  hitCount: number;
  total: number;
  /** ヒットした相手 */
  hitTargets: Set<Combatant>;
  /** 回避された相手 */
  evadedBy: Set<Combatant>;
  /** この行動で倒れた相手（救出で蘇生した場合も含む） */
  fallen: Set<Combatant>;
  /** 最後のヒットで相手を倒したか（二天一流の構え条件） */
  lastHitKilled: boolean;
  /** パリィ・大盾で中断されたか */
  interrupted: boolean;
}

type InterruptKind = 'normal' | 'follow' | 'counter' | 'reattack' | 'niten';

interface PhysOptions {
  kind?: InterruptKind;
  label?: string;
  /** 攻撃力倍率（追撃60%/80%等） */
  atkMult?: number;
  /** 必殺率倍率（追撃50%・反撃50%/70%等） */
  critMult?: number;
  /** 命中精度倍率（群れ追う者50%・燕返し1.3倍・二天一流50%等） */
  hitMult?: number;
  /** 攻撃回数◯%: 2撃目以降がこの確率でしか発生しない（1撃目は確定） */
  hitsRatePct?: number;
  /** 標的固定（反撃・二天一流） */
  fixedTarget?: Combatant;
}

/** かばう: HP半分以下の味方が狙われた時、前列から順に60%で狙いを変える */
function applyKabau(st: BattleState, target: Combatant, ratePct: number): Combatant {
  if (target.hp > target.maxHp / 2) return target;
  const guardians = alive(sideList(st, target.side))
    .filter((c) => c !== target && !c.asleep && hasBaseSkill(c, 'かばう'))
    .sort((a, b) => a.position - b.position);
  for (const g of guardians) {
    if (st.rng() * 100 < ratePct) {
      logLine(st, `  ${g.name}が${target.name}をかばった`);
      return g;
    }
  }
  return target;
}

/**
 * パリィ・大盾の成功率%（Wikiスキル発動率一覧の表・式から再構成）。
 * パリィ基本値=10+成功率上昇%＋自身の追加ダメージ基本値×(0.25+上昇%×0.004)
 * （表の全行と一致。基本値の上限99.9%）、大盾基本値=30+成功率上昇%。
 * 最終成功率は基本値−攻撃側の追加ダメージ基本値×0.5、上限95%。
 * パリィは自身が[武器]近距離攻撃を持つことが必須（大盾は不要）。
 * 発動条件（近距離物理攻撃・受けた1HIT目・残り攻撃回数2回以上・
 * その1撃で死亡しない）は呼び出し側 physicalAttack で判定する。
 * 魔法・ブレス・特殊攻撃では発動しない（物理攻撃の経路でのみ判定）。
 */
function parryRate(target: Combatant, attacker: Combatant): number {
  const bonus = (needle: string) => {
    let sum = 0;
    for (const s of target.skills) {
      const m = s.match(new RegExp(`\\[\\+(\\d+(?:\\.\\d+)?)%\\]${needle}成功率上昇`));
      if (m) sum += Number(m[1]);
    }
    return sum;
  };
  let best = 0;
  // パリィは近距離攻撃武器の所持が必須（敵は武器スキルが無いことが多く発動しない）
  if (hasBaseSkill(target, 'パリィ') && target.melee) {
    const b = bonus('パリィ');
    const base = Math.min(
      99.9,
      10 + b + target.additionalDamageBase * (0.25 + b * 0.004)
    );
    best = Math.max(best, Math.min(95, base - attacker.additionalDamageBase * 0.5));
  }
  if (hasBaseSkill(target, '大盾')) {
    best = Math.max(
      best,
      Math.min(95, 30 + bonus('大盾') - attacker.additionalDamageBase * 0.5)
    );
  }
  return Math.max(0, best);
}

/**
 * 命中・回避判定（確定式）:
 * 命中率 = 命中精度×乱数A×攻撃回数補正 − 回避能力×乱数A×残りHP補正 ± 限界値補正
 * 残りHP補正 = 0.5×(1+残りHP/最大HP) は呼び出し側で evaEff に含める。
 * 乱数Aは攻撃側・標的側で別々に振る。差が大きいと上限/下限へ
 * 張り付くのが正しい処理（単位換算は入れない）。
 */
function hitChance(
  st: BattleState,
  actor: Combatant,
  target: Combatant,
  hitEff: number,
  evaEff: number
): boolean {
  let minHit = 5;
  if (hasSkill(actor, '命中スキル')) minHit *= 2;
  if (hasSkill(target, '回避スキル')) minHit *= 0.6;
  if (target.base.agi > 20) minHit *= Math.pow(0.88, target.base.agi - 20);
  let minEva = 5;
  if (hasSkill(target, '回避スキル')) minEva *= 0.6;
  if (target.base.agi > 20) minEva *= Math.pow(0.88, target.base.agi - 20);
  if (hasSkill(target, '見切り')) minEva = isMasterSkill(target, '見切り') ? 40 : 30;
  // 神獣の加護（発動ターンは味方全体の最低回避率50%）はスキルデータに無く未実装
  const rawRate =
    hitEff * randA(st.rng, actor.base.luk) - evaEff * randA(st.rng, target.base.luk);
  const rate = Math.min(100 - minEva, Math.max(minHit, rawRate));
  return st.rng() * 100 < rate;
}

function physicalAttack(
  st: BattleState,
  actor: Combatant,
  foes: Combatant[],
  opts: PhysOptions = {}
): PhysResult {
  const kind = opts.kind ?? 'normal';
  const crit = st.rng() * 100 < actor.critPct * (opts.critMult ?? 1);
  const form = formationMult(actor, sideList(st, actor.side));
  // 第4段: ブースト（HP99%以上）・戦闘中補正（指揮/覚醒/不屈/激闘）・怒り・ゾーン・加速
  const boost = boostRoll(st, actor);
  const buffMult = battleBuffMult(st, actor) * boost.mult;
  const atkEff = actor.atk * (1 + actor.buffAnger / 100);
  const hitsTotal = effectiveHits(actor);
  let total = 0;
  let hitCount = 0;
  const hitsOnTarget = new Map<Combatant, number>();
  const result: PhysResult = {
    crit,
    hitCount: 0,
    total: 0,
    hitTargets: new Set(),
    evadedBy: new Set(),
    fallen: new Set(),
    lastHitKilled: false,
    interrupted: false,
  };
  const doubleSword = hasSkill(actor, '双剣');
  // 遠距離攻撃のみ（遠距離武器だけ）の攻撃にはパリィ・大盾は発動しない。
  // 遠近混合（近距離＋遠距離）は遠近両用の有無に関わらず発動する。
  // どちらも持たない場合（格闘・敵の武器スキルなし）は近距離扱い
  const rangedOnly = actor.ranged && !actor.melee;
  const perTargetDamage = new Map<Combatant, number>();
  const perTargetStats = new Map<Combatant, TargetHitStats>();
  const statsOf = (target: Combatant): TargetHitStats => {
    let s = perTargetStats.get(target);
    if (!s) {
      s = { hits: 0, evades: 0 };
      perTargetStats.set(target, s);
    }
    return s;
  };
  for (let i = 0; i < hitsTotal; i++) {
    // 攻撃回数◯%制限: 1撃目は確定、以降は確率で発生（失敗した撃にも命中減衰がかかる）
    if (i > 0 && opts.hitsRatePct != null && st.rng() * 100 >= opts.hitsRatePct) continue;
    let target =
      opts.fixedTarget && opts.fixedTarget.hp > 0 ? opts.fixedTarget : pickTarget(st, foes);
    if (!target) break;
    // かばうは通常の物理攻撃のみ（反撃行動はかばえない。Wikiかばう）
    if (kind === 'normal' && !opts.fixedTarget) target = applyKabau(st, target, 60);
    // 命中精度減衰: 2撃目60%、以降×0.9（双剣は1撃遅れ）
    const decayIndex = doubleSword ? Math.max(0, i - 1) : i;
    const hitDecay = decayIndex === 0 ? 1 : 0.6 * Math.pow(0.9, decayIndex - 1);
    const evaEff =
      degraded(target.eva * (1 + target.buffZone / 100), target) *
      (target.asleep ? 1 / 3 : 1) *
      (0.5 + 0.5 * (target.hp / target.maxHp));
    const hitEff =
      actor.hit * (1 + actor.buffZone / 100) * accelHitMult(actor) * hitDecay * (opts.hitMult ?? 1);
    if (!hitChance(st, actor, target, hitEff, evaEff)) {
      result.evadedBy.add(target);
      statsOf(target).evades += 1;
      continue;
    }
    statsOf(target).hits += 1;
    hitCount += 1;
    result.hitTargets.add(target);
    const nthOnTarget = (hitsOnTarget.get(target) ?? 0) + 1;
    hitsOnTarget.set(target, nthOnTarget);
    // ダメージ減衰はヒット数基準: 2ヒット目まで等倍、3ヒット目から×0.9（連続攻撃で無効）
    const dmgDecay =
      hasSkill(actor, '連続攻撃') || hitCount <= 2 ? 1 : Math.pow(0.9, hitCount - 2);
    // 物理ダメージ計算式（Wiki画像式をユーザーが色情報付きで提供した確定式。
    // 赤=行動側、青=標的側、橙=必殺発動時）:
    //   [{赤:攻撃力×赤:乱数A − 青:防御力×(青:乱数A − 橙:0.5)}×初撃ボーナス
    //     + 赤:追加ダメージ×青:貫通耐性スキル×追加ダメージボーナス]
    //     × 赤:与ダメージ補正 × 青:(貫通耐性以外の)被ダメージ補正
    // 乱数Aは攻撃側・防御側で別々に振り、それぞれの運で振れ幅が決まる。
    const atkRoll = atkEff * (opts.atkMult ?? 1) * randA(st.rng, actor.base.luk);
    const defNow = degraded(target.def * (1 + target.buffAnger / 100), target);
    // 必殺時は防御側の乱数Aから0.5を引く。Wiki本文例（運35:25〜50%、
    // 運10以下:0〜50%）どおり下限は0で止める（負にはならない）
    const defRand = randA(st.rng, target.base.luk);
    const defRoll = defNow * (crit ? Math.max(0, defRand - 0.5) : defRand);
    // 初撃ボーナスは{}内（攻撃−防御部分）にのみ掛かる。1撃目のみで、
    // Wiki本文「防御力を上回った威力部分」の増幅のため、{}内が正の時だけ
    // 適用する（負の部分を増幅しない）。判定は乱数前・劣化/怒り補正込みの
    // 攻防で、追撃等の攻撃力低下は判定に無関係
    let atkPart = atkRoll - defRoll;
    if (i === 0 && atkPart > 0) atkPart *= firstStrikeBonus(atkEff, defNow);
    // 追加ダメージ部分: 貫通耐性スキルと追加ダメージボーナス（同じ敵への
    // 11ヒット目以降）が掛かる。加速は追加ダメージ基本値がヒットごとに
    // +0.25（実数値比率で換算）
    const accelAdd =
      hasBaseSkill(actor, '加速') && actor.additionalDamageBase > 0
        ? 0.25 * actor.accelHits * (actor.additionalDamage / actor.additionalDamageBase)
        : 0;
    const addPart =
      (actor.additionalDamage + accelAdd) *
      target.pierceResist *
      additionalDamageBonus(actor.hit, degraded(target.eva, target), nthOnTarget);
    // 与ダメージ補正（赤）: 攻撃威力・アタックアップ・隊列補正・
    // ダメージ減衰（ヒット数）・種族特効・戦闘中補正（指揮/覚醒/激闘/
    // ブースト等）。必殺時は必殺威力（隠れ身+30%含む）もここに含める
    const giveMult =
      actor.atkPower *
      (actor.attackUp ? 1.6 : 1) *
      form *
      dmgDecay *
      tokkoMult(actor, target) *
      buffMult *
      (crit ? actor.critPower * (hasBaseSkill(actor, '隠れ身') ? 1.3 : 1) : 1);
    // 被ダメージ補正（青、貫通耐性以外）: 物理耐性（物理ダメージ軽減・
    // 攻撃に強い/弱い）。必殺時は必殺耐性もここに含める。
    // 結界1/3・防御行動1/2・シールドバリア半減は dealDamage 側で
    // この後に適用する（被ダメージ補正相当として整理）
    const takeMult = target.physResist * (crit ? target.critResist : 1);
    const dmg = (atkPart + addPart) * giveMult * takeMult;
    const dealt = dealDamage(st, target, dmg, 'phys', { barrierBreak: boost.active });
    if (hasBaseSkill(actor, '加速')) actor.accelHits += 1;
    // [戦術]毒の刃: 最初にヒットした1撃のみ、確率で毒（即死）。
    // 率は(全能力値合計-75)x0.2%、即死耐性で減衰（Wiki毒・発動率一覧）
    if (
      nthOnTarget === 1 &&
      target.hp > 0 &&
      hasBaseSkill(actor, '毒の刃') &&
      (actor.category === '' || actor.category === '人型' || actor.category === '魔物')
    ) {
      const embedded = (baseSkillLabel(actor, '毒の刃') ?? '').match(/毒の刃\((\d+(?:\.\d+)?)[%％]\)/);
      const poisonRate =
        (embedded ? Number(embedded[1]) : bigRiseRate((baseSum(actor) - 75) * 0.2)) *
        (target.instantDeathResistPct / 100);
      if (st.rng() * 100 < poisonRate) {
        target.hp = 0;
        logLine(st, `  ${target.name}は毒の刃で倒れた`);
        if (!tryDeathmarch(st, target)) {
          tryRescue(st, target);
          result.fallen.add(target);
        }
      }
    }
    total += dealt.dmg;
    perTargetDamage.set(target, (perTargetDamage.get(target) ?? 0) + dealt.dmg);
    if (dealt.fallen) result.fallen.add(target);
    result.lastHitKilled = dealt.fallen && target.hp <= 0;
    applyPhysicalDegradation(target);
    if (target.hp > 0 && actor.sleepAttack && !target.asleep) {
      if (sleepAttackChance(st, actor, target, 'phys', dealt.barrierUsed)) {
        target.asleep = true;
        logLine(st, `  ${target.name}は眠ってしまった`);
        tryInstantCure(st, target);
      }
    }
    if (target.hp > 0 && actor.mentalAttack && !target.confused) {
      if (confusionChance(st, actor, target)) {
        target.confused = true;
        logLine(st, `  ${target.name}は混乱した`);
        tryInstantCure(st, target);
      }
    }
    // パリィ・大盾（Wiki戦闘データ・Glossary）:
    // - 近距離の物理攻撃を受けた時のみ（遠距離攻撃には発動しない。
    //   遠近混合は遠近両用の有無に関わらず発動。魔法・ブレス・
    //   特殊攻撃の経路では判定自体を行わない）
    // - 残り攻撃回数が2回以上（攻撃を受ける前であれば3回以上）
    // - 発動タイミングはスキル所持者が受けた1HIT目のみ
    // - その1撃で死亡した場合は発動しない（救出で蘇生した場合も含む）
    // 成功時は相手の連続攻撃を強制中断し、追撃系・再攻撃系
    // （闘争心を除く）は続かない（processReattacks / 追撃判定側で処理）
    if (
      nthOnTarget === 1 &&
      target.hp > 0 &&
      !dealt.fallen &&
      !rangedOnly &&
      hitsTotal - i - 1 >= 2
    ) {
      const pr = parryRate(target, actor);
      if (pr > 0 && st.rng() * 100 < pr) {
        result.interrupted = true;
        logLine(
          st,
          `  ${target.name}が${actor.name}の${opts.label ?? '物理攻撃'}を受け止めた（パリィ・大盾）`
        );
        break;
      }
    }
  }
  result.hitCount = hitCount;
  result.total = total;
  // 吸収能力: 与えたダメージの割合で回復（割合は合計、上限は最高Lv分）
  if (total > 0 && actor.hp > 0) {
    let pct = 0;
    let maxLv = 0;
    for (const s of actor.skills) {
      const m = s.match(/\[(\d+(?:\.\d+)?)%\]吸収能力Lv(\d+)/);
      if (m) {
        pct += Number(m[1]);
        maxLv = Math.max(maxLv, Number(m[2]));
      }
    }
    if (pct > 0) {
      const cap = (actor.maxHp * (20 + 4 * maxLv)) / 100;
      const heal = Math.min(cap, (total * pct) / 100) * healBarrierMult(st, actor.side);
      actor.hp = Math.min(actor.maxHp, actor.hp + Math.floor(heal));
    }
  }
  logDamageByTarget(
    st,
    `${actor.name}の${opts.label ?? '物理攻撃'}${crit ? '（必殺）' : ''}: ${hitCount}/${hitsTotal}ヒット`,
    perTargetDamage,
    perTargetStats
  );
  return result;
}

/** 魔法/ブレス1行動の結果（魔法支援・勇猛果敢・怒りの一撃の判定に使う） */
interface MagicResult {
  total: number;
  /** 効果が及んだ相手（ダメージ>0、または眠らせた相手） */
  effected: Set<Combatant>;
  fallen: Set<Combatant>;
}

function magicAttack(
  st: BattleState,
  actor: Combatant,
  foes: Combatant[],
  spell: string,
  opts: {
    fixedTarget?: Combatant;
    arrowCount?: number;
    consume?: boolean;
    label?: string;
    /** 威力倍率（ターン指定魔法の2.5倍等） */
    powerMult?: number;
    /** 対象数を上書き（招雷の全体・6〜12体近似等） */
    targetCount?: number;
    /** 対象を明示（核爆弾の敵味方全体等） */
    explicitTargets?: Combatant[];
  } = {}
): MagicResult {
  const result: MagicResult = { total: 0, effected: new Set(), fallen: new Set() };
  if (opts.consume !== false) consumeSpell(st, actor, spell);
  if (spell === 'スリープクラウド') {
    const range = Math.floor(12 + actor.level / 6);
    const targets = alive(foes).sort((a, b) => a.position - b.position).slice(0, range);
    let slept = 0;
    for (const target of targets) {
      if (!target.asleep && sleepCloudChance(st, actor, target)) {
        target.asleep = true;
        slept += 1;
        result.effected.add(target);
        tryInstantCure(st, target);
      }
    }
    logLine(st, `${actor.name}の${opts.label ?? 'スリープクラウド'}: ${slept}体が眠った`);
    return result;
  }
  const def = MAGE_SPELLS[spell];
  if (!def) return result;
  const range = opts.targetCount ?? def.range(actor.level);
  let targets: Combatant[];
  if (opts.explicitTargets) {
    targets = opts.explicitTargets.filter((x) => x.hp > 0);
  } else if (opts.fixedTarget) {
    targets = Array.from({ length: opts.arrowCount ?? 1 }, () => opts.fixedTarget!);
  } else if (spell === 'マジックアロー') {
    targets = [0, 1, 2].map(() => pickTarget(st, foes)).filter((x): x is Combatant => !!x);
  } else if (spell === 'サンダーボルト') {
    const target = pickTarget(st, foes);
    targets = target ? [target] : [];
  } else {
    targets = alive(foes).sort((a, b) => a.position - b.position).slice(0, range);
  }
  const baseVal = typeof def.base === 'function' ? def.base(actor.level) : def.base;
  const addDmg = baseVal * (1 + actor.level / 20);
  // ブースト・トランス（魔法攻撃力上昇）・戦闘中補正（指揮/覚醒/不屈/激闘）
  const boost = boostRoll(st, actor);
  const magEff = actor.mag * (1 + actor.buffTrance / 100);
  // 必殺魔法: [術者Lv99]所持時のみ通常の必殺率で判定（詠唱ごとに1回、
  // 全対象に適用。実機ログの「必殺魔法(3.0倍)」表示に対応）
  const critMagic = actor.critMagic && st.rng() * 100 < actor.critPct;
  // 祝福・増幅（魔法威力増幅T・属性別◯◯増幅Lv）のPT全体倍率
  const partyMagMult =
    blessingMult(st, actor) *
    st.amplify[actor.side].magic *
    (st.amplify[actor.side].element[def.element] ?? 1);
  let total = 0;
  const perTargetDamage = new Map<Combatant, number>();
  for (let target of targets) {
    if (target.hp <= 0) continue;
    // マジックアロー/サンダーボルトは低確率（5%以下・詳細不明）でかばえる
    if (!opts.fixedTarget && (spell === 'マジックアロー' || spell === 'サンダーボルト')) {
      target = applyKabau(st, target, 5);
    }
    // 魔法ダメージ計算式（確定式、赤=行動側・青=標的側・緑=ニュークリア時）:
    // [{赤:魔法攻撃力×赤:乱数A×呪文係数 − 青:魔法防御力×青:乱数A×緑:0.5
    //   + 呪文基本値×(1+赤:Lv/20)}×赤:Lv制限
    //  + {赤:魔法攻撃力×0.1 + 呪文基本値×(1+赤:Lv/20)×0.2}×赤:乱数B×緑:1.5]
    //  × 赤:与ダメージ補正 × 青:被ダメージ補正
    // 乱数Aは攻撃側・防御側で別々に振り、それぞれの運で振れ幅が決まる。
    const nuclear = spell === 'ニュークリア';
    // 必殺時は魔法防御力を無視する効果（形は未確認。物理必殺と同型の
    // 魔法防御力×max(0,乱数A−0.5)×(ニュークリア時0.5)で近似）
    const defRand = randA(st.rng, target.base.luk);
    const body =
      magEff * randA(st.rng, actor.base.luk) * def.coef -
      degraded(target.mdef, target) *
        (critMagic ? Math.max(0, defRand - 0.5) : defRand) *
        (nuclear ? 0.5 : 1) +
      addDmg;
    const pierce =
      (magEff * 0.1 + addDmg * 0.2) * randB(st.rng, actor.base.luk) * (nuclear ? 1.5 : 1);
    // 与ダメージ補正: 魔法の威力（magPower）・呪文倍率ロール（対象ごと）・
    // 祝福・増幅・戦闘中補正・ブースト・ターン指定倍率・必殺威力。
    // 被ダメージ補正: 魔法耐性・個別魔法耐性・必殺耐性（必殺時）。
    // 結界/防御/マジックバリアは dealDamage 側でこの後に適用する
    const dmg =
      (body * lvLimit(actor.level) + pierce) *
      actor.magPower *
      spellMultRoll(st, actor, spell) *
      partyMagMult *
      battleBuffMult(st, actor) *
      (critMagic
        ? actor.critPower * (hasBaseSkill(actor, '隠れ身') ? 1.3 : 1)
        : 1) *
      target.magicResist *
      (target.spellResist[def.element] ?? 1) *
      (critMagic ? target.critResist : 1) *
      (opts.powerMult ?? 1) *
      boost.mult;
    const dealt = dealDamage(st, target, Math.max(0, dmg), 'magic', {
      barrierBreak: boost.active,
    });
    total += dealt.dmg;
    perTargetDamage.set(target, (perTargetDamage.get(target) ?? 0) + dealt.dmg);
    if (dealt.dmg > 0) result.effected.add(target);
    if (dealt.fallen) result.fallen.add(target);
    // 破壊魔法の劣化（確定式）: 劣化後=100−(100−劣化量)×(100−係数)/100。
    // 係数はマジックアロー1HitあたりLv70=3/マスター=5、それ以外6/10。
    // 魔法使いLv70未満（destructionMaster=null）は劣化なし
    if (actor.destructionMaster != null) {
      const coef =
        spell === 'マジックアロー'
          ? actor.destructionMaster
            ? 5
            : 3
          : actor.destructionMaster
            ? 10
            : 6;
      applyArmorBreak(target, coef);
    }
  }
  result.total = total;
  // 実機ログ形式: 必殺魔法は倍率を見出しに、ダメージは対象ごとに1行
  logDamageByTarget(
    st,
    `${actor.name}の${opts.label ?? spell}${
      critMagic ? `（必殺魔法${actor.critPower.toFixed(1)}倍）` : ''
    }`,
    perTargetDamage
  );
  return result;
}

function breathAttack(
  st: BattleState,
  actor: Combatant,
  foes: Combatant[],
  opts: {
    consume?: boolean;
    count?: number;
    label?: string;
    /** 強烈なブレスにならない（先制ブレス・熱風・アシッドブレス） */
    noStrong?: boolean;
    /** 残装甲の◯%を劣化させる（アシッドブレス5%） */
    armorBreakPct?: number;
  } = {}
): MagicResult {
  const result: MagicResult = { total: 0, effected: new Set(), fallen: new Set() };
  if (opts.consume !== false) actor.breathUses = Math.max(0, actor.breathUses - 1);
  const range = Math.max(1, Math.floor((actor.base.vit + 1) / 2));
  let total = 0;
  for (let n = 0; n < (opts.count ?? 1); n++) {
    const targets = alive(foes).sort((a, b) => a.position - b.position).slice(0, range);
    const strong = !opts.noStrong && actor.hp / actor.maxHp >= 0.99 && st.rng() < 0.5;
    const perTargetDamage = new Map<Combatant, number>();
    const evaded: Combatant[] = [];
    for (const target of targets) {
      // ブレス回避率: (敏捷-20)×3%＋隠れ身30%（敵マスター254件のブレス回避率と全件一致）
      const evadePct =
        Math.max(0, target.base.agi - 20) * 3 +
        (hasBaseSkill(target, '隠れ身') ? 30 : 0);
      if (st.rng() * 100 < evadePct) {
        evaded.push(target);
        continue;
      }
      // ブレスダメージ計算式（確定式）:
      // 基本威力×ブレス威力倍率((体力²/100)×ブレス威力スキル)×乱数B
      // ×与ダメージ補正×被ダメージ補正。breathPowerに基本威力×体力倍率×
      // ブレス威力スキルを集計済み（敵はマスター値）。HP割合低下で威力低下、
      // HP99%以上で50%強烈なブレス1.8倍（先制ブレスは対象外）。
      // 与補正は戦闘中補正（指揮/覚醒/不屈/激闘）、被補正はブレス耐性
      const dmg =
        actor.breathPower *
        randB(st.rng, actor.base.luk) *
        (actor.hp / actor.maxHp) *
        (strong ? 1.8 : 1) *
        battleBuffMult(st, actor) *
        st.amplify[actor.side].breath *
        target.breathResist;
      const dealt = dealDamage(st, target, dmg, 'breath');
      total += dealt.dmg;
      perTargetDamage.set(target, (perTargetDamage.get(target) ?? 0) + dealt.dmg);
      if (dealt.dmg > 0) result.effected.add(target);
      if (dealt.fallen) result.fallen.add(target);
      if (opts.armorBreakPct) applyArmorBreak(target, opts.armorBreakPct);
    }
    logDamageByTarget(
      st,
      `${actor.name}の${opts.label ?? (strong ? '強烈なブレス' : 'ブレス')}`,
      perTargetDamage
    );
    for (const target of evaded) {
      logLine(st, `  ${target.name}はブレスを回避した`);
    }
  }
  result.total = total;
  return result;
}

type PriestPlan =
  | { spell: 'キュア'; target: Combatant }
  | { spell: 'パーティヒール' }
  | { spell: 'フルヒール' | 'ヒールプラス' | 'ヒール'; target: Combatant }
  | { spell: 'シールドバリア' | 'マジックバリア' };

/**
 * 僧侶魔法の使用条件と優先順位（Wiki戦闘データ・魔法一覧）。
 * キュア（眠り/混乱の味方がいる）> 回復 > バリア（未使用時のみ、シールド優先）。
 * 回復: フルヒールはHP50%以下の味方がいる場合、それ以外は70%以下。
 * 該当者が複数ならパーティヒール、1人ならヒールプラス/フルヒール優先。
 * 全員70%以上でも全体的に満遍なく減っていればパーティヒールを使うことがある
 * （条件詳細はWiki未明記のため、生存者全員負傷かつ平均残HP80%以下で近似）。
 * 条件を満たさなければ null（僧侶魔法は使用しない）。
 */
function planPriest(st: BattleState, actor: Combatant): PriestPlan | null {
  const friends = alive(sideList(st, actor.side));
  const usable = (n: string) => actor.priestSpells.includes(n) && (actor.spellUses[n] ?? 0) > 0;
  const afflicted = friends
    .filter((c) => c.asleep || c.confused)
    .sort((a, b) => a.position - b.position)[0];
  if (afflicted && usable('キュア')) return { spell: 'キュア', target: afflicted };
  const hurt = friends.filter((c) => c.hp / c.maxHp <= 0.7);
  const critical = friends.filter((c) => c.hp / c.maxHp <= 0.5);
  const worst = [...friends].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  if (hurt.length >= 2 && usable('パーティヒール')) return { spell: 'パーティヒール' };
  if (critical.length >= 1 && usable('フルヒール')) {
    return {
      spell: 'フルヒール',
      target: [...critical].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0],
    };
  }
  if (hurt.length >= 1 && usable('ヒールプラス')) return { spell: 'ヒールプラス', target: worst };
  if (hurt.length >= 1 && usable('ヒール')) return { spell: 'ヒール', target: worst };
  if (hurt.length >= 1 && usable('パーティヒール')) return { spell: 'パーティヒール' };
  if (
    usable('パーティヒール') &&
    friends.length > 1 &&
    friends.every((c) => c.hp < c.maxHp) &&
    friends.reduce((x, c) => x + c.hp / c.maxHp, 0) / friends.length <= 0.8
  ) {
    return { spell: 'パーティヒール' };
  }
  // バリア: 誰か1回使えば戦闘中永続。シールドバリアがマジックバリアより優先
  const party = sideList(st, actor.side);
  if (actor.priestSpells.includes('シールドバリア') && !party.some((c) => c.shieldBarrier)) {
    return { spell: 'シールドバリア' };
  }
  if (actor.priestSpells.includes('マジックバリア') && !party.some((c) => c.magicBarrier)) {
    return { spell: 'マジックバリア' };
  }
  return null;
}

function priestAction(st: BattleState, actor: Combatant, plan: PriestPlan) {
  const friends = alive(sideList(st, actor.side));
  const healAmount = (mult: number) =>
    Math.floor(
      (actor.heal + 50) *
        randA(st.rng, actor.base.luk) *
        actor.magPower *
        mult *
        healBarrierMult(st, actor.side)
    );
  switch (plan.spell) {
    case 'キュア': {
      consumeSpell(st, actor, 'キュア');
      // 眠りと混乱の両方なら、治るのはどちらか片方（ランダム）
      if (plan.target.asleep && plan.target.confused) {
        if (st.rng() < 0.5) plan.target.asleep = false;
        else plan.target.confused = false;
      } else if (plan.target.asleep) plan.target.asleep = false;
      else plan.target.confused = false;
      logLine(st, `${actor.name}のキュア: ${plan.target.name}が回復`);
      return;
    }
    case 'パーティヒール': {
      consumeSpell(st, actor, 'パーティヒール');
      for (const c of friends) c.hp = Math.min(c.maxHp, c.hp + healAmount(1));
      logLine(st, `${actor.name}のパーティヒール`);
      return;
    }
    case 'フルヒール': {
      consumeSpell(st, actor, 'フルヒール');
      plan.target.hp = plan.target.maxHp;
      logLine(st, `${actor.name}のフルヒール: ${plan.target.name}全回復`);
      return;
    }
    case 'ヒールプラス':
    case 'ヒール': {
      consumeSpell(st, actor, plan.spell);
      plan.target.hp = Math.min(
        plan.target.maxHp,
        plan.target.hp + healAmount(plan.spell === 'ヒールプラス' ? 2.5 : 1)
      );
      logLine(st, `${actor.name}の${plan.spell}: ${plan.target.name}を回復`);
      return;
    }
    case 'シールドバリア': {
      for (const c of sideList(st, actor.side)) c.shieldBarrier = true;
      logLine(st, `${actor.name}のシールドバリア`);
      return;
    }
    case 'マジックバリア': {
      for (const c of sideList(st, actor.side)) c.magicBarrier = true;
      logLine(st, `${actor.name}のマジックバリア`);
      return;
    }
  }
}

/** 防御行動: 被ダメージ1/2＋ブレス/魔法回数回復・防御結界・劣化修復（Wiki防御行動） */
function defendAction(st: BattleState, actor: Combatant) {
  // [魔獣使いLv100]エレナの娘: 防御行動の代わりに死亡した味方をHP1で蘇生
  if (hasSkill(actor, 'エレナの娘')) {
    const dead = sideList(st, actor.side)
      .filter((c) => c.hp <= 0)
      .sort((a, b) => a.position - b.position)[0];
    if (dead) {
      dead.hp = 1;
      dead.asleep = false;
      dead.confused = false;
      logLine(st, `${actor.name}のエレナの娘: ${dead.name}がHP1で蘇生`);
      return;
    }
  }
  actor.defending = true;
  if (actor.breathKinds > 0) actor.breathUses += 1; // 1種類・1回分（上限なし）
  if (hasSkill(actor, '防御回復')) {
    const recoverable = Object.keys(actor.spellUses).filter(
      (n) => actor.spellUses[n] < (actor.spellUseCaps[n] ?? 1)
    );
    if (recoverable.length > 0) {
      const name = recoverable[Math.floor(st.rng() * recoverable.length)];
      actor.spellUses[name] += 1;
    }
  }
  for (const [needle, kind] of [
    ['防御結界(物理)', 'phys'],
    ['防御結界(魔法)', 'magic'],
    ['防御結界(ブレス)', 'breath'],
  ] as [string, BarrierKind][]) {
    if (hasSkill(actor, needle)) st.barriers[actor.side][kind] += 1; // 加算ルール
  }
  repairDegradation(st, actor);
  logLine(st, `${actor.name}は防御した`);
}

/** 劣化修復機能Lv◯: Lv%〜3Lv%回復（最高Lvのみ、修復機能強化で増量） */
function repairDegradation(st: BattleState, actor: Combatant) {
  let maxLv = 0;
  let enhancePct = 0;
  for (const s of actor.skills) {
    const m = s.match(/劣化修復機能Lv(\d+)/);
    if (m) maxLv = Math.max(maxLv, Number(m[1]));
    const e = s.match(/\[\+(\d+(?:\.\d+)?)%\]修復機能強化/);
    if (e) enhancePct += Number(e[1]);
  }
  if (maxLv <= 0 || actor.degradationPct <= 0) return;
  const amount = (maxLv + st.rng() * 2 * maxLv) * (1 + enhancePct / 100);
  actor.degradationPct = Math.max(0, actor.degradationPct - amount);
}

type ActionChoice =
  | { kind: 'breath' | 'physical' | 'defend' }
  | { kind: 'priest'; plan: PriestPlan }
  | { kind: 'mage'; spell: string };

/**
 * 行動選択: キャラ別行動率で優先順位順に判定する（Wiki行動の優先順位）。
 * ブレス（30〜70%）> 僧侶魔法 > 魔法使い魔法 > 物理 > 防御。
 * 例: 全50%ならブレス1/2・僧侶1/4・魔法1/8・物理1/16・防御1/16。
 * ブレス/魔法は使用回数が残っていない場合、僧侶魔法は使用条件を
 * 満たさない場合はその段を飛ばして次の優先順位へ落とす。
 * 魔法使い魔法の選択は使用可能な呪文を魔法Lv順に並べ、
 * 重み1:3:5:…（後から覚えるものほど使いやすい）で選ぶ。
 * アタックアップはPT内で使用済みなら候補から外す。
 */
function chooseAction(st: BattleState, actor: Combatant): ActionChoice {
  const rates = actor.rates;
  if (actor.breathKinds > 0 && actor.breathUses > 0 && st.rng() * 100 < rates.breathPct) {
    return { kind: 'breath' };
  }
  if (!actor.confused && actor.priestSpells.length > 0) {
    const plan = planPriest(st, actor);
    if (plan && st.rng() * 100 < rates.priestPct) return { kind: 'priest', plan };
  }
  const partyAttackUp = sideList(st, actor.side).some((c) => c.attackUp);
  const usableMage = MAGE_SPELL_ORDER.filter(
    (n) =>
      actor.mageSpells.includes(n) &&
      (actor.spellUses[n] ?? 0) > 0 &&
      !(n === 'アタックアップ' && (partyAttackUp || actor.confused))
  );
  if (usableMage.length > 0 && st.rng() * 100 < rates.magePct) {
    const weights = usableMage.map((_, i) => 2 * i + 1);
    let r = st.rng() * weights.reduce((x, y) => x + y, 0);
    for (let i = 0; i < usableMage.length; i++) {
      r -= weights[i];
      if (r <= 0) return { kind: 'mage', spell: usableMage[i] };
    }
    return { kind: 'mage', spell: usableMage[usableMage.length - 1] };
  }
  if (st.rng() * 100 < rates.attackPct) return { kind: 'physical' };
  return { kind: 'defend' };
}

/** 使用可能な魔法使い魔法（魔法Lv順、アタックアップ使用済み除外） */
function usableMageSpells(st: BattleState, actor: Combatant): string[] {
  const partyAttackUp = sideList(st, actor.side).some((c) => c.attackUp);
  return MAGE_SPELL_ORDER.filter(
    (n) =>
      actor.mageSpells.includes(n) &&
      (actor.spellUses[n] ?? 0) > 0 &&
      !(n === 'アタックアップ' && (partyAttackUp || actor.confused))
  );
}

/** 魔法使い魔法を重み1:3:5:…で選ぶ */
function pickMageSpell(st: BattleState, usable: string[]): string {
  const weights = usable.map((_, i) => 2 * i + 1);
  let r = st.rng() * weights.reduce((x, y) => x + y, 0);
  for (let i = 0; i < usable.length; i++) {
    r -= weights[i];
    if (r <= 0) return usable[i];
  }
  return usable[usable.length - 1];
}

/**
 * 魔法行動の選択（連続行動用）。僧侶魔法は使用条件＋僧侶魔法使用率、
 * 魔法使い魔法は mageGate='rate' なら魔法使用率で判定し、
 * 'always' なら回数があれば必ず使う（剣と魔法の魔法側）。
 */
function magicChoice(
  st: BattleState,
  actor: Combatant,
  opts: { priestAllowed: boolean; mageGate: 'rate' | 'always' }
): ActionChoice | null {
  if (opts.priestAllowed && !actor.confused && actor.priestSpells.length > 0) {
    const plan = planPriest(st, actor);
    if (plan && st.rng() * 100 < actor.rates.priestPct) return { kind: 'priest', plan };
  }
  const usable = usableMageSpells(st, actor);
  if (usable.length > 0 && (opts.mageGate === 'always' || st.rng() * 100 < actor.rates.magePct)) {
    return { kind: 'mage', spell: pickMageSpell(st, usable) };
  }
  return null;
}

/** 選択した行動1回分の実行（追撃・反撃・二天一流の反応含む） */
function executeChoice(st: BattleState, actor: Combatant, choice: ActionChoice, foes: Combatant[]) {
  if (actor.hp <= 0) return;
  if (choice.kind === 'defend') {
    defendAction(st, actor);
  } else if (choice.kind === 'breath') {
    const breathResult = breathAttack(st, actor, foes);
    processCounters(st, actor, 'magic', new Set(), new Set(), breathResult.fallen);
    processNitenReaction(st, actor);
  } else if (choice.kind === 'priest') {
    priestAction(st, actor, choice.plan);
  } else if (choice.kind === 'mage' && choice.spell === 'アタックアップ') {
    consumeSpell(st, actor, 'アタックアップ');
    // PT全体の物理ダメージ1.6倍・戦闘中永続（使用者が倒れても継続）
    for (const c of sideList(st, actor.side)) c.attackUp = true;
    logLine(st, `${actor.name}のアタックアップ`);
  } else if (choice.kind === 'mage') {
    const targets = actor.confused ? sideList(st, actor.side) : foes;
    const magicResult = magicAttack(st, actor, targets, choice.spell);
    // 魔法支援・群れ追う者は効果が及んだ場合のみ、相手の追撃が反撃より先
    processMagicFollows(st, actor, magicResult);
    processCounters(st, actor, 'magic', magicResult.effected, new Set(), magicResult.fallen);
    processNitenReaction(st, actor);
  } else {
    performPhysical(st, actor, foes);
  }
}

/**
 * 行動回数1回分の実行。連続詠唱・剣と魔法は「連続行動」分類で、
 * 行動回数1回分に対して連続した2回の行動を行う（行動回数3回なら
 * 魔法使用回数があれば実質6回行動）。
 * - 剣と魔法: 魔法使用率=魔法を先に使用する確率。
 *   ①攻撃100%・魔法0%: 物理→魔法（魔法使い魔法のみ。僧侶魔法は
 *     魔法使用率0%だと一切使用しない）
 *   ②攻撃100%・魔法100%: 魔法→物理（魔法使い/僧侶魔法共通）
 *   ③攻撃0%・魔法100%: 魔法のみ（連続2回とも魔法）
 * - 連続詠唱: 魔法を2回唱える。唱える魔法が無ければ通常行動1回に落とす。
 * ブレスが選ばれた場合は単独行動とする近似。
 */
function executeActorAction(st: BattleState, actor: Combatant, foes: Combatant[]) {
  if (!actor.swordMagic && !actor.continuousCast) {
    executeChoice(st, actor, chooseAction(st, actor), foes);
    return;
  }
  if (
    actor.breathKinds > 0 &&
    actor.breathUses > 0 &&
    st.rng() * 100 < actor.rates.breathPct
  ) {
    executeChoice(st, actor, { kind: 'breath' }, foes);
    return;
  }
  if (actor.swordMagic) {
    const doMagic = () => {
      const choice = magicChoice(st, actor, {
        priestAllowed: actor.rates.magePct > 0,
        mageGate: 'always',
      });
      if (choice) executeChoice(st, actor, choice, foes);
    };
    const doPhysical = () => {
      if (actor.hp <= 0) return;
      if (st.rng() * 100 < actor.rates.attackPct) {
        executeChoice(st, actor, { kind: 'physical' }, foes);
      } else {
        executeChoice(st, actor, { kind: 'defend' }, foes);
      }
    };
    if (actor.rates.attackPct <= 0) {
      doMagic();
      doMagic();
    } else if (st.rng() * 100 < actor.rates.magePct) {
      doMagic();
      doPhysical();
    } else {
      doPhysical();
      doMagic();
    }
    return;
  }
  // 連続詠唱
  const first = magicChoice(st, actor, { priestAllowed: true, mageGate: 'rate' });
  if (!first) {
    // 唱える魔法が無い/使用率で外れた場合は通常行動1回分に落とす近似
    executeChoice(
      st,
      actor,
      st.rng() * 100 < actor.rates.attackPct ? { kind: 'physical' } : { kind: 'defend' },
      foes
    );
    return;
  }
  executeChoice(st, actor, first, foes);
  const second = magicChoice(st, actor, { priestAllowed: true, mageGate: 'rate' });
  if (second) executeChoice(st, actor, second, foes);
}


// ---------- 先制行動・特殊攻撃（第4段） ----------

/**
 * 魔法回復量を用いる特殊攻撃1ヒット（光の斬撃・アンチ・ヒーリング、確定式）。
 * 緑=呪文攻撃との相違部分、青緑=アンチ・ヒーリングのみ、黄土=光の斬撃のみ:
 * [{緑:魔法回復量×乱数A×緑:スキル係数
 *   − 魔法防御力×(乱数A−青緑:0.5※)
 *   + 緑:スキル基本値×(1+Lv/20)×黄土:追加ダメージボーナス}
 *  ×黄土:0.5※×Lv制限×青緑:初撃ボーナス
 *  + (緑:魔法回復量×0.1 + 緑:スキル基本値×(1+Lv/20)×0.2)×乱数B]
 *  × 与ダメージ補正 × 被ダメージ補正
 * ※通常攻撃と同じ必殺率で必殺が発動し、必殺関連補正が加わり追撃可能。
 * アンチ・ヒーリングは魔法回復量に応じた本体威力ボーナス（表）を本体部分へ。
 * 初撃ボーナス判定は魔法回復量−魔法防御力×3で近似する。
 */
function healMagicHit(
  st: BattleState,
  actor: Combatant,
  target: Combatant,
  kind: 'light' | 'anti',
  opts: { crit?: boolean; nthHitOnTarget?: number } = {}
): { dmg: number; fallen: boolean } {
  const coef = kind === 'light' ? 0.6 : 0.3;
  const baseVal = kind === 'light' ? 100 : 50;
  const addDmg = baseVal * (1 + actor.level / 20);
  const mdef = degraded(target.mdef, target);
  const defRand = randA(st.rng, target.base.luk);
  const body =
    actor.heal * randA(st.rng, actor.base.luk) * coef -
    mdef * (kind === 'anti' && opts.crit ? Math.max(0, defRand - 0.5) : defRand) +
    addDmg *
      (kind === 'light'
        ? additionalDamageBonus(actor.hit, degraded(target.eva, target), opts.nthHitOnTarget ?? 1)
        : 1);
  const bodyAdjusted =
    body *
    (kind === 'anti' ? antiHealingBonus(actor.heal) : 1) *
    (kind === 'light' ? 0.5 : 1) *
    lvLimit(actor.level) *
    (kind === 'anti' && body > 0 ? firstStrikeBonus(actor.heal, mdef) : 1);
  const pierce = (actor.heal * 0.1 + addDmg * 0.2) * randB(st.rng, actor.base.luk);
  // 与ダメージ補正: 魔法威力・戦闘中補正・種族特効（光の斬撃）・必殺威力。
  // 被ダメージ補正: 魔法耐性・必殺耐性（必殺時）
  let dmg =
    (bodyAdjusted + pierce) *
    actor.magPower *
    blessingMult(st, actor) *
    st.amplify[actor.side].magic *
    battleBuffMult(st, actor) *
    target.magicResist;
  if (kind === 'light') dmg *= tokkoMult(actor, target);
  if (opts.crit) {
    dmg *=
      actor.critPower *
      (hasBaseSkill(actor, '隠れ身') ? 1.3 : 1) *
      target.critResist;
  }
  const dealt = dealDamage(st, target, Math.max(0, dmg), 'magic');
  return { dmg: dealt.dmg, fallen: dealt.fallen };
}

/**
 * [戦術]光の斬撃: 先制行動で精神x1.5%発動。係数0.60・基本値100。
 * 攻撃回数は ceil(通常攻撃回数/3)+1（上限99）、必中・減衰なし。
 * 必殺は通常攻撃と同じ必殺率でヒットごとに判定し、追撃も可能。
 * 種族特効が効く。倒した数x5%の激闘が付与される。
 */
function lightSlash(st: BattleState, actor: Combatant) {
  const foes = foesOf(st, actor);
  const hits = Math.min(99, Math.ceil(effectiveHits(actor) / 3) + 1);
  const hitsOnTarget = new Map<Combatant, number>();
  const perTargetDamage = new Map<Combatant, number>();
  let total = 0;
  let kills = 0;
  let anyCrit = false;
  for (let i = 0; i < hits; i++) {
    const target = pickTarget(st, foes);
    if (!target) break;
    const nth = (hitsOnTarget.get(target) ?? 0) + 1;
    hitsOnTarget.set(target, nth);
    const crit = st.rng() * 100 < actor.critPct;
    if (crit) anyCrit = true;
    const hit = healMagicHit(st, actor, target, 'light', { crit, nthHitOnTarget: nth });
    total += hit.dmg;
    perTargetDamage.set(target, (perTargetDamage.get(target) ?? 0) + hit.dmg);
    if (hit.fallen && target.hp <= 0) kills += 1;
  }
  if (kills > 0) actor.gekitouPct += kills * 5;
  logDamageByTarget(st, `${actor.name}の光の斬撃: ${hits}回`, perTargetDamage);
  // 必殺が発動していれば味方の追撃が可能（確定仕様）
  if (anyCrit && total > 0) processCritFollows(st, actor);
}

/** アンチ・ヒーリングの魔法回復量ボーナス（Wiki表） */
function antiHealingBonus(heal: number): number {
  const table: [number, number][] = [
    [64000, 6.5], [48000, 5.4], [32000, 4.5], [16000, 3.75],
    [8000, 2.85], [4000, 2.2], [2000, 1.7], [1000, 1.3],
  ];
  for (const [threshold, mult] of table) if (heal >= threshold) return mult;
  return 1;
}

/**
 * [戦術]アンチ・ヒーリング: 通常攻撃が魔法回復量依存の魔法攻撃に変化。
 * 係数0.30・基本値50、攻撃回数1回固定、命中判定・必殺あり、劣化が進む。
 * 種族特効・隊列補正は無効。再攻撃は繋がらず、追撃は両方着火可能。
 */
function antiHealingAttack(
  st: BattleState,
  actor: Combatant,
  foes: Combatant[]
): PhysResult {
  const crit = st.rng() * 100 < actor.critPct;
  const result: PhysResult = {
    crit,
    hitCount: 0,
    total: 0,
    hitTargets: new Set(),
    evadedBy: new Set(),
    fallen: new Set(),
    lastHitKilled: false,
    interrupted: false,
  };
  let target = pickTarget(st, foes);
  if (!target) return result;
  target = applyKabau(st, target, 60);
  const evaEff =
    degraded(target.eva * (1 + target.buffZone / 100), target) *
    (target.asleep ? 1 / 3 : 1) *
    (0.5 + 0.5 * (target.hp / target.maxHp));
  const hitEff = actor.hit * (1 + actor.buffZone / 100) * accelHitMult(actor);
  if (!hitChance(st, actor, target, hitEff, evaEff)) {
    result.evadedBy.add(target);
    logLine(st, `${actor.name}のアンチ・ヒーリング: 外れた`);
    return result;
  }
  result.hitCount = 1;
  result.hitTargets.add(target);
  const hit = healMagicHit(st, actor, target, 'anti', { crit });
  result.total = hit.dmg;
  if (hit.fallen) result.fallen.add(target);
  result.lastHitKilled = hit.fallen && target.hp <= 0;
  applyPhysicalDegradation(target);
  if (hasBaseSkill(actor, '加速')) actor.accelHits += 1;
  if (target.hp > 0 && actor.sleepAttack && !target.asleep) {
    if (sleepAttackChance(st, actor, target, 'magic')) {
      target.asleep = true;
      logLine(st, `  ${target.name}は眠ってしまった`);
      tryInstantCure(st, target);
    }
  }
  // 吸収能力も有効（Wikiアンチ・ヒーリング）
  if (hit.dmg > 0 && actor.hp > 0) {
    let pct = 0;
    let maxLv = 0;
    for (const s of actor.skills) {
      const m = s.match(/\[(\d+(?:\.\d+)?)%\]吸収能力Lv(\d+)/);
      if (m) {
        pct += Number(m[1]);
        maxLv = Math.max(maxLv, Number(m[2]));
      }
    }
    if (pct > 0) {
      const cap = (actor.maxHp * (20 + 4 * maxLv)) / 100;
      const heal = Math.min(cap, (hit.dmg * pct) / 100) * healBarrierMult(st, actor.side);
      actor.hp = Math.min(actor.maxHp, actor.hp + Math.floor(heal));
    }
  }
  logLine(
    st,
    `${actor.name}のアンチ・ヒーリング${crit ? '（必殺）' : ''}: ${target.name}に${hit.dmg}ダメージ`
  );
  return result;
}

/**
 * 先制行動（ターン開始時）。発動順は敏捷順で近似し、
 * 先制攻撃への追撃・反撃は繋げない近似とする。
 */
function processPreemptive(st: BattleState) {
  const actors = [...st.allies, ...st.enemies]
    .filter((c) => c.hp > 0 && !c.asleep)
    .sort((a, b) => b.base.agi - a.base.agi || a.position - b.position);
  for (const actor of actors) {
    if (actor.hp <= 0) continue;
    if (alive(foesOf(st, actor)).length === 0) break;
    const foes = foesOf(st, actor);
    // 光の斬撃（精神x1.5%）
    if (hasBaseSkill(actor, '光の斬撃')) {
      const rate = skillRate(actor, '光の斬撃', (c) => c.base.spr * 1.5);
      if (roll(st, rate)) lightSlash(st, actor);
    }
    // 招雷: [戦術]は毎ターン確定で敵全体、[雷鳥Lv99]は敏捷x1.0%で6〜12体（9体近似）
    if (actor.hp > 0 && hasBaseSkill(actor, '招雷')) {
      const isTactics = (baseSkillLabel(actor, '招雷') ?? '').includes('戦術');
      const rate = isTactics ? 100 : skillRate(actor, '招雷', (c) => c.base.agi);
      if (roll(st, rate)) {
        const thunderCutter = alive(foes).find((c) => hasSkill(c, '雷切り'));
        if (thunderCutter) {
          // 雷切り: 招雷の全攻撃が集中し、(全能力値合計-120)%で無効化
          const count = alive(foes).length;
          const nullifyRate = Math.max(0, baseSum(thunderCutter) - 120);
          let landed = 0;
          for (let i = 0; i < count; i++) {
            if (st.rng() * 100 >= nullifyRate) landed += 1;
          }
          for (let i = 0; i < landed && thunderCutter.hp > 0; i++) {
            magicAttack(st, actor, foes, 'サンダーボルト', {
              fixedTarget: thunderCutter,
              consume: false,
              label: '招雷',
            });
          }
          logLine(st, `  ${thunderCutter.name}の雷切り: ${count - landed}発を無効化`);
        } else {
          magicAttack(st, actor, foes, 'サンダーボルト', {
            consume: false,
            label: '招雷',
            targetCount: isTactics ? alive(foes).length : 9,
          });
        }
      }
    }
    // 絶対零度: 毎ターン確定、ブリザード対応＋スリープクラウド効果。
    // 眠った相手は1/2で即死する
    if (actor.hp > 0 && hasBaseSkill(actor, '絶対零度')) {
      const result = magicAttack(st, actor, foes, 'ブリザード', {
        consume: false,
        label: '絶対零度',
      });
      for (const target of alive(foes).sort((a, b) => a.position - b.position)) {
        if (result.effected.size > 0 && !target.asleep) {
          if (sleepCloudChance(st, actor, target)) {
            target.asleep = true;
            logLine(st, `  ${target.name}は凍りついて眠った`);
            if (st.rng() < 0.5) {
              target.hp = 0;
              logLine(st, `  ${target.name}は絶対零度で即死した`);
              if (!tryDeathmarch(st, target)) tryRescue(st, target);
            } else {
              tryInstantCure(st, target);
            }
          }
        }
      }
    }
    // ターン指定魔法（敵6〜12体=9体近似、対応呪文の倍率）
    const turnSpells: [string, number, string, number][] = [
      ['フロストノヴァ', 4, 'ブリザード', 2.5],
      ['メギドフレイム', 8, 'ファイヤーボール', 3],
      ['サンダーストーム', 12, 'サンダーボルト', 2],
      ['マジックレーザー', 16, 'マジックアロー', 3],
    ];
    for (const [name, turn, spell, mult] of turnSpells) {
      if (actor.hp > 0 && st.turn === turn && hasBaseSkill(actor, name)) {
        magicAttack(st, actor, foes, spell, {
          consume: false,
          label: name,
          powerMult: mult,
          targetCount: 9,
        });
      }
    }
    // 核爆弾: 20ターン目開始時、自身を含む敵味方全体にニュークリア
    if (actor.hp > 0 && st.turn === 20 && hasBaseSkill(actor, '核爆弾')) {
      magicAttack(st, actor, foes, 'ニュークリア', {
        consume: false,
        label: '核爆弾',
        explicitTargets: [...st.allies, ...st.enemies],
      });
    }
    // 熱風: [戦術]は毎ターン確定、[火鳥Lv99]は敏捷x1.0%。ブレス扱いで近似
    if (actor.hp > 0 && hasBaseSkill(actor, '熱風')) {
      const isTactics = (baseSkillLabel(actor, '熱風') ?? '').includes('戦術');
      const rate = isTactics ? 100 : skillRate(actor, '熱風', (c) => c.base.agi);
      if (roll(st, rate)) {
        breathAttack(st, actor, foes, { consume: false, noStrong: true, label: '熱風' });
      }
    }
    // アシッドブレス: (全能力値合計-107.5)x0.4%、残装甲5%劣化
    if (actor.hp > 0 && hasBaseSkill(actor, 'アシッドブレス')) {
      const rate = skillRate(actor, 'アシッドブレス', (c) =>
        bigRiseRate((baseSum(c) - 107.5) * 0.4)
      );
      if (roll(st, rate)) {
        breathAttack(st, actor, foes, {
          consume: false,
          noStrong: true,
          armorBreakPct: 5,
          label: 'アシッドブレス',
        });
      }
    }
    // 先制ブレス: 体力x1.0%。ブレス回数は減らず、強烈なブレスにならない。
    // 回数が残っていない状態で発動すると1回分増える
    if (actor.hp > 0 && hasBaseSkill(actor, '先制ブレス')) {
      const rate = skillRate(actor, '先制ブレス', (c) => c.base.vit);
      if (roll(st, rate)) {
        const wasEmpty = actor.breathUses <= 0;
        breathAttack(st, actor, foes, {
          consume: false,
          noStrong: true,
          label: '先制ブレス',
        });
        if (wasEmpty && actor.breathKinds > 0) actor.breathUses += 1;
      }
    }
  }
}

// ---------- 割り込み行動（追撃・反撃・再攻撃・二天一流） ----------
// 連携可否表は記号が画像で読めないため、表の下の詳細文章から復元した
// 組み合わせで実装する（反撃の必殺→追撃、二天一流→無双連撃/[戦術]再攻撃、
// 魔法反撃→魔法支援/群れ追う者、パリィ中断後は闘争心以外の再攻撃不可）。
// 反撃→反撃・魔剣術等は本文に手がかりが少なく近似として繋げない。
// 順序は近似: 元行動 → 追撃 → 反撃 → 再攻撃 → 二天一流の反応。

function foesOf(st: BattleState, c: Combatant): Combatant[] {
  return sideList(st, c.side === 'ally' ? 'enemy' : 'ally');
}

/** 反撃率への補正: 反撃回避・被反撃率・反撃無効・反撃適正 */
function counterRate(defender: Combatant, attacker: Combatant, baseRate: number): number {
  if (hasSkill(attacker, '反撃無効')) return 0;
  let rate = baseRate * (attacker.counterResistPct / 100);
  for (const s of attacker.skills) {
    const m = s.match(/\[(\d+)\/(\d+)\]反撃回避/);
    if (m) rate *= Number(m[1]) / Number(m[2]);
  }
  for (const s of defender.skills) {
    const m = s.match(/\[(?:x)?(\d+(?:\.\d+)?)倍\]反撃適正/);
    if (m) rate *= Number(m[1]);
  }
  return Math.min(95, rate);
}

function roll(st: BattleState, ratePct: number): boolean {
  return ratePct > 0 && st.rng() * 100 < ratePct;
}

/** 反撃の物理攻撃（必殺率50%・攻撃回数30%、マスター職業スキルは70%・40%） */
function counterPhysical(st: BattleState, defender: Combatant, attacker: Combatant, name: string) {
  const masterJob = isMasterSkill(defender, name);
  performPhysical(st, defender, foesOf(st, defender), {
    kind: 'counter',
    label: `反撃[${name}]`,
    critMult: masterJob ? 0.7 : 0.5,
    hitsRatePct: masterJob ? 40 : 30,
    fixedTarget: attacker,
  });
}

/**
 * 反撃判定。attackKind='phys' は打ち合い/反骨精神/達人/鉄拳制裁/守護獣/
 * 魔法反撃/ブレス反撃、'magic' は勇猛果敢。怒りの一撃は両方で判定する。
 */
function processCounters(
  st: BattleState,
  actor: Combatant,
  attackKind: 'phys' | 'magic',
  hitTargets: Set<Combatant>,
  evadedBy: Set<Combatant>,
  fallen: Set<Combatant>
) {
  if (st.interruptDepth > 30) return;
  const defenders = sideList(st, actor.side === 'ally' ? 'enemy' : 'ally')
    // 魔法反撃だけは攻撃行動率0%でも発動する（Wiki追撃・反撃・再攻撃）
    .filter((c) => c.hp > 0 && !c.asleep && (c.rates.attackPct > 0 || hasBaseSkill(c, '魔法反撃')))
    .sort((a, b) => a.position - b.position);
  for (const defender of defenders) {
    if (actor.hp <= 0) break;
    const wasHit = hitTargets.has(defender);
    const wasEvaded = evadedBy.has(defender);
    const canPhys = canInterrupt(defender);
    if (attackKind === 'phys') {
      // 打ち合い（力×0.9%/マスター力×1.2%）→ 失敗したら反骨精神15%
      let countered = false;
      if (canPhys && wasHit && hasBaseSkill(defender, '打ち合い')) {
        const rate = skillRate(defender, '打ち合い', (c) =>
          c.base.str * (isMasterSkill(c, '打ち合い') ? 1.2 : 0.9)
        );
        if (roll(st, counterRate(defender, actor, rate))) {
          counterPhysical(st, defender, actor, '打ち合い');
          countered = true;
        }
      }
      if (canPhys && !countered && wasHit && hasBaseSkill(defender, '反骨精神')) {
        const rate = skillRate(defender, '反骨精神', () => 15);
        if (roll(st, counterRate(defender, actor, rate))) {
          counterPhysical(st, defender, actor, '反骨精神');
        }
      }
      // 達人（敏捷×0.8%/マスター敏捷×1.0%）: かわした時に反撃
      if (canPhys && actor.hp > 0 && wasEvaded && hasBaseSkill(defender, '達人')) {
        const rate = skillRate(defender, '達人', (c) =>
          c.base.agi * (isMasterSkill(c, '達人') ? 1 : 0.8)
        );
        if (roll(st, counterRate(defender, actor, rate))) {
          counterPhysical(st, defender, actor, '達人');
        }
      }
      // 鉄拳制裁15%: 格闘時（近距離武器なしを近似）に、かわした時に反撃
      if (canPhys && actor.hp > 0 && wasEvaded && !defender.melee && hasBaseSkill(defender, '鉄拳制裁')) {
        if (roll(st, counterRate(defender, actor, 15))) {
          counterPhysical(st, defender, actor, '鉄拳制裁');
        }
      }
      // 守護獣（体力×0.8%）: 自身と後列の味方が物理攻撃を受けた時に反撃
      if (canPhys && actor.hp > 0 && wasHit && hasBaseSkill(defender, '守護獣')) {
        const backHit = [...hitTargets].some(
          (x) => x.side === defender.side && x.position > defender.position
        );
        if (backHit) {
          const rate = skillRate(defender, '守護獣', (c) => c.base.vit * 0.8);
          if (roll(st, counterRate(defender, actor, rate))) {
            counterPhysical(st, defender, actor, '守護獣');
          }
        }
      }
      // 魔法反撃15%: マジックアローで反撃（攻撃回数20%: 1回64%/2回32%/3回4%）。
      // 呪文使用率0%・攻撃行動率0%でも発動する。
      if (actor.hp > 0 && wasHit && hasBaseSkill(defender, '魔法反撃')) {
        const rate = skillRate(defender, '魔法反撃', () => 15);
        if (roll(st, counterRate(defender, actor, rate))) {
          const r = st.rng();
          const arrows = r < 0.64 ? 1 : r < 0.96 ? 2 : 3;
          const counterResult = magicAttack(st, defender, foesOf(st, defender), 'マジックアロー', {
            fixedTarget: actor,
            arrowCount: arrows,
            consume: false,
            label: '魔法反撃',
          });
          // 連携表復元: 魔法反撃は魔法攻撃のため、味方の魔法支援・
          // 群れ追う者が繋がる（本文推定）
          processMagicFollows(st, defender, counterResult);
        }
      }
      // ブレス反撃15%: ブレスで反撃（Lv80以上で2回、強烈なブレスも可能）
      if (canPhys && actor.hp > 0 && wasHit && hasBaseSkill(defender, 'ブレス反撃')) {
        const rate = skillRate(defender, 'ブレス反撃', () => 15);
        if (roll(st, counterRate(defender, actor, rate))) {
          breathAttack(st, defender, foesOf(st, defender), {
            consume: false,
            count: defender.level >= 80 ? 2 : 1,
            label: 'ブレス反撃',
          });
        }
      }
    } else {
      // 勇猛果敢15%: 魔法攻撃を受けた時に反撃
      if (canPhys && wasHit && hasBaseSkill(defender, '勇猛果敢')) {
        const rate = skillRate(defender, '勇猛果敢', () => 15);
        if (roll(st, counterRate(defender, actor, rate))) {
          counterPhysical(st, defender, actor, '勇猛果敢');
        }
      }
    }
    // 怒りの一撃50%: PTメンバーが倒された時に反撃（自身が倒れて救出された場合も可）
    if (canPhys && actor.hp > 0 && fallen.size > 0 && hasBaseSkill(defender, '怒りの一撃')) {
      const allyFallen = [...fallen].some((x) => x.side === defender.side);
      if (allyFallen && roll(st, counterRate(defender, actor, 50))) {
        counterPhysical(st, defender, actor, '怒りの一撃');
      }
    }
  }
}

/** 味方の魔法に追撃する魔法支援・群れ追う者（効果が及んだ場合のみ） */
function processMagicFollows(st: BattleState, actor: Combatant, result: MagicResult) {
  if (result.effected.size === 0 || st.interruptDepth > 30) return;
  const followers = alive(sideList(st, actor.side))
    .filter((c) => c !== actor && canInterrupt(c))
    .sort((a, b) => a.position - b.position);
  for (const follower of followers) {
    if (alive(foesOf(st, follower)).length === 0) break;
    if (hasBaseSkill(follower, '魔法支援')) {
      // 10+敏捷×1.0%（マスター20+敏捷×1.2%）。攻撃力60%（マスター80%）、必殺率・攻撃回数50%
      const rate = skillRate(follower, '魔法支援', (c) =>
        isMasterSkill(c, '魔法支援') ? 20 + c.base.agi * 1.2 : 10 + c.base.agi
      );
      if (roll(st, rate)) {
        performPhysical(st, follower, foesOf(st, follower), {
          kind: 'follow',
          label: '追撃[魔法支援]',
          atkMult: isMasterSkill(follower, '魔法支援') ? 0.8 : 0.6,
          critMult: 0.5,
          hitsRatePct: 50,
        });
      }
    }
    if (hasBaseSkill(follower, '群れ追う者')) {
      // 知恵×1.0%。必殺率・攻撃回数・命中率50%低下
      const rate = skillRate(follower, '群れ追う者', (c) => c.base.wis);
      if (roll(st, rate)) {
        performPhysical(st, follower, foesOf(st, follower), {
          kind: 'follow',
          label: '追撃[群れ追う者]',
          critMult: 0.5,
          hitsRatePct: 50,
          hitMult: 0.5,
        });
      }
    }
  }
}

/** 味方の必殺攻撃に追撃する狩人の追撃（再攻撃系・必殺魔法・追撃自体には繋がらない） */
function processCritFollows(st: BattleState, actor: Combatant) {
  if (st.interruptDepth > 30) return;
  const followers = alive(sideList(st, actor.side))
    .filter((c) => c !== actor && canInterrupt(c) && hasBaseSkill(c, '追撃'))
    .sort((a, b) => a.position - b.position);
  for (const follower of followers) {
    if (alive(foesOf(st, follower)).length === 0) break;
    // 8+敏捷×0.5%（マスター16+敏捷×0.6%）。攻撃力60%（マスター80%）、必殺率・攻撃回数50%
    const rate = skillRate(follower, '追撃', (c) =>
      isMasterSkill(c, '追撃') ? 16 + c.base.agi * 0.6 : 8 + c.base.agi * 0.5
    );
    if (roll(st, rate)) {
      performPhysical(st, follower, foesOf(st, follower), {
        kind: 'follow',
        label: '追撃',
        atkMult: isMasterSkill(follower, '追撃') ? 0.8 : 0.6,
        critMult: 0.5,
        hitsRatePct: 50,
      });
    }
  }
}

/** 再攻撃判定（能力低下なし。再攻撃から追撃・再攻撃へは繋がらない） */
function processReattacks(
  st: BattleState,
  actor: Combatant,
  result: PhysResult,
  origin: InterruptKind
) {
  if (!canInterrupt(actor) || st.interruptDepth > 30) return;
  const killed = [...result.fallen].some((x) => x.hp <= 0);
  // パリィ・大盾で中断された攻撃からは、闘争心以外の再攻撃は続かない
  // （連携表復元、本文明記）
  const interrupted = result.interrupted;
  const again = (label: string, hitMult?: number) => {
    if (alive(foesOf(st, actor)).length === 0) return;
    performPhysical(st, actor, foesOf(st, actor), { kind: 'reattack', label, hitMult });
  };
  if (origin === 'normal' || origin === 'niten') {
    // 必殺連撃（敏捷×1.0%/マスター敏捷×1.1%）: 必殺攻撃の後に再攻撃
    if (!interrupted && result.crit && hasBaseSkill(actor, '必殺連撃')) {
      const rate = skillRate(actor, '必殺連撃', (c) =>
        c.base.agi * (isMasterSkill(c, '必殺連撃') ? 1.1 : 1)
      );
      if (roll(st, rate)) again('再攻撃[必殺連撃]');
    }
    // 殺意（敏捷×1.0%）: 敵を倒せた時に再攻撃（二天一流からは発動しない）
    if (!interrupted && origin === 'normal' && killed && hasBaseSkill(actor, '殺意')) {
      const rate = skillRate(actor, '殺意', (c) => c.base.agi);
      if (roll(st, rate)) again('再攻撃[殺意]');
    }
    // [戦術]再攻撃30%: 条件なし（二天一流からも繋がる。連携表復元）
    if (!interrupted && hasBaseSkill(actor, '再攻撃')) {
      if (roll(st, 30)) again('再攻撃');
    }
    // 無双連撃（剣器25%/[戦術]30%）: 再攻撃し続ける（暴走防止に10回まで。
    // 二天一流からも繋がる。連携表復元）
    if (!interrupted && hasBaseSkill(actor, '無双連撃')) {
      const rate = (baseSkillLabel(actor, '無双連撃') ?? '').includes('戦術') ? 30 : 25;
      for (let i = 0; i < 10 && actor.hp > 0 && roll(st, rate); i++) {
        again('再攻撃[無双連撃]');
      }
    }
  }
  if (origin === 'normal' || origin === 'follow' || origin === 'niten') {
    // 闘争心（力×1.0%）: 敵を1体も倒せなかった時に再攻撃（追撃系からは発動する）
    if (!killed && hasBaseSkill(actor, '闘争心')) {
      const rate = skillRate(actor, '闘争心', (c) => c.base.str);
      if (roll(st, rate)) again('再攻撃[闘争心]');
    }
    // 燕返し（敏捷×1.0%）: 攻撃を回避された時に再攻撃（命中精度約1.3倍）
    if (!interrupted && result.evadedBy.size > 0 && hasBaseSkill(actor, '燕返し')) {
      const rate = skillRate(actor, '燕返し', (c) => c.base.agi);
      if (roll(st, rate)) again('再攻撃[燕返し]', 1.3);
    }
  }
}

/** 二天一流の反応: 構えた者が、敵の通常行動に対して30%で攻撃（命中精度半減） */
function processNitenReaction(st: BattleState, actor: Combatant) {
  if (st.interruptDepth > 30 || actor.hp <= 0) return;
  const holders = alive(foesOf(st, actor))
    .filter((c) => c.nitenStance && canInterrupt(c))
    .sort((a, b) => a.position - b.position);
  for (const holder of holders) {
    if (actor.hp <= 0) break;
    const rate = Math.min(95, 30 * (hasSkill(holder, '再攻撃適正') ? 1.5 : 1));
    if (roll(st, rate)) {
      performPhysical(st, holder, foesOf(st, holder), {
        kind: 'niten',
        label: '二天一流',
        hitMult: 0.5,
        fixedTarget: actor,
      });
    }
  }
}

/**
 * 物理攻撃＋割り込み連携の実行。
 * 二天一流の構え: 物理攻撃で敵を倒すと構え直す（攻撃回数2回以上は最後の1回で
 * 倒す必要がある）。構えた後に倒せなかった物理行動で構えは解除される。
 */
function performPhysical(
  st: BattleState,
  actor: Combatant,
  foes: Combatant[],
  opts: PhysOptions = {}
): PhysResult {
  const kind = opts.kind ?? 'normal';
  st.interruptDepth += 1;
  try {
    // アンチ・ヒーリング: 通常攻撃のみ変化（割り込みは物理のまま）。
    // 自身の再攻撃は繋がらず、追撃・反撃（物理/魔法両方）は着火する
    if (kind === 'normal' && hasBaseSkill(actor, 'アンチ・ヒーリング')) {
      const result = antiHealingAttack(st, actor, foes);
      if (result.crit && result.hitCount > 0) processCritFollows(st, actor);
      processCounters(st, actor, 'phys', result.hitTargets, result.evadedBy, result.fallen);
      processCounters(st, actor, 'magic', result.hitTargets, new Set(), result.fallen);
      processNitenReaction(st, actor);
      return result;
    }
    const result = physicalAttack(st, actor, foes, opts);
    const killed = [...result.fallen].some((x) => x.hp <= 0);
    // [剣士Lv70]激闘: 物理攻撃のたびに激闘値+5%（マスター+6%）。
    // [+◯%]激闘は1回あたりの加算に上乗せする近似
    if (kind === 'normal' && hasBaseSkill(actor, '激闘')) {
      let add = isMasterSkill(actor, '激闘') ? 6 : 5;
      for (const s of actor.skills) {
        const m = s.match(/^\[\+(\d+(?:\.\d+)?)%\]激闘$/);
        if (m) add += Number(m[1]);
      }
      actor.gekitouPct += add;
    }
    if (hasBaseSkill(actor, '二天一流')) {
      if (killed && (effectiveHits(actor) <= 1 || result.lastHitKilled)) {
        if (!actor.nitenStance) logLine(st, `  ${actor.name}は構え直した（二天一流）`);
        actor.nitenStance = true;
      } else if (actor.nitenStance && kind !== 'niten') {
        actor.nitenStance = false;
      } else if (kind === 'niten' && !killed) {
        actor.nitenStance = false;
      }
    }
    // 連携表復元: 反撃の必殺からも味方の追撃が繋がる（本文推定。
    // 追撃の除外は再攻撃系・必殺魔法・追撃自体のみ）
    if (
      (kind === 'normal' || kind === 'niten' || kind === 'counter') &&
      result.crit &&
      result.hitCount > 0 &&
      !result.interrupted
    ) {
      processCritFollows(st, actor);
    }
    if (kind !== 'counter') {
      processCounters(st, actor, 'phys', result.hitTargets, result.evadedBy, result.fallen);
    }
    if (kind === 'normal' || kind === 'follow' || kind === 'niten') {
      processReattacks(st, actor, result, kind);
    }
    if (kind === 'normal') processNitenReaction(st, actor);
    return result;
  } finally {
    st.interruptDepth -= 1;
  }
}


/**
 * ターン終了時のステータス上昇（Wiki戦闘データ表）。
 * 毎ターン上昇幅の範囲で上昇し、大幅上昇率で当たると同じ幅を
 * もう一度加算する近似（大幅時の上昇量はWiki未確認）。
 * 累計上限は99%（トランス系は無制限）。
 */
function turnEndBuffs(st: BattleState) {
  const rise = (
    c: Combatant,
    name: string,
    lo: number,
    hi: number,
    bigRate: number
  ): number => {
    let amount = lo + st.rng() * (hi - lo);
    const rate = skillRate(c, name, () => bigRiseRate(bigRate));
    if (roll(st, rate)) amount += lo + st.rng() * (hi - lo);
    return amount;
  };
  for (const c of [...st.allies, ...st.enemies]) {
    if (c.hp <= 0) continue;
    const total = baseSum(c);
    // ゾーン（命中・回避 3〜5%）: (合計-113)x0.3%
    if (hasBaseSkill(c, 'ゾーン')) {
      c.buffZone = Math.min(
        99,
        c.buffZone + rise(c, 'ゾーン', 3, 5, (total - 113) * 0.3)
      );
    }
    // 激昂（攻撃回数・行動速度 3〜5%）:
    // ((力+体力+敏捷)x3+(知恵+精神+運)x2-289)x0.1%
    if (hasBaseSkill(c, '激昂')) {
      const b = c.base;
      const weighted = (b.str + b.vit + b.agi) * 3 + (b.wis + b.spr + b.luk) * 2;
      c.buffGekkou = Math.min(
        99,
        c.buffGekkou + rise(c, '激昂', 3, 5, (weighted - 289) * 0.1)
      );
    }
    // 怒り（攻撃・防御 3〜5%）: (合計+力-135)x0.2%。怒りの一撃とは別
    if (c.skills.some((s) => /怒り(\(|$)/.test(s) && !s.includes('怒りの一撃'))) {
      c.buffAnger = Math.min(
        99,
        c.buffAnger + rise(c, '怒り', 3, 5, (total + c.base.str - 135) * 0.2)
      );
    }
    // タフネス（最大HP 1〜3%）: (合計+体力-135)x0.2%。回復能力より後に発動
    if (hasBaseSkill(c, 'タフネス')) {
      c.buffTough = Math.min(
        99,
        c.buffTough + rise(c, 'タフネス', 1, 3, (total + c.base.vit - 135) * 0.2)
      );
      c.maxHp = Math.round(c.baseMaxHp * (1 + c.buffTough / 100));
    }
    // トランス系（魔法攻撃・行動速度、上限なし）:
    // 大賢者1〜12% > ディープトランス4〜9% > トランス3〜6%（優先順位）
    const tranceRate = (total + c.base.wis - 131) * 0.2;
    if (hasBaseSkill(c, '大賢者')) {
      c.buffTrance += rise(c, '大賢者', 1, 12, tranceRate);
    } else if (hasBaseSkill(c, 'ディープトランス')) {
      c.buffTrance += rise(c, 'ディープトランス', 4, 9, tranceRate);
    } else if (hasBaseSkill(c, 'トランス')) {
      c.buffTrance += rise(c, 'トランス', 3, 6, tranceRate);
    }
  }
}

/** 蘇生時のHP（即時蘇生: 魔法回復量、ただし最大HP5%未満なら5%） */
function reviveHp(c: Combatant): number {
  return Math.min(
    c.maxHp,
    Math.max(1, Math.floor(Math.max(c.heal, c.maxHp * 0.05)))
  );
}

/**
 * ターン終了時の蘇生（最後に発動し、他のスキルの効果を受けない）。
 * 順序はネクロマンサー→リザレクション→即時蘇生の近似。
 */
function turnEndRevives(st: BattleState) {
  // [戦術]ネクロマンサー: 2ターン目から3ターン毎、即時蘇生持ちの味方全員を蘇生。
  // 活性蘇生は発動しない
  if (st.turn >= 2 && (st.turn - 2) % 3 === 0) {
    for (const party of [st.allies, st.enemies]) {
      if (!party.some((c) => c.hp > 0 && hasSkill(c, 'ネクロマンサー'))) continue;
      for (const c of party) {
        if (c.hp <= 0 && hasInstantRevive(st, c)) {
          c.hp = reviveHp(c);
          c.asleep = false;
          c.confused = false;
          logLine(st, `  ネクロマンサー: ${c.name}が蘇生した（HP${c.hp}）`);
        }
      }
    }
  }
  // リザレクション: Lv1=9T、Lv2=7/14T、Lv3=5/10/15Tの終了時に
  // 最前列の死亡した味方1人を、そのキャラの魔法回復量で蘇生
  const resurrectionTurns: Record<number, number[]> = {
    1: [9],
    2: [7, 14],
    3: [5, 10, 15],
  };
  for (const holder of [...st.allies, ...st.enemies]) {
    if (holder.hp <= 0) continue;
    for (const s of holder.skills) {
      const m = s.match(/リザレクションLv(\d+)/);
      if (!m) continue;
      if (!(resurrectionTurns[Number(m[1])] ?? []).includes(st.turn)) continue;
      const dead = sideList(st, holder.side)
        .filter((c) => c.hp <= 0)
        .sort((a, b) => a.position - b.position)[0];
      if (dead) {
        dead.hp = Math.min(dead.maxHp, Math.max(1, Math.floor(dead.heal)));
        dead.asleep = false;
        dead.confused = false;
        logLine(st, `  ${holder.name}のリザレクション: ${dead.name}が蘇生した（HP${dead.hp}）`);
      }
    }
  }
  // [不死Lv50]即時蘇生: 体力x1.0%（[x2.0]で2倍、上限80%）。
  // [戦術]強制蘇生は戦闘中1回目の蘇生が100%。
  // [戦術]活性蘇生は最初の即時蘇生で確実に思い出しHP全快する
  for (const c of [...st.allies, ...st.enemies]) {
    if (c.hp > 0 || !hasInstantRevive(st, c)) continue;
    let rate = instantReviveRate(c);
    if (hasSkill(c, '強制蘇生') && !c.forcedReviveUsed) rate = 100;
    if (st.rng() * 100 >= rate) continue;
    if (hasSkill(c, '強制蘇生')) c.forcedReviveUsed = true;
    const active = hasSkill(c, '活性蘇生') && !c.instantReviveDone;
    c.instantReviveDone = true;
    c.hp = active ? c.maxHp : reviveHp(c);
    c.asleep = false;
    c.confused = false;
    logLine(
      st,
      `  ${c.name}は即時蘇生した（HP${c.hp}）${active ? ' 活性蘇生で全快' : ''}`
    );
  }
}

function runBattle(
  allyInputs: BattleAllyInput[],
  enemyMasters: { master: EnemyMasterRecord; count: number }[],
  rng: () => number,
  maxTurns: number,
  collectLog: boolean
): { outcome: 'win' | 'lose' | 'draw'; turns: number; allies: Combatant[]; log: string[] } {
  const allies = allyInputs.map((input, i) => allyCombatant(input, i));
  const enemies: Combatant[] = [];
  let pos = 0;
  // 同名敵はスロットをまたいでもA/B/C…で区別する（対象別ログ用）
  const nameTotals = new Map<string, number>();
  for (const { master, count } of enemyMasters) {
    nameTotals.set(master.name, (nameTotals.get(master.name) ?? 0) + count);
  }
  const nameSeen = new Map<string, number>();
  for (const { master, count } of enemyMasters) {
    for (let i = 0; i < count; i++) {
      const seen = nameSeen.get(master.name) ?? 0;
      nameSeen.set(master.name, seen + 1);
      const suffix =
        (nameTotals.get(master.name) ?? 0) > 1 ? String.fromCharCode(65 + seen) : '';
      enemies.push(enemyCombatant(master, pos++, suffix));
    }
  }
  const st: BattleState = {
    allies,
    enemies,
    barriers: {
      ally: { phys: 0, magic: 0, breath: 0 },
      enemy: { phys: 0, magic: 0, breath: 0 },
    },
    amplify: {
      ally: { magic: 1, element: {}, breath: 1 },
      enemy: { magic: 1, element: {}, breath: 1 },
    },
    rng,
    log: collectLog ? [] : null,
    turn: 0,
    interruptDepth: 0,
  };

  // [戦術]知の扉: 味方全員の全呪文の初期使用回数を上限無視で+1
  for (const party of [allies, enemies]) {
    if (party.some((c) => hasSkill(c, '知の扉'))) {
      for (const c of party) {
        for (const name of Object.keys(c.spellUses)) c.spellUses[name] += 1;
      }
    }
  }

  for (let turn = 1; turn <= maxTurns; turn++) {
    st.turn = turn;
    logLine(st, `--- ${turn}ターン目 ---`);
    // 10ターン目に呪文使用回数+1回復
    if (turn === 10) {
      for (const c of [...allies, ...enemies]) {
        for (const name of Object.keys(c.spellUses)) {
          c.spellUses[name] = Math.min(c.spellUseCaps[name] ?? 1, c.spellUses[name] + 1);
        }
      }
    }
    // 増幅バフ: 数字のターン開始時に発動しPT全体・永続・上位で上書き。
    // 魔法威力増幅T5=1.6/T10=2.0/T15=3.0/T20=5.0、
    // ◯◯増幅Lv1=1.3/Lv2=2.0/Lv3=2.8（属性別）、
    // ブレス増幅Lv1=1.3/Lv2=2.0/Lv3=2.8/Lv5=3.0/Lv10=5.0/Lv20=10.0。
    // 所持者が発動ターン開始時に生存している場合のみ発動する近似
    for (const c of [...allies, ...enemies]) {
      if (c.hp <= 0) continue;
      const amp = st.amplify[c.side];
      for (const label of c.skills) {
        const t = label.match(/魔法威力増幅T(\d+)/);
        if (t && Number(t[1]) === turn) {
          const mult = ({ 5: 1.6, 10: 2, 15: 3, 20: 5 } as Record<number, number>)[
            Number(t[1])
          ];
          if (mult) amp.magic = Math.max(amp.magic, mult);
        }
        const el = label.match(/(魔矢|炎撃|冷撃|雷撃|核撃)増幅Lv(\d+)/);
        if (el && Number(el[2]) === turn) {
          const mult = ({ 1: 1.3, 2: 2, 3: 2.8 } as Record<number, number>)[
            Number(el[2])
          ];
          if (mult) amp.element[el[1]] = Math.max(amp.element[el[1]] ?? 1, mult);
        }
        const br = label.match(/ブレス増幅Lv(\d+)/);
        if (br && Number(br[1]) === turn) {
          const mult = (
            { 1: 1.3, 2: 2, 3: 2.8, 5: 3, 10: 5, 20: 10 } as Record<number, number>
          )[Number(br[1])];
          if (mult) amp.breath = Math.max(amp.breath, mult);
        }
      }
    }
    // 自動結界Lv◯: ◯ターン目に◯枚（近似解釈）
    for (const c of [...allies, ...enemies]) {
      if (c.hp <= 0) continue;
      for (const [needle, kind] of [
        ['物理結界Lv', 'phys'],
        ['魔法結界Lv', 'magic'],
        ['ブレス結界Lv', 'breath'],
      ] as [string, BarrierKind][]) {
        for (const s of c.skills) {
          const m = s.match(new RegExp(`${needle}(\\d+)`));
          if (m && Number(m[1]) === turn) {
            const store = st.barriers[c.side];
            store[kind] = Math.max(store[kind], Number(m[1]));
          }
        }
      }
    }
    for (const c of [...allies, ...enemies]) {
      c.nitenStance = false;
      c.defending = false;
      c.actedThisTurn = false;
      c.deadAtTurnStart = c.hp <= 0;
      // 幸せのウサギ: 自分以外の生存PTメンバーが所持している数
      c.rabbitBoosts = alive(sideList(st, c.side)).filter(
        (x) => x !== c && hasSkill(x, '幸せのウサギ')
      ).length;
      // 覚醒（(全能力値合計-98)x0.3%）・王者の咆哮（敏捷x0.5%）は毎ターン判定
      c.awakened =
        c.hp > 0 &&
        hasBaseSkill(c, '覚醒') &&
        roll(st, skillRate(c, '覚醒', (x) => bigRiseRate((baseSum(x) - 98) * 0.3)));
      c.roarActive =
        c.hp > 0 &&
        hasBaseSkill(c, '王者の咆哮') &&
        roll(st, skillRate(c, '王者の咆哮', (x) => x.base.agi * 0.5));
      let actions = c.actionsPerTurn;
      // [機械Lv99]シフトアップ: 10ターン目以降行動+1
      if (turn >= 10 && hasBaseSkill(c, 'シフトアップ')) actions += 1;
      // [天妖Lv99]疾風迅雷: 1ターン目のみ行動+1
      if (turn === 1 && hasBaseSkill(c, '疾風迅雷')) actions += 1;
      if (hasSkill(c, '重装') && !hasSkill(c, '重装無効') && turn % 2 === 0) actions = 0;
      if (hasSkill(c, 'まどろみ') && turn % 3 !== 0) actions = 0;
      c.actionsLeft = c.hp > 0 ? actions : 0;
    }

    // 先制行動（光の斬撃・招雷・熱風等）。全滅したら通常行動へ進まない
    processPreemptive(st);
    if (alive(enemies).length === 0) return { outcome: 'win', turns: turn, allies, log: st.log ?? [] };
    if (alive(allies).length === 0) return { outcome: 'lose', turns: turn, allies, log: st.log ?? [] };

    // 行動順決定: 行動ごとに速度を振る
    interface Queued {
      actor: Combatant;
      speed: number;
    }
    const queue: Queued[] = [];
    for (const c of [...allies, ...enemies]) {
      for (let i = 0; i < c.actionsLeft; i++) {
        queue.push({
          actor: c,
          // 激昂・トランスの行動速度上昇を反映
          // 行動速度 = 敏捷²×乱数B×補正（敵マスター254件の行動速度値範囲と全件一致）
          speed:
            c.base.agi *
            c.base.agi *
            randB(rng, c.base.luk) *
            c.speedMult *
            (1 + c.buffGekkou / 100) *
            (1 + c.buffTrance / 100),
        });
      }
    }
    queue.sort((a, b) => b.speed - a.speed);

    for (const { actor } of queue) {
      if (alive(enemies).length === 0 || alive(allies).length === 0) break;
      if (actor.hp <= 0 || actor.deadAtTurnStart) continue;
      if (actor.actionsLeft <= 0) continue;
      actor.actionsLeft -= 1;
      actor.actedThisTurn = true;
      if (actor.asleep) {
        // 自身の行動を消費して起床判定
        if (rng() * 100 < 60 + (actor.base.luk - 10) * 0.75) {
          actor.asleep = false;
          logLine(st, `${actor.name}は目を覚ました`);
        } else {
          logLine(st, `${actor.name}は眠っている`);
        }
        continue;
      }
      // 混乱時: 物理は敵味方両方（自分含む）、魔法は味方のみ（自分含む）、ブレス無影響
      const foes = actor.confused
        ? [...allies, ...enemies]
        : actor.side === 'ally'
          ? enemies
          : allies;
      executeActorAction(st, actor, foes);
    }

    // ターン終了時の発動順（Wiki）: HPダメージ→回復→タフネス等の
    // ステータス上昇→蘇生（最後）
    // 1. HPダメージスキル（[-◯%]HPダメージLv◯）: 回復より先に発動し、
    //    食いしばりは可能。救出・結界・防御は適用しない近似
    for (const c of [...allies, ...enemies]) {
      if (c.hp <= 0) continue;
      for (const s of c.skills) {
        const m = s.match(/\[-(\d+(?:\.\d+)?)%\]HPダメージ/);
        if (!m) continue;
        let dmg = Math.floor((c.maxHp * Number(m[1])) / 100);
        if (c.hp >= 2 && dmg >= c.hp) {
          const rate = hasBaseSkill(c, '最後の戦士')
            ? 100
            : skillRate(c, '危機回避', (x) =>
                x.base.luk * (isMasterSkill(x, '危機回避') ? 1.2 : 1)
              );
          if (rate > 0 && rng() * 100 < rate) dmg = c.hp - 1;
        }
        c.hp = Math.max(0, c.hp - dmg);
        if (c.hp === 0 && !tryDeathmarch(st, c)) {
          logLine(st, `  ${c.name}はHPダメージで倒れた`);
        }
      }
    }
    // 2. 回復能力・全体回復
    for (const c of [...allies, ...enemies]) {
      if (c.hp <= 0) continue;
      for (const s of c.skills) {
        const rec = s.match(/\[(\d+(?:\.\d+)?)%\]回復能力/);
        if (rec) {
          c.hp = Math.min(
            c.maxHp,
            c.hp + Math.floor(((c.maxHp * Number(rec[1])) / 100) * healBarrierMult(st, c.side))
          );
        }
        const all = s.match(/\[(\d+(?:\.\d+)?)%\]全体回復/);
        if (all) {
          for (const f of alive(sideList(st, c.side))) {
            f.hp = Math.min(
              f.maxHp,
              f.hp + Math.floor(((c.heal * Number(all[1])) / 100) * healBarrierMult(st, c.side))
            );
          }
        }
      }
      if (hasSkill(c, '自動劣化修復')) repairDegradation(st, c);
      if (c.confused && rng() < 0.5) c.confused = false;
    }
    // 3. ステータス上昇（タフネスは回復能力より後）
    turnEndBuffs(st);
    // 4. 蘇生は最後
    turnEndRevives(st);

    if (alive(enemies).length === 0) return { outcome: 'win', turns: turn, allies, log: st.log ?? [] };
    if (alive(allies).length === 0) return { outcome: 'lose', turns: turn, allies, log: st.log ?? [] };
  }
  return { outcome: 'draw', turns: maxTurns, allies, log: st.log ?? [] };
}

/** バベル指定階層の敵編成（公式カタログ） */
export function babelFloorEnemies(floor: number): { master: EnemyMasterRecord; count: number }[] {
  const record = createBabelCatalogRecord();
  const entry = record.floors.find((f) => f.floor === floor);
  if (!entry) return [];
  const masterMap = new Map(BABEL_ENEMY_MASTER.map((m) => [m.name, m]));
  const out: { master: EnemyMasterRecord; count: number }[] = [];
  for (const slot of entry.enemies) {
    const master = masterMap.get(slot.masterName ?? slot.name);
    if (master) out.push({ master, count: slot.count ?? 1 });
  }
  return out;
}

export function runBattleMonteCarlo(
  allyInputs: BattleAllyInput[],
  options: BattleSimOptions
): BattleSimResult {
  const trials = Math.max(1, Math.min(10000, Math.floor(options.trials)));
  const maxTurns = options.maxTurns ?? 20;
  const enemyMasters = babelFloorEnemies(options.floor);
  const rng = mulberry32(options.seed);
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let turnSum = 0;
  const deathCounts = allyInputs.map(() => 0);
  const buckets = [
    { label: '0-25%', count: 0 },
    { label: '25-50%', count: 0 },
    { label: '50-75%', count: 0 },
    { label: '75-100%', count: 0 },
  ];
  let remainingSum = 0;
  let log: string[] = [];
  for (let i = 0; i < trials; i++) {
    const result = runBattle(allyInputs, enemyMasters, rng, maxTurns, Boolean(options.collectLog) && i === 0);
    if (i === 0) log = result.log;
    turnSum += result.turns;
    if (result.outcome === 'win') wins += 1;
    else if (result.outcome === 'lose') losses += 1;
    else draws += 1;
    result.allies.forEach((c, idx) => {
      if (c.hp <= 0) deathCounts[idx] += 1;
    });
    const totalMax = result.allies.reduce((x, c) => x + c.maxHp, 0);
    const totalHp = result.allies.reduce((x, c) => x + c.hp, 0);
    const pct = totalMax > 0 ? (totalHp / totalMax) * 100 : 0;
    remainingSum += pct;
    if (result.outcome === 'win') {
      const b = pct < 25 ? 0 : pct < 50 ? 1 : pct < 75 ? 2 : 3;
      buckets[b].count += 1;
    }
  }
  const winRate = wins / trials;
  return {
    floor: options.floor,
    trials,
    seed: options.seed,
    wins,
    losses,
    draws,
    winRate,
    winRateStdErrPct: Math.sqrt((winRate * (1 - winRate)) / trials) * 100,
    avgTurns: turnSum / trials,
    deathRatePct: allyInputs.map((input, i) => ({
      name: input.name,
      pct: (deathCounts[i] / trials) * 100,
    })),
    remainingHpBuckets: buckets,
    avgRemainingHpPct: remainingSum / trials,
    enemyNames: enemyMasters.map(({ master, count }) => `${master.name}×${count}`),
    log,
    approximations: BATTLE_SIM_APPROXIMATIONS,
    unimplemented: BATTLE_SIM_UNIMPLEMENTED,
  };
}
