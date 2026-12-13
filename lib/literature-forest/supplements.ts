// Reviewed works not in the generated Wikidata snapshot. References are
// provenance only; classification never makes a network request.
export type Supplement = {
  title: string;
  author: string;
  region: string | null;
  year: number | null;
  mainGenreId: string;
  subgenre?: string;
  note?: string;
};

export const supplements: Supplement[] = [
  // 日本の小説・作品集
  // https://www.kawade.co.jp/np/isbn/9784309031125/
  { title: "あなたの燃える左手で", author: "朝比奈秋", region: "JP", year: 2023, mainGenreId: "fiction", subgenre: "純文学" },
  // https://ci.nii.ac.jp/ncid/BD14893963
  { title: "ちょんまげ手まり歌", author: "上野瞭", region: "JP", year: 1968, mainGenreId: "comics_children", subgenre: "児童文学" },
  // https://www.kadokawa.co.jp/product/201204000098/
  { title: "犯罪者", author: "太田愛", region: "JP", year: 2012, mainGenreId: "fiction", subgenre: "ミステリー" },
  // https://www.kodansha.co.jp/book/products/0000386060
  { title: "猿の戴冠式", author: "小砂川チト", region: "JP", year: 2023, mainGenreId: "fiction", subgenre: "純文学" },
  // https://www.kodansha.co.jp/book/products/0000428611
  { title: "ゾンビ回収婦", author: "小砂川チト", region: "JP", year: 2026, mainGenreId: "fiction", subgenre: "純文学" },
  // https://ndlsearch.ndl.go.jp/books/R000000004-I034704249
  { title: "悪い血", author: "鈴木涼美", region: "JP", year: 2026, mainGenreId: "fiction", subgenre: "純文学" },
  // https://ndlsearch.ndl.go.jp/books/R100000137-I1679235400000000000G
  { title: "ギフテッド", author: "鈴木涼美", region: "JP", year: 2022, mainGenreId: "fiction", subgenre: "純文学" },
  // https://ci.nii.ac.jp/ncid/BN11709718?l=ja
  { title: "旅のラゴス", author: "筒井康隆", region: "JP", year: 1984, mainGenreId: "fiction", subgenre: "SF", note: "連載開始年" },
  // https://www.kawade.co.jp/np/isbn/9784309001739/ https://www.city.shingu.lg.jp/Info/45
  { title: "千年の愉楽", author: "中上健次", region: "JP-30", year: 1982, mainGenreId: "fiction", subgenre: "連作短編", note: "舞台のモデル" },
  // https://www.shinchosha.co.jp/book/357141/
  { title: "丹心／まごころ", author: "仁科斂", region: "JP", year: 2026, mainGenreId: "fiction", subgenre: "純文学" },
  // https://ndlsearch.ndl.go.jp/books/R100000002-I000001255734
  { title: "杳子・妻隠", author: "古井由吉", region: "JP", year: 1971, mainGenreId: "fiction", subgenre: "純文学", note: "作品集の刊行年" },
  // https://www.kawade.co.jp/np/isbn/9784309422473/
  { title: "フッハッ！な純文 : 鷗外から棒一まで・笑文学アンソロジー", author: "町田康", region: "JP", year: 2026, mainGenreId: "fiction", note: "作品集の刊行年" },
  // https://ndlsearch.ndl.go.jp/books/R100000002-I000008005614
  { title: "向日葵の咲かない夏", author: "道尾秀介", region: "JP", year: 2005, mainGenreId: "fiction", subgenre: "ミステリー" },
  // https://prtimes.jp/main/html/rd/p/000002659.000047877.html
  { title: "夏帆", author: "村上春樹", region: "JP", year: 2024, mainGenreId: "fiction", subgenre: "短編小説", note: "短編の初出年" },
  // https://ndlsearch.ndl.go.jp/books/R100000038-I4916552
  { title: "ソリティアおじさんがいた頃", author: "村司侑", region: "JP", year: 2026, mainGenreId: "fiction", subgenre: "純文学" },
  // https://www.kawade.co.jp/sp/isbn/9784309032757/
  { title: "アンチ・グッドモーニング", author: "八木詠美", region: "JP", year: 2026, mainGenreId: "fiction", subgenre: "純文学" },
  // https://new.chikumashobo.co.jp/product/9784480804990/
  { title: "空芯手帳", author: "八木詠美", region: "JP", year: 2020, mainGenreId: "fiction", subgenre: "純文学" },

  // 海外の小説・戯曲
  // https://assets.kotobli.com/books/excerpt/B0lAgVV9jaah.pdf#page=2
  { title: "ティブル", author: "イブラヒーム・アル・クーニー", region: "LY", year: 1990, mainGenreId: "fiction" },
  // https://www.abebooks.com/first-edition/FROST-CHRISTMAS-WINGFIELD-R-D-Ontario/81455479/bd
  { title: "クリスマスのフロスト", author: "R・D・ウィングフィールド", region: "GB", year: 1984, mainGenreId: "fiction", subgenre: "ミステリー", note: "著者の地域（参考）" },
  // https://perpustakaan.jakarta.go.id/book/detail?cn=INLIS000000000843897
  { title: "美は傷", author: "エカ・クルニアワン", region: "ID", year: 2002, mainGenreId: "fiction", subgenre: "マジックリアリズム" },
  // https://www.themorgan.org/printed-books/97474
  { title: "ナイン・ストーリーズ", author: "J・D・サリンジャー", region: "US", year: 1953, mainGenreId: "fiction", subgenre: "短編小説", note: "作品集の刊行年" },
  // https://www.edc-online.org/en/publications/articles-by/luigino-bruni-s-articles/avvenire-editorial/other-series/narrative-economics/19635-on-the-side-of-the-boors-of-fontamara-poverty-is-neither-guilt-nor-shame.html
  { title: "フォンタマーラ", author: "イニャツィオ・シローネ", region: "IT", year: 1933, mainGenreId: "fiction", note: "原作の地域" },
  // https://www.penguinrandomhouse.com/books/315625/the-grapes-of-wrath-by-john-steinbeck/
  { title: "怒りの葡萄", author: "ジョン・スタインベック", region: "US", year: 1939, mainGenreId: "fiction", subgenre: "長編小説" },
  // https://steinbeck.org/wp-content/uploads/2019/01/Bibliography.pdf#page=1
  { title: "ハツカネズミと人間", author: "ジョン・スタインベック", region: "US", year: 1937, mainGenreId: "fiction" },
  // https://jlong1.sites.luc.edu/tragdates.htm
  { title: "アンティゴネー", author: "ソフォクレス", region: "GR", year: -441, mainGenreId: "poetry_drama", subgenre: "古典戯曲", note: "初演年（推定）" },
  // https://www.nyrb.com/products/blue-lard
  { title: "青い脂", author: "ウラジーミル・ソローキン", region: "RU", year: 1999, mainGenreId: "fiction", subgenre: "SF" },
  // https://www.publishersweekly.com/9781640092686
  { title: "アンティコニ : 北米先住民のソフォクレス", author: "ベス・ピアトート", region: "US", year: 2019, mainGenreId: "poetry_drama", subgenre: "現代戯曲" },
  // https://ndlsearch.ndl.go.jp/books/R100000002-I000011306915 https://www.penguin.co.uk/discover/articles/thomas-pynchon-books-where-to-start
  { title: "ヴァインランド", author: "トマス・ピンチョン", region: "US", year: 1990, mainGenreId: "fiction", subgenre: "長編小説" },
  // https://files.scriptum.cz/scriptum/pomucky/hanakova_edice-ceskeho-samizdatu-1972-1991_ocr.pdf#page=93
  { title: "わたしは英国王に給仕した", author: "ボフミル・フラバル", region: "CZ", year: 1973, mainGenreId: "fiction", note: "地下出版の年" },
  // https://www.shawfest.com/assets/08PDF/Inspector_Calls_Study_Guide.pdf#page=10
  { title: "夜の来訪者", author: "J・B・プリーストリー", region: "GB", year: 1945, mainGenreId: "poetry_drama", subgenre: "演劇戯曲", note: "初演年" },
  // https://images.penguinrandomhouse.com/promo_image/9780345806567_10414.pdf#page=1
  { title: "ジョヴァンニの部屋", author: "ジェイムズ・ボールドウィン", region: "US", year: 1956, mainGenreId: "fiction" },

  // 人文・歴史・記録
  // https://ndlsearch.ndl.go.jp/books/R100000002-I000001097640
  { title: "文明の生態史観", author: "梅棹忠夫", region: "JP", year: 1967, mainGenreId: "humanities", subgenre: "人類学", note: "単行本の初刊年" },
  // https://ndlsearch.ndl.go.jp/books/R100000137-I9784163921167
  { title: "帳の向こう", author: "國分功一郎", region: "JP", year: 2026, mainGenreId: "essay" },
  // https://obnb.uk/p11938567-war-in-european-history https://ndlsearch.ndl.go.jp/books/R100000002-I000010899325
  { title: "ヨーロッパ史における戦争", author: "マイケル・エリオット・ハワード", region: "GB", year: 1976, mainGenreId: "history", subgenre: "軍事史" },
  // https://www.viktorfrankl.org/buecher_von_vf.html
  { title: "夜と霧", author: "ヴィクトール・E・フランクル", region: "AT", year: 1946, mainGenreId: "nonfiction", subgenre: "戦争体験記" },
  // https://www.shugiin.go.jp/internet/itdb_kenpou.nsf/ca7ea3d8e4f9aca249257c9e000df5c8/7dab7b39cccb9efd49257cac004835f3/%24FILE/shukenshi050.pdf#page=33
  { title: "市民政府論", author: "ジョン・ロック", region: "GB", year: 1689, mainGenreId: "humanities", subgenre: "政治哲学", note: "初刊年（扉には1690年）" },

  // 一部のみ判定できる作品・合本。未確定の項目を版の情報で補わない。
  // https://www.kawade.co.jp/np/isbn/9784309206707/ https://www.tufs.ac.jp/icjs/publications/japanstudies2.pdf#page=61
  { title: "素晴らしきソリボ", author: "パトリック・シャモワゾー", region: null, year: 1988, mainGenreId: "fiction", note: "マルティニーク（地域要確認）" },
  // https://ndlsearch.ndl.go.jp/books/R100000002-I000010010341
  { title: "老子", author: "蜂屋邦夫", region: "CN", year: null, mainGenreId: "humanities", subgenre: "東洋哲学", note: "成立年未確定" },
  // https://ndlsearch.ndl.go.jp/books/R100000002-I000000943026
  { title: "キリスト者の自由・聖書への序言", author: "マルティン・ルター", region: "DE", year: null, mainGenreId: "religion", subgenre: "キリスト教", note: "複数作品のため年代要確認" },
  // https://ndlsearch.ndl.go.jp/books/R100000002-I026076780
  { title: "樋口一葉 たけくらべ／夏目漱石／森鴎外", author: "川上未映子", region: "JP", year: null, mainGenreId: "fiction", note: "複数作品のため年代要確認" },
  // https://soyogobooks.jp/lp/neko/
  { title: "猫にご用心 知られざる猫文学の世界", author: "大久保ゆう", region: null, year: null, mainGenreId: "fiction", note: "複数の国・年代の作品集" },
];
