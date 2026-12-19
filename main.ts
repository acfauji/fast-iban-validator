// Fast bulk IBAN checksum validator - make.fun "Fastest Bulk IBAN Checksum Validator".
//
// Reads one candidate IBAN per line from /input/<id>.in and writes one answer
// line per input line to /output/<id>.out:
//   "<CC> VALID" / "<CC> INVALID", or "XX INVALID" when the line has fewer
//   than two leading ASCII letters.
//
// Per line: strip every space (U+0020) and upper-case the rest (ASCII a-z is
// enough: the test alphabet only holds letters whose upper case is again a
// single letter outside A-Z). CC is the first two characters when both are
// A-Z, else XX. A line is valid when it is 15..34 characters long, matches
// /^[A-Z]{2}\d{2}[A-Z0-9]+$/, and its first four characters moved to the end
// (A-Z read as 10-35) form a number that is 1 mod 97.
//
// Speed notes (this bounty is ranked on CPU time):
//   * one byte table does space-skip, upper-casing and rejection in one lookup;
//   * the mod-97 remainder is kept in a small integer accumulator (rem < 97,
//     so rem * 100 + 35 stays a Smi) - no BigInt, no string building;
//   * the CC + check digits are not moved: two letters and two digits always
//     weigh exactly six decimal digits, so the final remainder is
//     rest * 10^6 + first4, folded once at the end;
//   * answers are written into one preallocated byte buffer, output once.

const fs = require('node:fs');

// Byte normalisation: 0 = skip (space), 255 = never valid, else the
// upper-cased character (a digit or A-Z).
const T = new Uint8Array(256).fill(255);
T[32] = 0;
for (let d = 48; d <= 57; d++) T[d] = d;
for (let c = 65; c <= 90; c++) T[c] = c;
for (let c = 97; c <= 122; c++) T[c] = c - 32;

// 10^6 mod 97: the digit width of the first four characters.
const POW10_6 = 27;

function solve(buf: Buffer): Buffer {
  const len = buf.length;
  const out = Buffer.allocUnsafe(11 * len + 16);
  let op = 0;
  let start = 0;
  while (start < len) {
    let end = buf.indexOf(10, start);
    if (end < 0) end = len;

    // First four non-space characters: CC and the check digits.
    let i = start;
    let k = 0;
    let n = 0;
    let c0 = 0;
    let c1 = 0;
    let rem4 = 0;
    let xx = false;
    let bad = false;
    while (i < end && k < 4) {
      const c = T[buf[i++]];
      if (c === 0) continue;
      if (k === 0) {
        if (c < 65 || c > 90) { xx = true; break; }
        c0 = c;
      } else if (k === 1) {
        if (c < 65 || c > 90) { xx = true; break; }
        c1 = c;
      } else if (c === 255 || c < 48 || c > 57) {
        bad = true;
        break;
      }
      n++;
      rem4 = rem4 * (c < 58 ? 10 : 100) + (c < 58 ? c - 48 : c - 55);
      k++;
    }
    // Fewer than two non-space characters: no leading pair at all.
    if (k < 2) xx = true;

    let valid = false;
    if (!xx && !bad) {
      // The rest of the line, remainder carried one character at a time.
      let rem = 0;
      for (; i < end; i++) {
        const c = T[buf[i]];
        if (c === 0) continue;
        if (c === 255) { bad = true; break; }
        n++;
        if (c < 58) rem = (rem * 10 + c - 48) % 97;
        else rem = (rem * 100 + c - 55) % 97;
      }
      if (!bad && n >= 15 && n <= 34) {
        rem = (rem * POW10_6 + rem4 % 97) % 97;
        valid = rem === 1;
      }
    }

    if (xx) {
      out[op++] = 88;
      out[op++] = 88;
    } else {
      out[op++] = c0;
      out[op++] = c1;
    }
    out[op++] = 32;
    if (valid) {
      out[op++] = 86; out[op++] = 65; out[op++] = 76; out[op++] = 73; out[op++] = 68;
    } else {
      out[op++] = 73; out[op++] = 78; out[op++] = 86; out[op++] = 65; out[op++] = 76; out[op++] = 73; out[op++] = 68;
    }
    out[op++] = 10;

    start = end + 1;
  }
  return out.subarray(0, op);
}

// Graded runs mount the case at /input and /output (or name them through
// MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR when run outside a container); with
// neither, the program reads standard input and writes standard output.
function main(): void {
  const inDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  let names: string[] | null = null;
  try {
    names = fs.readdirSync(inDir).filter((f: string) => f.endsWith('.in'));
  } catch {
    names = null;
  }
  if (names !== null && names.length > 0) {
    const name = names[0];
    fs.writeFileSync(`${outDir}/${name.slice(0, -3)}.out`, solve(fs.readFileSync(`${inDir}/${name}`)));
  } else {
    process.stdout.write(solve(fs.readFileSync(0)));
  }
}

main();
