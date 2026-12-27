/*
 * Small ZIP reader. No dependencies.
 * Reads the central directory, then unpacks only the files the caller asks for.
 * Supports the two methods used by normal exports: stored (0) and deflate (8).
 */
(function (root) {
  "use strict";

  const EC = (root.EC = root.EC || {});

  const MAX_FILE_BYTES = 64 * 1024 * 1024;

  const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  const CODE_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

  function buildTable(lengths) {
    const counts = new Uint16Array(16);
    const symbols = new Uint16Array(lengths.length);
    for (const len of lengths) counts[len]++;
    counts[0] = 0;
    const offsets = new Uint16Array(16);
    for (let i = 1; i < 16; i++) offsets[i] = offsets[i - 1] + counts[i - 1];
    for (let i = 0; i < lengths.length; i++) {
      if (lengths[i]) symbols[offsets[lengths[i]]++] = i;
    }
    return { counts, symbols };
  }

  let fixedTables = null;
  function getFixedTables() {
    if (!fixedTables) {
      const lengths = new Uint8Array(288);
      lengths.fill(8, 0, 144);
      lengths.fill(9, 144, 256);
      lengths.fill(7, 256, 280);
      lengths.fill(8, 280, 288);
      fixedTables = { literals: buildTable(lengths), distances: buildTable(new Uint8Array(30).fill(5)) };
    }
    return fixedTables;
  }

  /** Unpack raw deflate data into a buffer of known size. */
  function inflate(input, outputSize) {
    const output = new Uint8Array(outputSize);
    let inPos = 0;
    let outPos = 0;
    let bitBuffer = 0;
    let bitCount = 0;

    function bits(need) {
      while (bitCount < need) {
        if (inPos >= input.length) throw new Error("The zip file is incomplete.");
        bitBuffer |= input[inPos++] << bitCount;
        bitCount += 8;
      }
      const value = bitBuffer & ((1 << need) - 1);
      bitBuffer >>>= need;
      bitCount -= need;
      return value;
    }

    function decode(table) {
      let code = 0;
      let first = 0;
      let index = 0;
      for (let len = 1; len < 16; len++) {
        code |= bits(1);
        const count = table.counts[len];
        if (code - count < first) return table.symbols[index + (code - first)];
        index += count;
        first = (first + count) << 1;
        code <<= 1;
      }
      throw new Error("The zip file is damaged.");
    }

    function readDynamicTables() {
      const literalCount = bits(5) + 257;
      const distanceCount = bits(5) + 1;
      const codeCount = bits(4) + 4;
      const codeLengths = new Uint8Array(19);
      for (let i = 0; i < codeCount; i++) codeLengths[CODE_ORDER[i]] = bits(3);
      const codeTable = buildTable(codeLengths);
      const lengths = new Uint8Array(literalCount + distanceCount);
      let i = 0;
      while (i < lengths.length) {
        const symbol = decode(codeTable);
        if (symbol < 16) {
          lengths[i++] = symbol;
          continue;
        }
        let value = 0;
        let repeat;
        if (symbol === 16) {
          if (i === 0) throw new Error("The zip file is damaged.");
          value = lengths[i - 1];
          repeat = 3 + bits(2);
        } else if (symbol === 17) {
          repeat = 3 + bits(3);
        } else {
          repeat = 11 + bits(7);
        }
        if (i + repeat > lengths.length) throw new Error("The zip file is damaged.");
        while (repeat--) lengths[i++] = value;
      }
      return {
        literals: buildTable(lengths.subarray(0, literalCount)),
        distances: buildTable(lengths.subarray(literalCount)),
      };
    }

    let last = false;
    while (!last) {
      last = bits(1) === 1;
      const type = bits(2);
      if (type === 0) {
        bitBuffer = 0;
        bitCount = 0;
        if (inPos + 4 > input.length) throw new Error("The zip file is incomplete.");
        const len = input[inPos] | (input[inPos + 1] << 8);
        inPos += 4;
        if (inPos + len > input.length || outPos + len > outputSize) throw new Error("The zip file is damaged.");
        output.set(input.subarray(inPos, inPos + len), outPos);
        inPos += len;
        outPos += len;
        continue;
      }
      if (type === 3) throw new Error("The zip file is damaged.");
      const { literals, distances } = type === 1 ? getFixedTables() : readDynamicTables();
      for (;;) {
        const symbol = decode(literals);
        if (symbol === 256) break;
        if (symbol < 256) {
          if (outPos >= outputSize) throw new Error("The zip file is damaged.");
          output[outPos++] = symbol;
          continue;
        }
        const lengthIndex = symbol - 257;
        if (lengthIndex >= 29) throw new Error("The zip file is damaged.");
        const length = LENGTH_BASE[lengthIndex] + bits(LENGTH_EXTRA[lengthIndex]);
        const distIndex = decode(distances);
        if (distIndex >= 30) throw new Error("The zip file is damaged.");
        const distance = DIST_BASE[distIndex] + bits(DIST_EXTRA[distIndex]);
        if (distance > outPos || outPos + length > outputSize) throw new Error("The zip file is damaged.");
        for (let i = 0; i < length; i++, outPos++) output[outPos] = output[outPos - distance];
      }
    }
    if (outPos !== outputSize) throw new Error("The zip file is incomplete.");
    return output;
  }

  /**
   * Read text files from a ZIP.
   * @param {ArrayBuffer} buffer
   * @param {(path: string) => boolean} wanted
   * @returns {Map<string, string>} path to text
   */
  function readZip(buffer, wanted) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);
    const decoder = new TextDecoder("utf-8");

    let end = -1;
    const lowest = Math.max(0, bytes.length - 22 - 65535);
    for (let i = bytes.length - 22; i >= lowest; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        end = i;
        break;
      }
    }
    if (end < 0) throw new Error("This is not a zip file we can open.");

    const total = view.getUint16(end + 10, true);
    let pos = view.getUint32(end + 16, true);
    const files = new Map();

    for (let n = 0; n < total; n++) {
      if (pos + 46 > bytes.length || view.getUint32(pos, true) !== 0x02014b50) {
        throw new Error("The zip file is damaged.");
      }
      const flags = view.getUint16(pos + 8, true);
      const method = view.getUint16(pos + 10, true);
      const packedSize = view.getUint32(pos + 20, true);
      const fullSize = view.getUint32(pos + 24, true);
      const nameLength = view.getUint16(pos + 28, true);
      const extraLength = view.getUint16(pos + 30, true);
      const commentLength = view.getUint16(pos + 32, true);
      const localPos = view.getUint32(pos + 42, true);
      const path = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLength));
      pos += 46 + nameLength + extraLength + commentLength;

      if (path.endsWith("/") || !wanted(path)) continue;
      if (flags & 1) throw new Error("This zip file has a password. Use the original Letterboxd export.");
      if (fullSize > MAX_FILE_BYTES) throw new Error("A file inside the zip is too large.");
      if (localPos + 30 > bytes.length || view.getUint32(localPos, true) !== 0x04034b50) {
        throw new Error("The zip file is damaged.");
      }
      const dataPos = localPos + 30 + view.getUint16(localPos + 26, true) + view.getUint16(localPos + 28, true);
      if (dataPos + packedSize > bytes.length) throw new Error("The zip file is incomplete.");
      const packed = bytes.subarray(dataPos, dataPos + packedSize);
      let data;
      if (method === 0) data = packed;
      else if (method === 8) data = inflate(packed, fullSize);
      else throw new Error("This zip file uses a format we cannot open. Use the original Letterboxd export.");
      files.set(path, decoder.decode(data));
    }
    return files;
  }

  EC.readZip = readZip;
})(globalThis);
