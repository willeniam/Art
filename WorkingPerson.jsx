// WorkingPerson.jsx
// 透過背景・自己完結の動くイラスト（React）。
// 動作ループ: 作業(手がタイピング) → 左手をPCに添えて閉じる → 開く → くり返し。
// 画像ファイル不要・ベクター・軽量。
// 使い方: <WorkingPerson width={320} duration="11s" />

export default function WorkingPerson({ width = 320, duration, className = "", style }) {
  const vars = duration ? { "--wp-speed": duration } : undefined;
  return (
    <div className={`wp-illus ${className}`} style={{ width, ...vars, ...style }}>
      <style>{css}</style>
      <svg viewBox="0 0 400 420" width="100%" height="auto" role="img"
           aria-label="デスクでノートPC作業をする人物のアニメーション">
        {/* 椅子 */}
        <rect x="104" y="78" width="192" height="238" rx="44" fill="#3A3F47" />
        <rect x="196" y="96" width="8" height="200" rx="4" fill="#31353C" />
        {/* 首・襟 */}
        <rect x="172" y="128" width="56" height="38" rx="14" fill="#E8B48F" />
        <rect x="162" y="150" width="76" height="28" rx="8" fill="#F4EFE7" />
        {/* スーツ */}
        <g transform="translate(92,146)"><path d="M12 50c34-34 52-42 72-42l14 18 10-5 10 5 14-18c20 0 38 8 72 42l-12 140-168 0z" fill="#2B3442" /></g>
        <g transform="translate(150,160)"><path d="M24 0l-14 44-10 26 24 0z" fill="#242B37" /></g>
        <g transform="translate(226,160)"><path d="M0 0l14 44 10 26-24 0z" fill="#242B37" /></g>
        {/* 顔 */}
        <ellipse cx="200" cy="108" rx="56" ry="58" fill="#E8B48F" />
        {/* 机 */}
        <rect x="14" y="264" width="372" height="18" rx="4" fill="#DCC29E" />
        <rect x="14" y="280" width="372" height="66" fill="#C7A579" />
        {/* 腕 */}
        <g transform="translate(70,168)"><path d="M84 4c20 4 28 24 22 46l-8 36c-4 18-24 22-38 12l-30-24c-16-20 0-64 54-70z" fill="#2B3442" /></g>
        <g transform="translate(220,168)"><path d="M26 4c-20 4-28 24-22 46l8 36c4 18 24 22 38 12l30-24c16-20 0-64-54-70z" fill="#2B3442" /></g>
        {/* ノートPC（本体→蓋の順） */}
        <rect x="134" y="260" width="132" height="14" rx="3" fill="#AEB4BC" />
        <g className="wp-lid">
          <rect x="146" y="188" width="108" height="78" rx="7" fill="#C2C7CE" />
          <ellipse cx="200" cy="227" rx="11" ry="11" fill="#8B929B" />
        </g>
        {/* 手（PCより前面・閉じる時に左手がPCに乗る） */}
        <g className="wp-hand wp-hand-r"><ellipse cx="254" cy="260" rx="16" ry="11" fill="#E8B48F" /></g>
        <g className="wp-hand wp-hand-l"><ellipse cx="146" cy="260" rx="16" ry="11" fill="#E8B48F" /></g>
        {/* 前髪（最前面） */}
        <g transform="translate(138,44) scale(1,0.5652)"><path d="M62 4c32 0 56 22 56 48l-2 14c-2 8-10 12-18 8-12-4-24-2-36 0-12-2-24-4-36 0-8 4-16 0-18-8l-2-14c0-26 24-48 56-48z" fill="#39291F" /></g>
      </svg>
    </div>
  );
}

const css = `
.wp-illus { display: inline-block; line-height: 0; --wp-speed: 11s; }
.wp-illus svg { display: block; }

/* PC蓋: 下辺(ヒンジ)を軸に scaleY で畳む/開く */
.wp-illus .wp-lid {
  transform-box: fill-box;
  transform-origin: 50% 100%;
  animation: wp-lid var(--wp-speed) ease-in-out infinite;
}
@keyframes wp-lid {
  0%, 68% { transform: scaleY(1); }     /* 作業中: 開いている（0-68% = 全体の約7割が作業） */
  74%     { transform: scaleY(0.02); }  /* 閉じる */
  80%     { transform: scaleY(0.02); }  /* 閉じたまま */
  86%,100%{ transform: scaleY(1); }     /* 開く → 以降ループ */
}

/* 左手: 作業中はタイピング → 閉じる時にPCの上へ添える → 開いたら机へ戻る */
.wp-illus .wp-hand-l { animation: wp-hand-l var(--wp-speed) ease-in-out infinite; }
@keyframes wp-hand-l {
  0%{transform:translate(0,0)} 4%{transform:translate(0,-3px)} 8%{transform:translate(0,0)}
  12%{transform:translate(0,-3px)} 16%{transform:translate(0,0)} 20%{transform:translate(0,-3px)}
  24%{transform:translate(0,0)} 28%{transform:translate(0,-3px)} 32%{transform:translate(0,0)}
  36%{transform:translate(0,-3px)} 40%{transform:translate(0,0)} 44%{transform:translate(0,-3px)}
  48%{transform:translate(0,0)} 52%{transform:translate(0,-3px)} 56%{transform:translate(0,0)}
  60%{transform:translate(0,-3px)} 64%{transform:translate(0,0)} 68%{transform:translate(0,0)}
  74%{transform:translate(20px,-13px)} 80%{transform:translate(20px,-13px)}
  86%{transform:translate(0,0)} 100%{transform:translate(0,0)}
}

/* 右手: 作業中だけ逆位相でタイピング、以降は机で静止 */
.wp-illus .wp-hand-r { animation: wp-hand-r var(--wp-speed) ease-in-out infinite; }
@keyframes wp-hand-r {
  0%{transform:translate(0,-3px)} 4%{transform:translate(0,0)} 8%{transform:translate(0,-3px)}
  12%{transform:translate(0,0)} 16%{transform:translate(0,-3px)} 20%{transform:translate(0,0)}
  24%{transform:translate(0,-3px)} 28%{transform:translate(0,0)} 32%{transform:translate(0,-3px)}
  36%{transform:translate(0,0)} 40%{transform:translate(0,-3px)} 44%{transform:translate(0,0)}
  48%{transform:translate(0,-3px)} 52%{transform:translate(0,0)} 56%{transform:translate(0,-3px)}
  60%{transform:translate(0,0)} 64%{transform:translate(0,-3px)} 68%{transform:translate(0,0)}
  100%{transform:translate(0,0)}
}

/* アクセシビリティ: モーション低減設定なら静止 */
@media (prefers-reduced-motion: reduce) {
  .wp-illus .wp-lid, .wp-illus .wp-hand-l, .wp-illus .wp-hand-r { animation: none; }
}
`;
