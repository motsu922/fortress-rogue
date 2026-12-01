/** 行の頭に来てはいけない文字（句読点・閉じ括弧・小さい仮名など） */
const NO_LINE_START = new Set('。、，．・：；！？」』）〕】〉》ー〜ぁぃぅぇぉっゃゅょァィゥェォッャュョ%）)!?,.:;'.split(''));
/** 行の終わりに来てはいけない文字（開き括弧） */
const NO_LINE_END = new Set('「『（〔【〈《('.split(''));

/** 日本語の折り返し（文字単位・禁則処理つき）。英数字のひと続きは途中で切らない */
export function wrapJP(text: string, width: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    // 英数字のひと続きを1つの塊に
    const tokens = para.match(/[A-Za-z0-9+\-.%×°]+|./gu) ?? [];
    let line = '';
    for (const tk of tokens) {
      if (line && measure(line + tk) > width) {
        if (NO_LINE_START.has(tk[0])) {
          // ぶら下げ：句読点は行末にはみ出して置く
          line += tk;
          continue;
        }
        // 開き括弧で終わる行は、その括弧ごと次の行へ
        let carry = '';
        while (line.length > 1 && NO_LINE_END.has(line[line.length - 1])) {
          carry = line[line.length - 1] + carry;
          line = line.slice(0, -1);
        }
        out.push(line);
        line = carry + tk;
      } else line += tk;
    }
    out.push(line);
  }
  return out;
}
