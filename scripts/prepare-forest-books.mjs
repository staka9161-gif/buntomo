// Manual, offline catalogue refresh. Only public names, never a user's shelf.
// Wikidata structured data (CC0): https://www.wikidata.org/wiki/Wikidata:Data_access
import { writeFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";

const authors = `
夏目漱石 太宰治 川端康成 三島由紀夫 芥川龍之介 宮沢賢治 森鷗外 谷崎潤一郎 志賀直哉 坂口安吾 小林多喜二 樋口一葉 泉鏡花
宮部みゆき 村上春樹 吉本ばなな 村田沙耶香 川上未映子 小川洋子 大江健三郎 安部公房 遠藤周作 井伏鱒二 井上靖 田辺聖子 古井由吉
東野圭吾 松本清張 伊坂幸太郎 江戸川乱歩 横溝正史 湊かなえ 司馬遼太郎 星新一 小松左京 筒井康隆 角田光代 吉川英治 宮崎駿
アガサ・クリスティ アーサー・コナン・ドイル ジョン・ル・カレ レイモンド・チャンドラー スティーヴン・キング コーマック・マッカーシー アーネスト・ヘミングウェイ
ガブリエル・ガルシア＝マルケス フアン・ルルフォ ホルヘ・ルイス・ボルヘス マリオ・バルガス・リョサ フリオ・コルタサル イサベル・アジェンデ ロベルト・ボラーニョ
レフ・トルストイ フョードル・ドストエフスキー ニコライ・ゴーゴリ イワン・ツルゲーネフ アントン・チェーホフ ミハイル・ブルガーコフ ウラジーミル・ナボコフ
ジェイン・オースティン エミリー・ブロンテ シャーロット・ブロンテ チャールズ・ディケンズ ウィリアム・シェイクスピア ヴァージニア・ウルフ ジョージ・オーウェル
オルダス・ハクスリー カズオ・イシグロ サマセット・モーム ルイス・キャロル ジョージ・エリオット オスカー・ワイルド ジェイムズ・ジョイス
フランツ・カフカ ヘルマン・ヘッセ トーマス・マン ミヒャエル・エンデ アルベール・カミュ マルセル・プルースト ヴィクトル・ユーゴー スタンダール
ジュール・ヴェルヌ アントワーヌ・ド・サン＝テグジュペリ ギュスターヴ・フローベール アレクサンドル・デュマ・ペール イタロ・カルヴィーノ ウンベルト・エーコ
ハーマン・メルヴィル エドガー・アラン・ポー マーク・トウェイン ウィリアム・フォークナー トニ・モリスン フランシス・スコット・キー・フィッツジェラルド
レイ・ブラッドベリ アーシュラ・K・ル＝グウィン フィリップ・K・ディック アイザック・アシモフ アーサー・C・クラーク ハーバート・ジョージ・ウェルズ
ハン・ガン チョ・ナムジュ 魯迅 莫言 劉慈欣 余華 オルハン・パムク チヌア・アチェベ サルマン・ラシュディ
ユヴァル・ノア・ハラリ ジャレド・ダイアモンド レイチェル・カーソン リチャード・ドーキンス スティーヴン・ホーキング チャールズ・ダーウィン
カール・マルクス アダム・スミス ジョン・メイナード・ケインズ トマ・ピケティ ピーター・ドラッカー ダニエル・カーネマン マイケル・サンデル
フリードリヒ・ニーチェ イマヌエル・カント ジャン＝ポール・サルトル シモーヌ・ド・ボーヴォワール ハンナ・アーレント ミシェル・フーコー ジークムント・フロイト
`.trim().split(/\s+/);

const works = new Map();
for (let offset = 0; offset < authors.length; offset += 18) {
  const names = authors.slice(offset, offset + 18).map(name => JSON.stringify(name) + "@ja");
  const query = `SELECT DISTINCT ?work ?title ?name ?year ?genre ?origin ?nationality WHERE {
    VALUES ?name { ${names.join(" ")} }
    ?author rdfs:label ?name; wdt:P31 wd:Q5 .
    ?work wdt:P50 ?author; wdt:P31 ?type; wdt:P577 ?date; rdfs:label ?title .
    FILTER(?type IN (wd:Q7725634, wd:Q47461344))
    FILTER(lang(?title)="ja")
    FILTER NOT EXISTS { ?work wdt:P629 ?original }
    BIND(YEAR(?date) AS ?year)
    OPTIONAL { ?work wdt:P136 ?g . ?g rdfs:label ?genre . FILTER(lang(?genre)="ja") }
    OPTIONAL { ?work wdt:P495/wdt:P297 ?origin }
    OPTIONAL { ?author wdt:P27/wdt:P297 ?nationality }
  }`;
  const url = new URL("https://query.wikidata.org/sparql");
  url.searchParams.set("format", "json");
  url.searchParams.set("query", query);
  const response = await fetch(url, {
    headers: { "User-Agent": "BuntomoBookCatalog/1.0 (https://buntomo.bunkare.jp/; offline catalog)" },
    signal: AbortSignal.timeout(55000),
  });
  if (!response.ok) throw Error(`Wikidata: ${response.status}`);
  for (const row of (await response.json()).results.bindings) {
    const id = row.work.value.split("/").at(-1);
    if (!/^Q\d+$/.test(id)) continue;
    const data = works.get(id) ?? { id, title: row.title.value, authors: new Set(),
      years: new Set(), genres: new Set(), countries: new Set(), origins: new Set() };
    data.authors.add(row.name.value);
    data.years.add(Number(row.year.value));
    if (row.genre) data.genres.add(row.genre.value);
    if (row.nationality) data.countries.add(row.nationality.value);
    if (row.origin) data.origins.add(row.origin.value);
    works.set(id, data);
  }
  console.log(`Fetched ${works.size} works`);
  await wait(1200);
}

function only(values) {
  return values.size === 1 ? [...values][0] : "";
}
const lines = [];
for (const work of works.values()) {
  const { id, title, authors, years, genres, countries, origins } = work;
  const year = only(years);
  if (!year || year < 1 || year > new Date().getFullYear() || !only(authors)) continue;
  lines.push(JSON.stringify({ id, title, author: only(authors), year,
    country: only(origins), nationality: only(countries), genres: [...genres].sort() }));
}
if (lines.length < 300) throw Error("Incomplete catalogue; keeping previous copy");
await writeFile(new URL("../lib/literature-forest/works.json", import.meta.url),
  "[\n" + lines.sort().join(",\n") + "\n]\n");
console.log(`Saved ${lines.length} works`);
