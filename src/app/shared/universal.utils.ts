// Utilities to decode and classify Universal OP_RETURN payloads

export interface UniversalOpInfo {
  kind: 'mint' | 'transfer' | 'trade';
  tick: string;
  amt: bigint; // token amount
  paidSats?: bigint; // sats paid in vout0 for trade
}

const UNIVERSAL_PREFIX = '7b2270223a226272632d323022'; // hex for {"p":"brc-20"

function getOpReturnDataHex(script?: string): string | undefined {
  if (!script || script.length < 2) {
    return undefined;
  }
  if (!script.startsWith('6a')) {
    return undefined;
  }
  const opcodeHex = script.substring(2, 4);
  if (opcodeHex.length < 2) {
    return undefined;
  }
  const opcode = parseInt(opcodeHex, 16);
  let offset = 4;
  let dataLength = 0;
  if (opcode >= 0x01 && opcode <= 0x4b) {
    dataLength = opcode;
  } else if (opcode === 0x4c) {
    const lenHex = script.substring(offset, offset + 2);
    if (lenHex.length < 2) return undefined;
    dataLength = parseInt(lenHex, 16);
    offset += 2;
  } else if (opcode === 0x4d) {
    const lenHex = script.substring(offset, offset + 4);
    if (lenHex.length < 4) return undefined;
    dataLength = parseInt(lenHex, 16);
    offset += 4;
  } else if (opcode === 0x4e) {
    const lenHex = script.substring(offset, offset + 8);
    if (lenHex.length < 8) return undefined;
    dataLength = parseInt(lenHex, 16);
    offset += 8;
  } else {
    return undefined;
  }
  const dataHex = script.substring(offset, offset + dataLength * 2);
  return dataHex.length === dataLength * 2 ? dataHex : undefined;
}

function hexToUtf8(hex: string): string {
  const bytes = new Uint8Array(
    hex.match(/.{1,2}/g)?.map((b) => parseInt(b, 16)) || []
  );
  return new TextDecoder().decode(bytes);
}

export function getUniversalOp(tx: any): UniversalOpInfo | null {
  const v0 = tx?.vout?.[0];
  const v1 = tx?.vout?.[1];
  const txid = tx?.txid;
  // Only consider vout0 or vout1
  const tryDecode = (v: any) => {
    if (!v || v.scriptpubkey_type !== 'op_return') return null;
    const dataHex = getOpReturnDataHex(v.scriptpubkey);
    if (!dataHex) {
      console.debug('[Universal] skip: no dataHex', { txid });
      return null;
    }
    if (!dataHex.startsWith(UNIVERSAL_PREFIX)) {
      console.debug('[Universal] skip: prefix mismatch', {
        txid,
        prefix: dataHex.slice(0, 10),
      });
      return null;
    }
    try {
      const json = JSON.parse(hexToUtf8(dataHex));
      const op = String(json.op || json.OP || '').toLowerCase();
      const tick = String(json.tick || '').toUpperCase();
      const amtStr = String(json.amt || '0');
      const amt = BigInt(amtStr);
      console.debug('[Universal] decoded', {
        txid,
        op,
        tick,
        amt: amt.toString(),
      });
      return { op, tick, amt } as any;
    } catch {
      console.debug('[Universal] parse error', { txid });
      return null;
    }
  };

  const d0 = tryDecode(v0);
  const d1 = tryDecode(v1);
  if (d0 && d0.op === 'mint') {
    console.debug('[Universal] classify mint (vout0)', {
      txid,
      tick: d0.tick,
      amt: d0.amt.toString(),
    });
    return { kind: 'mint', tick: d0.tick, amt: d0.amt };
  }
  if (d0 && d0.op === 'transfer') {
    console.debug('[Universal] classify transfer (vout0)', {
      txid,
      tick: d0.tick,
      amt: d0.amt.toString(),
    });
    return { kind: 'transfer', tick: d0.tick, amt: d0.amt };
  }
  if (d1 && d1.op === 'transfer') {
    console.debug('[Universal] classify trade (vout1 transfer)', {
      txid,
      tick: d1.tick,
      amt: d1.amt.toString(),
    });
    const v0Value = v0 && typeof v0.value === 'number' ? v0.value : 0;
    if (v0 && v0.scriptpubkey_type === 'op_return') {
      console.debug(
        '[Universal] WARNING: vout0 is OP_RETURN on trade tx, paid sats may be zero',
        { txid }
      );
    }
    console.debug('[Universal] trade paid sats from vout0', {
      txid,
      vout0_value: v0Value,
    });
    const paidSats = BigInt(v0Value || 0);
    return { kind: 'trade', tick: d1.tick, amt: d1.amt, paidSats };
  }
  if (d1 && d1.op === 'mint') {
    // If someone places mint at vout1, ignore per spec; treat as null
    console.debug('[Universal] ignoring mint at vout1', {
      txid,
      tick: d1.tick,
    });
    return null;
  }
  console.debug('[Universal] no universal op', { txid });
  return null;
}
