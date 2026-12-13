<?php

return [

    /*
    |--------------------------------------------------------------------------
    | スプラキャッチ(英単語のミニゲーム)
    |--------------------------------------------------------------------------
    |
    | docs/design/2026-09-29-spru-catch-design.md 3-3・6-1。
    | lanes は列の数(選択肢の数)、fall_ms は受け取る線まで落ちる時間、
    | max_label_width は選択肢の長さの上限(mb_strwidth。全角1文字が2)、reward は正解1問あたりのごほうび。
    |
    */

    'catch' => [
        'catalog' => ['released_on' => null, 'season' => null],
        'category' => '英語を学ぶ',
        'question_count' => 10,
        'review_max' => 6,
        'daily_rewarded_plays' => 3,
        'score' => ['correct' => 10, 'combo_bonus' => 5, 'combo_bonus_from' => 3],
        'difficulties' => [
            '初級' => ['lanes' => 2, 'fall_ms' => 8000, 'max_label_width' => 16, 'reward' => ['xp' => 3, 'point' => 3]],
            '中級' => ['lanes' => 3, 'fall_ms' => 6000, 'max_label_width' => 14, 'reward' => ['xp' => 4, 'point' => 3]],
            '上級' => ['lanes' => 4, 'fall_ms' => 4500, 'max_label_width' => 12, 'reward' => ['xp' => 5, 'point' => 3]],
        ],
        'messages' => [
            'locked' => 'アメリカかイギリスに着くと遊べるよ',
            'empty' => 'この難しさの問題はまだないよ',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | スプラキャッチ(こっき)(国旗のミニゲーム)
    |--------------------------------------------------------------------------
    |
    | docs/design/2026-10-05-flag-catch-design.md 2・5章。英語のスプラキャッチと同じ遊び方。
    | quiz は、難しさごとの問題の出どころ(国旗キャッチ専用のクイズの名前。FlagCatchPlanner が作る)。
    | 点数の決まり(score)は、英語の games.catch.score を共通に使う。選択肢の長さの上限(max_label_width)は持たない。
    |
    */

    'flag_catch' => [
        'catalog' => ['released_on' => null, 'season' => null],
        'question_count' => 10,
        'review_max' => 6,
        'daily_rewarded_plays' => 3,
        'difficulties' => [
            '初級' => ['lanes' => 2, 'fall_ms' => 8000, 'quiz' => '国旗キャッチ 初級', 'reward' => ['xp' => 3, 'point' => 3]],
            '中級' => ['lanes' => 3, 'fall_ms' => 6000, 'quiz' => '国旗キャッチ 中級', 'reward' => ['xp' => 4, 'point' => 3]],
            '上級' => ['lanes' => 4, 'fall_ms' => 4500, 'quiz' => '国旗キャッチ 上級', 'reward' => ['xp' => 5, 'point' => 3]],
        ],
        'messages' => [
            'empty' => 'この難しさの問題はまだないよ',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | うちゅう旅行(宇宙のミニゲーム)
    |--------------------------------------------------------------------------
    |
    | docs/design/2026-10-09-space-trip-design.md 2・3・6章。ロケットで進み、隕石をよけ、星を集めて、答えの門をくぐる。
    | 問題は、カテゴリー category(の子)のステージの問題を、難しさ(ステージの級)で選ぶ。点数の決まり(score)は英語と共通。
    | obstacle_rows は隕石の段の数、destinations は到着する星(正解を10問に換算した数の上限 => 星のキー)。
    |
    */

    'space_trip' => [
        'catalog' => ['released_on' => null, 'season' => null],
        'category' => '宇宙',
        'question_count' => 10,
        'review_max' => 6,
        'daily_rewarded_plays' => 3,
        'difficulties' => [
            '初級' => ['lanes' => 2, 'fall_ms' => 5000, 'obstacle_rows' => 2, 'reward' => ['xp' => 3, 'point' => 3]],
            '中級' => ['lanes' => 3, 'fall_ms' => 4000, 'obstacle_rows' => 3, 'reward' => ['xp' => 4, 'point' => 3]],
            '上級' => ['lanes' => 4, 'fall_ms' => 3200, 'obstacle_rows' => 4, 'reward' => ['xp' => 5, 'point' => 3]],
        ],
        'max_stars_per_question' => 3,
        'destinations' => [2 => 'moon', 4 => 'mars', 6 => 'jupiter', 8 => 'saturn', 9 => 'neptune', 10 => 'pluto'],
        'messages' => [
            'empty' => '宇宙の問題はじゅんびちゅうだよ',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | スライドパズル(国旗・宇宙)
    |--------------------------------------------------------------------------
    |
    | docs/design/2026-10-09-slide-puzzle-design.md 2・3-1。1回の問題の数は難しさごと(初級3・中級2・上級1)。lanes は最後の4択の数、grid は [列, 行]。
    | image_required は、正解の選択肢に絵がある問題だけを使う。reward は正解1問あたり(全部正解で 30〜40 の経験値)。
    | puzzle_flag は国旗キャッチの問題(quiz)、puzzle_space は宇宙のカテゴリーの絵の問題を使う。
    |
    */

    'puzzle_flag' => [
        'catalog' => ['released_on' => null, 'season' => null],
        'question_count' => 3,
        'review_max' => 2,
        'daily_rewarded_plays' => 3,
        'image_required' => true,
        // 盤の大きさごとに、使える国旗とピースの種類(tools/puzzle/flag-allowlist.mjs が作る。ハンガリーなど同じ色のピースばかりの旗は入らない)
        'image_kinds_file' => 'database/data/puzzle/flags.json',
        'difficulties' => [
            '初級' => ['lanes' => 4, 'fall_ms' => 0, 'grid' => [2, 2], 'question_count' => 3, 'quiz' => '国旗キャッチ 初級', 'reward' => ['xp' => 10, 'point' => 10]],
            '中級' => ['lanes' => 4, 'fall_ms' => 0, 'grid' => [3, 3], 'question_count' => 2, 'quiz' => '国旗キャッチ 中級', 'reward' => ['xp' => 18, 'point' => 15]],
            '上級' => ['lanes' => 4, 'fall_ms' => 0, 'grid' => [4, 4], 'question_count' => 1, 'quiz' => '国旗キャッチ 上級', 'reward' => ['xp' => 40, 'point' => 30]],
        ],
        'messages' => [
            'empty' => 'この難しさの問題はまだないよ',
        ],
    ],

    'puzzle_space' => [
        // 宇宙の絵35枚が揃ったので、2026-10-12 から出す
        'catalog' => ['released_on' => '2026-10-12', 'season' => null],
        'category' => '宇宙',
        'question_count' => 3,
        'review_max' => 2,
        'daily_rewarded_plays' => 3,
        'image_required' => true,
        'difficulties' => [
            '初級' => ['lanes' => 4, 'fall_ms' => 0, 'grid' => [2, 2], 'question_count' => 3, 'reward' => ['xp' => 10, 'point' => 10]],
            '中級' => ['lanes' => 4, 'fall_ms' => 0, 'grid' => [3, 3], 'question_count' => 2, 'reward' => ['xp' => 18, 'point' => 15]],
            '上級' => ['lanes' => 4, 'fall_ms' => 0, 'grid' => [4, 4], 'question_count' => 1, 'reward' => ['xp' => 40, 'point' => 30]],
        ],
        'messages' => [
            'empty' => '宇宙の絵はじゅんびちゅうだよ',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | ミニゲームの小出し(docs/design/2026-10-09-minigame-rollout-design.md)
    |--------------------------------------------------------------------------
    |
    | 各ゲームの catalog: released_on(出す日 'YYYY-MM-DD'。null は最初から)、season(毎年の期間 ['from' => 'MM-DD', 'until' => 'MM-DD']。null は常設)。
    | new_days: 出す日から「NEW」を付ける日数。daily_rewarded_total: 全ゲームの合計で、1日にごほうびが出る回数。
    | featured_multiplier: 今週のゲームのごほうびの倍率(切り上げ)。
    |
    */

    /*
    |--------------------------------------------------------------------------
    | スプララン(期間限定のランゲーム)
    |--------------------------------------------------------------------------
    |
    | docs/design/2026-10-22-spru-run-design.md 14章。練習はサーバーに送らない。本番は1日 daily_real_plays 回、
    | ランのタネ(コイン・経験値・学習ポイントとは別)がもらえる。公開するときに released_on / ends_on を決める。
    | max_seed_value_per_sec は、お手本の子(run-engine.test.ts の idealBot)が1秒に集められる最大値より大きくする。
    |
    */

    'spru_run' => [
        // 公開するとき、.env の SPRU_RUN_RELEASED_ON / SPRU_RUN_ENDS_ON に日付を書く(それまでは出ない)
        'catalog' => ['released_on' => env('SPRU_RUN_RELEASED_ON', '2099-01-01'), 'ends_on' => env('SPRU_RUN_ENDS_ON'), 'season' => null],
        'difficulty' => 'ふつう',
        'daily_real_plays' => 2,
        'first_play_bonus' => 50,
        'max_seeds_per_play' => 600,
        'abandon_free_ms' => 10000,
        'unfinished_expire_ms' => 600000,
        'ceiling' => ['min' => 200, 'max' => 900],
        'max_seed_value_per_sec' => 24,
        'score' => ['distance' => 2, 'seed' => 2],
        // 速さ(1秒に進む広さ)。始め・10秒ごとの増え方・上限。40 = 1m。run-engine.ts の SPEED_* と同じ
        'speed' => ['start' => 180, 'step' => 18, 'every_ms' => 10000, 'max' => 420, 'px_per_m' => 40],
    ],

    /*
    |--------------------------------------------------------------------------
    | スプラスイム
    |--------------------------------------------------------------------------
    |
    | docs/design/2026-11-10-spru-swim-design.md。練習はサーバーに送らない。本番は1日 daily_real_plays 回、
    | スイムコイン(コイン・経験値・学習ポイント・ランのタネとは別)がもらえる。公開するときに released_on / ends_on を決める。
    | max_coin_value_per_sec は、swim-engine.ts の MAX_COIN_VALUE_PER_SEC と同じ値にする。
    |
    */

    'spru_swim' => [
        'catalog' => ['released_on' => env('SPRU_SWIM_RELEASED_ON', '2099-01-01'), 'ends_on' => env('SPRU_SWIM_ENDS_ON'), 'season' => null],
        'difficulty' => 'ふつう',
        'daily_real_plays' => 2,
        'first_play_bonus' => 50,
        'max_coins_per_play' => 600,
        'abandon_free_ms' => 10000,
        'unfinished_expire_ms' => 600000,
        // swim-game.tsx の ceilingForScreen() の範囲と合わせる
        'ceiling' => ['min' => 220, 'max' => 520],
        'max_coin_value_per_sec' => 20,
        'score' => ['distance' => 2, 'coin' => 2],
        // 速さ(1秒に進む広さ。一定)。40 = 1m。swim-engine.ts の SWIM_SPEED / PX_PER_M と同じ
        'speed' => 170,
        'px_per_m' => 40,
    ],

    /*
    |--------------------------------------------------------------------------
    | スプラのサンタ便(期間限定)
    |--------------------------------------------------------------------------
    |
    | docs/design/2026-12-05-spru-santa-design.md。練習はサーバーに送らない。本番は1日 daily_real_plays 回、
    | ごほうびはランのタネ(タネ交換所のクリスマスのきせかえにつながる)。公開するときに released_on / ends_on を決める。
    | course と score は、santa-engine.ts の定数と同じ値にする(サーバーで「出せる点数・かかる時間」を確かめるため)。
    |
    */

    'spru_santa' => [
        // 公開するとき、.env の SPRU_SANTA_RELEASED_ON / SPRU_SANTA_ENDS_ON に日付を書く(それまでは出ない)
        'catalog' => ['released_on' => env('SPRU_SANTA_RELEASED_ON', '2099-01-01'), 'ends_on' => env('SPRU_SANTA_ENDS_ON'), 'season' => null],
        'difficulty' => 'ふつう',
        'daily_real_plays' => 2,
        'first_play_bonus' => 50,
        // 点数100点につきタネ6個。ほぼ満点(約5000点)で、1回最大300個
        'seeds_per_100_points' => 6,
        'max_seeds_per_play' => 300,
        'abandon_free_ms' => 10000,
        'unfinished_expire_ms' => 600000,
        // santa-engine.ts: TARGET_COUNT・FIRST_TARGET_Z・TARGET_GAP・SPEED_MAX・MAX_OBSTACLES
        'course' => ['target_count' => 24, 'first_target_z' => 70, 'target_gap' => 45, 'speed_max' => 25, 'max_obstacles' => 70],
        // santa-engine.ts: POINTS・MULT_STEP・MULT_MAX
        'score' => ['perfect' => 100, 'dodge' => 10, 'tree' => 200, 'mult_step' => 0.1, 'mult_max' => 2.0],
    ],

    'rollout' => [
        'new_days' => 14,
        'daily_rewarded_total' => 6,
        'featured_multiplier' => (float) env('GAMES_FEATURED_MULTIPLIER', 1.5), // テストでは週で変わらないよう 1 にする(phpunit.xml)
    ],

];
